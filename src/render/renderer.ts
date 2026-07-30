/**
 * 描画統括。
 *
 * ドット絵にするため、まず低解像度の内部バッファ（およそ 640x360）へ
 * 描き、それを整数倍で拡大して表示する。等倍で描いてから縮小しても
 * ドット絵にはならない（アンチエイリアスが掛かるだけ）。
 *
 * レイヤの順序：
 *   1. 建物の外側（暗いレンガ）
 *   2. 部屋ごとの床。色と柄がここで決まる
 *   3. 血痕などのデカール
 *   4. 家具 / ガラス / ドア
 *   5. 壁（明るいクリーム色の帯）
 *   6. 死体 / 武器 / 敵 / プレイヤー / 弾 / 粒子
 *   7. ネオンを加算（暗くはしない）
 *
 * 暗さを一切使わないのが要点。場所の違いは部屋の床色で伝え、
 * その上に乗る物は輪郭と落ち影で浮かせる。
 */

import { getWeapon, isGun } from '../config/weapons';
import { T } from '../config/tuning';
import type { World } from '../world/world';
import type { Theme } from '../levels/schema';
import { Camera } from './camera';
import { Effects } from './effects';
import { Lighting } from './lighting';
import { rectsOverlap } from '../world/collision';
import { nearestClosedDoorWithin } from '../systems/interact';
import {
  actorSprite,
  charSprite,
  coinSprite,
  dirIndex,
  exitSprite,
  pickupSprite,
  reticleSprite,
  SPRITE,
  talkSprite,
  weaponOffset,
  weaponSprite,
  type CharVariant,
} from './spritegen';
import { doorSprite, floorPattern, furnitureSprite, voidPattern, wallSprite } from './tiles';
import { shade } from './pixel';
import { doorRect } from '../world/world';
import { drawFlicker, drawGrain, drawScanlines } from './crt';

/**
 * 姿勢の決定。
 *
 * 優先順位そのものが「今この人物は何をしているか」の定義になる。
 *   ガード > 近接の振り > 撃った直後 > リロード中 > 歩いている > 立っている
 *
 * 歩きのコマは**時間ではなく進んだ距離**で選ぶ。時間で回すと、
 * 壁に押し付けられて進んでいない時も足が動き続ける。
 */
function poseFor(
  e: { animT: number; recoil: number; reloadTimer: number; vx: number; vy: number },
  time: number,
  guarding: boolean,
): [CharVariant, number] {
  if (guarding) return ['guard', 0];
  if (e.recoil > 0) return ['shoot', e.recoil > 0.06 ? 0 : 1];
  if (e.reloadTimer > 0) return ['reload', Math.floor(e.reloadTimer * 9) & 1];
  const speed = Math.hypot(e.vx, e.vy);
  if (speed > 18) return ['walk', Math.floor(e.animT / 13) & 3];
  // 立っている間の呼吸。ここだけは距離が進まないので時間で回す
  return ['idle', Math.floor(time * 1.6) & 1];
}

/**
 * 内部バッファの目標の高さ。ここが実質のドットの粗さを決める。
 *
 * 360 から 264 へ落としてある。1 ドットが大きいほど古い機械の絵に近づき、
 * ドットひとつひとつが「置いた」ものに見えてくる。
 * これ以上落とすと 12px の日本語が潰れて読めなくなるので、ここが下限。
 */
const TARGET_H = 264;

export class Renderer {
  /** 表示用キャンバス */
  canvas: HTMLCanvasElement;
  private outCtx: CanvasRenderingContext2D;

  /** 内部の低解像度バッファ */
  buffer: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;

  camera = new Camera();
  effects = new Effects();
  lighting = new Lighting();

  /** 表示 1px あたりの内部 px 数（整数） */
  pixelScale = 2;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const oc = canvas.getContext('2d', { alpha: false });
    if (!oc) throw new Error('2D context unavailable');
    this.outCtx = oc;

    this.buffer = document.createElement('canvas');
    const bc = this.buffer.getContext('2d', { alpha: false });
    if (!bc) throw new Error('2D context unavailable');
    this.ctx = bc;
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    // 整数倍にしないとドットの大きさが揃わない
    this.pixelScale = Math.max(1, Math.round(h / TARGET_H));
    const bw = Math.ceil(w / this.pixelScale);
    const bh = Math.ceil(h / this.pixelScale);
    if (this.buffer.width !== bw || this.buffer.height !== bh) {
      this.buffer.width = bw;
      this.buffer.height = bh;
    }
    this.camera.setViewport(bw, bh);
  }

  /** 表示座標 → 内部バッファ座標 */
  displayToBuffer(x: number, y: number): { x: number; y: number } {
    return { x: x / this.pixelScale, y: y / this.pixelScale };
  }

  /**
   * 内部バッファを表示キャンバスへ拡大転送し、走査線を掛ける。
   *
   * 走査線は**表示側**に描く。内部バッファ（高さ 264）に 1px おきの線を
   * 引くと、ゲームの絵そのものが半分消えてしまう。
   * 表示側なら、拡大された 1 ドットの中に細い線が入るだけで済む。
   */
  present(): void {
    const o = this.outCtx;
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.imageSmoothingEnabled = false;
    o.globalCompositeOperation = 'source-over';
    o.globalAlpha = 1;
    o.drawImage(
      this.buffer,
      0,
      0,
      this.buffer.width,
      this.buffer.height,
      0,
      0,
      this.buffer.width * this.pixelScale,
      this.buffer.height * this.pixelScale,
    );
    // 拡大率が上がるほど線の間隔も広げる。等倍で見ると常に同じ密度になる
    drawScanlines(o, this.canvas.width, this.canvas.height, Math.max(2, this.pixelScale), 0.3);
  }

  /**
   * @param cursorBufX 照準カーソルの内部バッファ座標
   */
  draw(world: World, theme: Theme, time: number, cursorBufX: number, cursorBufY: number): void {
    const ctx = this.ctx;
    const cam = this.camera;
    const W = this.buffer.width;
    const H = this.buffer.height;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#05040a';
    ctx.fillRect(0, 0, W, H);

    const view = cam.visibleRect();

    ctx.save();
    cam.apply(ctx);

    // ---- 1. 建物の外側 ----
    const vp = voidPattern(ctx, theme);
    ctx.fillStyle = vp ?? theme.void;
    ctx.fillRect(
      world.bounds.x - 400,
      world.bounds.y - 400,
      world.bounds.w + 800,
      world.bounds.h + 800,
    );

    // ---- 2. 部屋ごとの床 ----
    // まず全面をテーマ既定の床で塗ってから、部屋を上に重ねる。
    // 部屋の矩形は壁の手前で止まるので、ドアの開口部（壁の厚みぶんの帯）は
    // どの部屋にも属さない。先に塗っておかないと、そこだけ
    // 建物の外側のレンガが覗いて床に穴が空いて見える。
    {
      const fp = floorPattern(ctx, 'plain', theme.floor, theme.floorAlt);
      ctx.fillStyle = fp ?? theme.floor;
      ctx.fillRect(world.bounds.x, world.bounds.y, world.bounds.w, world.bounds.h);
    }
    if (world.rooms.length > 0) {
      for (const rm of world.rooms) {
        if (!rectsOverlap(rm.rect, view)) continue;
        const fp = floorPattern(ctx, rm.style, rm.a, rm.b);
        ctx.save();
        // 柄を部屋の左上に揃える。部屋ごとに縞の出方が揃って見える
        ctx.translate(Math.round(rm.rect.x), Math.round(rm.rect.y));
        ctx.fillStyle = fp ?? rm.a;
        ctx.fillRect(0, 0, Math.round(rm.rect.w), Math.round(rm.rect.h));
        ctx.restore();
      }
    }

    // ---- 3. 血痕 ----
    this.effects.drawDecals(ctx);

    if (world.exit) {
      const done = world.aliveEnemies() === 0;
      const s = exitSprite();
      ctx.globalAlpha = done ? 0.75 + 0.25 * Math.sin(time * 6) : 0.28;
      ctx.drawImage(s, Math.round(world.exit.x - s.width / 2), Math.round(world.exit.y - s.height / 2));
      ctx.globalAlpha = 1;
    }

    for (const f of world.furniture) {
      if (!rectsOverlap(f.rect, view)) continue;
      const spr = furnitureSprite(f.kind, Math.round(f.rect.w), Math.round(f.rect.h));
      ctx.drawImage(spr, Math.round(f.rect.x), Math.round(f.rect.y));
    }

    for (const g of world.glass) {
      if (!rectsOverlap(g.rect, view)) continue;
      this.drawGlass(ctx, g.rect, g.broken, theme);
    }

    for (const d of world.doors) {
      if (!d.alive) continue;
      this.drawDoor(ctx, d);
    }

    // ---- 5. 壁。明るいクリーム色の帯として描く ----
    for (const w of world.walls) {
      if (!rectsOverlap(w, view)) continue;
      const ww = Math.max(1, Math.round(w.w));
      const wh = Math.max(1, Math.round(w.h));
      ctx.drawImage(wallSprite(theme, ww, wh), Math.round(w.x), Math.round(w.y));
    }

    // 壁に付いた血は壁の上。床の血痕（3.）と同じ層に置くと
    // 壁の絵で覆われて一切見えない
    this.effects.drawWallDecals(ctx);

    ctx.restore();

    // ---- 6. 色付きの影。環境レイヤにだけ掛ける ----
    // キャラクターに掛けないのが要点。暗い部屋でも敵と武器は必ず見える
    const lights = [...world.lights, Lighting.playerLight(world.player.x, world.player.y, theme)];
    this.lighting.shade(ctx, cam, lights, this.effects.transientLights, theme, time, W, H);

    // ---- 7. エンティティ ----
    ctx.save();
    cam.apply(ctx);

    // ---- 死体。倒れきるまでの短い間だけ、まだ滑っている ----
    for (const c of world.corpses) {
      // 崩れ落ちる 0.25 秒。前へ少し流れてから止まる
      const fall = Math.min(1, c.age / 0.25);
      const slide = (1 - fall) * (1 - fall) * 6;
      const kind = c.type === 'civilian' ? 'civilian' : c.type === 'player' ? 'player' : c.type;
      this.blit(
        ctx,
        charSprite(kind, 'corpse', dirIndex(c.angle)),
        c.x + Math.cos(c.angle) * slide,
        c.y + Math.sin(c.angle) * slide,
      );
    }

    // ---- 金貨 ----
    for (const c of world.coins) {
      if (!c.alive) continue;
      const s = coinSprite();
      // ゆっくり上下させる。床の柄に紛れないように
      const bob = Math.round(Math.sin(time * 3 + c.id) * 1.5);
      ctx.drawImage(s, Math.round(c.x) - (s.width >> 1), Math.round(c.y) - (s.height >> 1) + bob);
    }

    // ---- 立っている人物と、逃げ回る客 ----
    for (const a of world.actors) {
      if (!a.alive) continue;
      this.blit(ctx, actorSprite(a.who, dirIndex(a.angle)), a.x, a.y);
      if (a.panic > 0) {
        // 逃げている印。敵の警戒リングと混同しないよう色を分ける
        ctx.fillStyle = '#ffffff';
        const bob = Math.round(Math.abs(Math.sin(time * 12 + a.id)) * 2);
        const px = Math.round(a.x);
        const py = Math.round(a.y) - 20 - bob;
        ctx.fillRect(px, py, 2, 5);
        ctx.fillRect(px, py + 6, 2, 2);
      } else if (a.talk) {
        const s = talkSprite();
        const bob = Math.round(Math.sin(time * 4 + a.id) * 1.5);
        ctx.globalAlpha = a.talked ? 0.45 : 1;
        ctx.drawImage(s, Math.round(a.x) - (s.width >> 1), Math.round(a.y) - 22 + bob);
        ctx.globalAlpha = 1;
      }
    }

    for (const p of world.pickups) {
      if (!p.alive) continue;
      const def = getWeapon(p.weapon.id);
      if (def.category === 'fists') continue;
      // 拾えることが分かるよう、足元で光の輪が広がる
      const pulse = (time * 1.1 + p.id * 0.37) % 1;
      ctx.globalAlpha = (1 - pulse) * 0.4;
      ctx.fillStyle = theme.accent2;
      const rr = Math.round(2 + pulse * 8);
      for (let i = 0; i < 12; i++) {
        const aa = (i / 12) * Math.PI * 2;
        ctx.fillRect(
          Math.round(p.x + Math.cos(aa) * rr),
          Math.round(p.y + Math.sin(aa) * rr),
          1,
          1,
        );
      }
      ctx.globalAlpha = 1;
      // 落ちた直後は跳ねる。settleTimer が残っている間だけ持ち上げる
      const hop = p.settleTimer > 0 ? Math.round(Math.sin(p.settleTimer * 12) * 3) : 0;
      this.blit(ctx, pickupSprite(def.id, dirIndex(p.angle)), p.x, p.y - hop);
      // 弾切れは一目で分かるように
      if (def.magSize > 0 && p.weapon.ammo === 0 && p.weapon.spareMags === 0) {
        ctx.fillStyle = '#ff4a4a';
        const px = Math.round(p.x);
        const py = Math.round(p.y) - 8;
        ctx.fillRect(px - 2, py - 2, 5, 1);
        ctx.fillRect(px - 2, py + 2, 5, 1);
      }
    }

    for (const t of world.thrown) {
      if (!t.alive) continue;
      this.blit(ctx, pickupSprite(t.weapon.id, dirIndex(t.angle)), t.x, t.y);
    }

    // 蹴り開けられるドアの強調（歩いてぶつかると開くことを示す）
    if (world.player.alive) {
      const d = nearestClosedDoorWithin(world, world.player.radius + T.door.kickRange + 26);
      if (d) {
        const r = doorRect(d);
        ctx.strokeStyle = '#ffd24a';
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.4 + 0.4 * Math.sin(time * 9);
        ctx.strokeRect(
          Math.round(r.x) - 1.5,
          Math.round(r.y) - 1.5,
          Math.round(r.w) + 3,
          Math.round(r.h) + 3,
        );
        ctx.globalAlpha = 1;
      }
    }

    for (const e of world.enemies) {
      if (!e.alive) continue;
      this.drawEnemy(ctx, world, e, time);
    }

    if (world.player.alive) this.drawPlayer(ctx, world, theme, time);

    // 弾。見えないと避けられないので必ず明るく描く
    for (const b of world.bullets) {
      if (!b.alive) continue;
      const x = Math.round(b.x);
      const y = Math.round(b.y);
      const tx = Math.round(b.x - b.vx * 0.012);
      const ty = Math.round(b.y - b.vy * 0.012);
      ctx.fillStyle = b.fromPlayer ? '#fff6d0' : '#ff9a3c';
      ctx.fillRect(x - 1, y - 1, 2, 2);
      ctx.fillStyle = b.fromPlayer ? '#8a8470' : '#8a5a24';
      ctx.fillRect(tx, ty, 1, 1);
      ctx.fillRect(Math.round((x + tx) / 2), Math.round((y + ty) / 2), 1, 1);
    }

    this.effects.draw(ctx);

    ctx.restore();

    // ---- 8. ネオンの芯を加算する ----
    this.lighting.overlay(ctx, cam, lights, this.effects.transientLights, theme, time, W, H);

    // ---- 8.5 天候。雨と湯気 ----
    // 場所そのものの記憶に直結する要素なので、光より前ではなく後ろに置く。
    // 光の芯の上に降らせないと、雨が発光しているように見えてしまう
    if (theme.rain) this.drawRain(ctx, W, H, time, theme.rain);
    if (theme.haze) this.drawHaze(ctx, W, H, time, theme.haze);

    // ---- 9. 色調補正。寒色へ寄せてから暖色を少し戻す ----
    // 映画側の画の骨格がこの「寒色の影 × 暖色の光」なので、
    // 画面全体にも同じ傾きを掛けて統一する
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (theme.gradeCoolAmount > 0) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = theme.gradeCoolAmount;
      ctx.fillStyle = theme.gradeCool;
      ctx.fillRect(0, 0, W, H);
    }
    if (theme.gradeWarmAmount > 0) {
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = theme.gradeWarmAmount;
      ctx.fillStyle = theme.gradeWarm;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.restore();

    // ---- 情報（ロビーで買う）。見渡している間だけ敵の位置に印 ----
    // 常時表示にすると偵察そのものが不要になるので、
    // Shift を押している間＝足が止まっている間だけに限る
    if (world.intel && world.looking) {
      for (const e of world.enemies) {
        if (!e.alive) continue;
        const s = cam.worldToScreen(e.x, e.y);
        if (s.x < -8 || s.y < -8 || s.x > W + 8 || s.y > H + 8) continue;
        const x = Math.round(s.x);
        const y = Math.round(s.y);
        ctx.fillStyle = e.boss !== null ? '#ffffff' : '#ff3a4a';
        ctx.globalAlpha = 0.55 + 0.35 * Math.sin(time * 5 + e.id);
        ctx.fillRect(x - 3, y - 3, 7, 1);
        ctx.fillRect(x - 3, y + 3, 7, 1);
        ctx.fillRect(x - 3, y - 3, 1, 7);
        ctx.fillRect(x + 3, y - 3, 1, 7);
        ctx.globalAlpha = 1;
      }
    }

    // ---- 照準。カーソルの位置に描く ----
    // ワールドではなく画面に固定されているので、カメラ変換の外で描く。
    // 台本の場面は照準を出さない（呼び出し側が画面外の座標を渡してくる）
    const aimVisible = cursorBufX > -500 && cursorBufY > -500;
    if (world.player.alive && aimVisible) {
      const p = world.player;
      const ps = cam.worldToScreen(p.x, p.y);
      const def = getWeapon(p.weapon.id);

      // プレイヤーからカーソルへ伸びる点線。射線が読める
      const dx = cursorBufX - ps.x;
      const dy = cursorBufY - ps.y;
      const len = Math.hypot(dx, dy);
      if (len > 20) {
        ctx.fillStyle = isGun(def) ? theme.accent : '#ffffff';
        ctx.globalAlpha = 0.3;
        const steps = Math.floor(len / 7);
        for (let i = 2; i < steps; i++) {
          ctx.fillRect(Math.round(ps.x + (dx * i) / steps), Math.round(ps.y + (dy * i) / steps), 1, 1);
        }
        ctx.globalAlpha = 1;
      }

      const r = reticleSprite();
      ctx.drawImage(r, Math.round(cursorBufX) - (r.width >> 1), Math.round(cursorBufY) - (r.height >> 1));
    }

    // ---- 10. 周辺減光 ----
    if (theme.vignette > 0) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const g = ctx.createRadialGradient(
        W / 2,
        H / 2,
        Math.min(W, H) * 0.34,
        W / 2,
        H / 2,
        Math.max(W, H) * 0.72,
      );
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(4,6,14,${theme.vignette})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    // ---- 11. ブラウン管の質感 ----
    // 明滅を先、粒子を後。逆にすると粒子まで一緒に明滅してしまい、
    // 画面全体が単に点滅しているだけに見える
    drawFlicker(ctx, W, H, time, theme.flicker);
    drawGrain(ctx, W, H, time, theme.grain);
  }

  /** スプライトを中心合わせで整数座標に貼る */
  private blit(ctx: CanvasRenderingContext2D, spr: HTMLCanvasElement, x: number, y: number): void {
    ctx.drawImage(spr, Math.round(x) - SPRITE / 2, Math.round(y) - SPRITE / 2);
  }

  /**
   * 雨。画面に固定した斜めの線を降らせる。
   * ワールド座標で降らせるとカメラが動くたびに雨の列がずれて見えるので、
   * ここは画面座標で処理する。
   */
  private drawRain(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    time: number,
    amount: number,
  ): void {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const n = Math.round(150 * amount);
    ctx.fillStyle = '#b8d0e8';
    ctx.globalAlpha = 0.32;
    for (let i = 0; i < n; i++) {
      // i ごとに固有の落下速度と位相を持たせる
      const speed = 340 + (i % 7) * 70;
      const x = (i * 97) % (W + 60);
      const y = ((i * 53 + time * speed) % (H + 40)) - 20;
      const len = 4 + (i % 3) * 2;
      for (let k = 0; k < len; k++) {
        ctx.fillRect(Math.round(x - k * 0.7), Math.round(y - k * 2), 1, 1);
      }
    }
    // 落ちた雨の弾け
    ctx.globalAlpha = 0.22;
    for (let i = 0; i < 26; i++) {
      const x = (i * 211 + Math.floor(time * 3) * 97) % W;
      const y = (i * 137 + Math.floor(time * 3) * 61) % H;
      ctx.fillRect(x, y, 2, 1);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /** 湯気・埃。ゆっくり横へ流れる大きな斑 */
  private drawHaze(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    time: number,
    color: string,
  ): void {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = color;
    for (let i = 0; i < 16; i++) {
      const phase = time * (8 + (i % 5) * 4) + i * 71;
      const x = (phase % (W + 160)) - 80;
      const y = (i * 97) % H;
      const r = 26 + (i % 4) * 14;
      ctx.globalAlpha = 0.05 + 0.03 * Math.sin(time * 0.7 + i);
      ctx.fillRect(Math.round(x - r), Math.round(y - r / 2), r * 2, r);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    world: World,
    theme: Theme,
    time: number,
  ): void {
    const p = world.player;
    const d = dirIndex(p.angle);

    // 近接の振りだけは硬直の進み具合から 3 コマを割り当てる。
    // 振りかぶり → 打ち込み → 流れ、が読めないと当たったのか分からない
    let variant: CharVariant;
    let frame: number;
    const swinging = p.recovery > 0 && (p.action === 'melee' || p.action === 'strike');
    if (swinging) {
      const t = 1 - p.recovery / Math.max(0.001, p.recoveryTotal);
      variant = 'melee';
      frame = t < 0.34 ? 0 : t < 0.66 ? 1 : 2;
    } else {
      [variant, frame] = poseFor(p, time, p.guarding);
    }

    this.blit(ctx, charSprite('player', variant, d, p.outfit, frame), p.x, p.y);
    const def = getWeapon(p.weapon.id);
    // 素手のとどめの間だけ武器を隠す。刺す・叩く・撃つは
    // その武器が相手に届くところを見せないと、何をしたのか分からない
    if (def.category !== 'fists' && !(p.finishId !== 0 && p.finishStyle === 'pummel')) {
      // 体と同じずれを掛ける。掛けないと反動で体だけが下がる
      const [ox, oy] = weaponOffset(variant, frame, p.angle);
      this.blit(ctx, weaponSprite(def.id, d), p.x + ox, p.y + oy);
    }

    // ---- とどめ ----
    // ジョンはその場から動かない。腕だけが相手の位置まで伸びる。
    // 到達点を固定値にすると、離れた相手を空振りしているように見えるので、
    // 相手の実際の位置まで届かせる
    if (p.finishId !== 0) {
      const target = world.enemyById(p.finishId);
      const span = target ? Math.hypot(target.x - p.x, target.y - p.y) : 16;
      const t = p.finishSwing;
      // 振りかぶりで手元、当たる瞬間に相手の位置
      const swing = p.finishStyle === 'pummel' ? 1 - Math.abs(t * 2 - 1) : t;
      const reach = 5 + swing * Math.max(10, span - 3);
      const fx = Math.round(p.x + Math.cos(p.angle) * reach);
      const fy = Math.round(p.y + Math.sin(p.angle) * reach);

      if (p.finishStyle === 'pummel') {
        // 拳
        ctx.fillStyle = '#1a1018';
        ctx.fillRect(fx - 3, fy - 3, 6, 6);
        ctx.fillStyle = '#e8c8a0';
        ctx.fillRect(fx - 2, fy - 2, 4, 4);
      } else {
        // 武器の先端。腕を線で繋いで、伸ばしていることを見せる
        ctx.fillStyle = '#1a1018';
        for (let i = 4; i < reach; i++) {
          ctx.fillRect(
            Math.round(p.x + Math.cos(p.angle) * i),
            Math.round(p.y + Math.sin(p.angle) * i),
            1,
            1,
          );
        }
        ctx.fillStyle = p.finishStyle === 'execute' ? '#ffe6a8' : '#e8eef8';
        ctx.fillRect(fx - 1, fy - 1, 3, 3);
      }

      // 決まる瞬間の衝撃
      if (t > 0.88) {
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          ctx.fillRect(fx + Math.round(Math.cos(a) * 6), fy + Math.round(Math.sin(a) * 6), 1, 1);
        }
      }
    }

    // ガードの構え具合と残り耐久を、体の前の弧の色で示す
    if (p.guarding) {
      const frac = p.suitIntegrity / p.suitMax;
      const ready = Math.min(1, p.guardRaise / T.suit.raiseTime);
      const col = frac > 0.5 ? '#9fe8ff' : frac > 0.22 ? '#ffd36a' : '#ff6a4a';
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.35 + 0.55 * ready;
      const half = (T.suit.frontArcDeg * Math.PI) / 180;
      const steps = 22;
      for (let i = 0; i <= steps; i++) {
        const a = p.angle - half * frac + ((half * frac * 2) * i) / steps;
        ctx.fillRect(
          Math.round(p.x + Math.cos(a) * 15),
          Math.round(p.y + Math.sin(a) * 15),
          1,
          1,
        );
      }
      ctx.globalAlpha = 1;
    }

    // 硬直中の表示
    if (p.recovery > 0 && p.action !== 'none') {
      ctx.globalAlpha = 0.5 * (p.recovery / Math.max(0.001, p.recoveryTotal));
      ctx.fillStyle = theme.accent2;
      ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 17, 3, 1);
      ctx.globalAlpha = 1;
    }
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, world: World, e: World['enemies'][number], time: number): void {
    const d = dirIndex(e.angle);
    const downed = e.knockdownTimer > 0;
    const isShield = e.id === world.player.shieldId;

    // 状態リング。巡回=無し / 調査=黄 / 戦闘=赤 / ボス=白い二重。
    // 持ち場へ帰る敵にはリングを出さない。忘れられたことが読めるのが要点で、
    // 印が消えた敵の後ろは通り抜けられる
    if (!downed) {
      let ring: string | null = null;
      if (e.state === 'combat') ring = '#ff2e4d';
      else if (e.state === 'investigate' || e.state === 'search') ring = '#ffd24a';
      if (isShield) ring = '#ffd24a';
      if (e.boss !== null) {
        // 名前のある相手は一目で分かるようにする。
        // 「撃っても効かない」と気づく前に近づかせるための印
        ctx.fillStyle = '#f0f0ff';
        ctx.globalAlpha = 0.55 + 0.25 * Math.sin(time * 4);
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * Math.PI * 2;
          ctx.fillRect(Math.round(e.x + Math.cos(a) * 19), Math.round(e.y + Math.sin(a) * 19), 1, 1);
        }
        ctx.globalAlpha = 1;
      }
      if (ring) {
        ctx.fillStyle = ring;
        ctx.globalAlpha = e.state === 'combat' ? 0.9 : 0.65;
        const r = 15;
        for (let i = 0; i < 20; i++) {
          const a = (i / 20) * Math.PI * 2;
          ctx.fillRect(Math.round(e.x + Math.cos(a) * r), Math.round(e.y + Math.sin(a) * r), 1, 1);
        }
        ctx.globalAlpha = 1;
      }
    }

    let variant: CharVariant;
    let frame: number;
    if (downed) {
      variant = e.crawling && !e.pinned ? 'crawl' : 'down';
      frame = Math.floor(time * 3) & 1;
    } else if (e.attackWindup > 0) {
      // 振りかぶりの後半で腕が前へ出る。避ける猶予がここで見える
      variant = 'melee';
      frame = e.attackWindup > T.enemy.meleeWindup * 0.45 ? 0 : 1;
    } else {
      [variant, frame] = poseFor(e, time, false);
    }
    this.blit(ctx, charSprite(e.type, variant, d, e.outfit, frame), e.x, e.y);
    if (!downed) {
      const def = getWeapon(e.weapon.id);
      if (def.category !== 'fists') {
        const [ox, oy] = weaponOffset(variant, frame, e.angle);
        this.blit(ctx, weaponSprite(def.id, d), e.x + ox, e.y + oy);
      }
    }

    // 気づいた瞬間の「！」。跳ね上がってから落ちる
    if (e.alertPop > 0) {
      const t = 1 - e.alertPop / 0.6;
      const rise = Math.round(Math.sin(Math.min(1, t * 2) * Math.PI * 0.5) * 8);
      const px = Math.round(e.x);
      const py = Math.round(e.y) - 18 - rise;
      ctx.fillStyle = '#101018';
      ctx.fillRect(px - 2, py - 1, 5, 11);
      ctx.fillStyle = '#ffe14a';
      ctx.fillRect(px - 1, py, 3, 6);
      ctx.fillRect(px - 1, py + 8, 3, 2);
    }

    // 這っている相手は、まだ生きていることが分かるように動きを足す。
    // 死体と同じ絵で止まっていると、とどめを刺す対象だと気づけない
    if (e.crawling && !e.pinned) {
      const w = Math.round(Math.sin(time * 9 + e.id) * 2);
      ctx.fillStyle = '#c02030';
      ctx.fillRect(Math.round(e.x - Math.cos(e.angle) * 9) + w, Math.round(e.y - Math.sin(e.angle) * 9), 2, 2);
    }

    // 怯み表示
    if (e.stunTimer > 0 && !downed) {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + time * 7;
        ctx.fillRect(Math.round(e.x + Math.cos(a) * 16), Math.round(e.y + Math.sin(a) * 16) - 2, 2, 2);
      }
    }
    // 振りかぶり：当たる範囲を出す
    if (e.attackWindup > 0) {
      ctx.fillStyle = '#ff5a3c';
      ctx.globalAlpha = 0.85;
      const steps = 14;
      for (let i = 0; i <= steps; i++) {
        const a = e.angle - 0.8 + (1.6 * i) / steps;
        ctx.fillRect(
          Math.round(e.x + Math.cos(a) * T.enemy.meleeReach),
          Math.round(e.y + Math.sin(a) * T.enemy.meleeReach),
          1,
          1,
        );
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawGlass(
    ctx: CanvasRenderingContext2D,
    r: { x: number; y: number; w: number; h: number },
    broken: boolean,
    theme: Theme,
  ): void {
    const x = Math.round(r.x);
    const y = Math.round(r.y);
    const w = Math.round(r.w);
    const h = Math.round(r.h);

    if (broken) {
      // 割れた枠だけ残す
      ctx.fillStyle = shade(theme.accent2, 0.45);
      for (let i = 0; i < w; i += 3) ctx.fillRect(x + i, y, 1, 1);
      for (let i = 0; i < w; i += 3) ctx.fillRect(x + i, y + h - 1, 1, 1);
      for (let i = 0; i < h; i += 3) ctx.fillRect(x, y + i, 1, 1);
      for (let i = 0; i < h; i += 3) ctx.fillRect(x + w - 1, y + i, 1, 1);
      return;
    }

    ctx.globalAlpha = 0.32;
    ctx.fillStyle = '#9fdcff';
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;
    // 斜めの映り込み
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#e8f8ff';
    for (let i = 0; i < Math.max(w, h); i += 6) {
      const px = x + (i % Math.max(1, w));
      const py = y + (i % Math.max(1, h));
      ctx.fillRect(px, py, 1, 1);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = theme.accent2;
    ctx.fillRect(x, y, w, 1);
    ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillRect(x, y, 1, h);
    ctx.fillRect(x + w - 1, y, 1, h);
  }

  private drawDoor(ctx: CanvasRenderingContext2D, d: World['doors'][number]): void {
    const horizontal = Math.abs(Math.cos(d.angle)) > 0.5;
    const len = Math.max(1, Math.round(d.length));
    const spr = doorSprite(len, 6);
    ctx.save();
    ctx.translate(Math.round(d.x), Math.round(d.y));
    const a = (horizontal ? 0 : Math.PI / 2) + d.swing * d.swingDir * (Math.PI / 2);
    ctx.rotate(a);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(spr, 0, -3);
    ctx.restore();
  }
}
