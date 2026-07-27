/**
 * 描画統括。レイヤの順序が視認性を決める。
 *
 *   1. 床 + 血痕デカール
 *   2. ガラス / 家具 / 壁 / ドア          ← ここまでが「環境」
 *   3. ライトマップを multiply で合成      ← 環境だけを色付けする
 *   4. ネオンの縁を加算合成
 *   5. 死体 / 落ちている武器 / 敵 / プレイヤー / 弾 / パーティクル ← 常に明るいまま
 *   6. HUD
 *
 * 5 にライトを乗せないのが要点。暗い部屋でも敵と武器は必ず見える。
 */

import { getWeapon } from '../config/weapons';
import type { World } from '../world/world';
import type { Theme } from '../levels/schema';
import { Camera } from './camera';
import { Effects } from './effects';
import { Lighting } from './lighting';
import {
  drawCorpse,
  drawDoor,
  drawDoorHint,
  drawEnemy,
  drawFurniture,
  drawGlass,
  drawPickup,
  drawPlayer,
} from './sprites';
import { rectsOverlap } from '../world/collision';
import { resolveSpace } from '../systems/interact';

export class Renderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  camera = new Camera();
  effects = new Effects();
  lighting = new Lighting();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const c = canvas.getContext('2d', { alpha: false });
    if (!c) throw new Error('2D context unavailable');
    this.ctx = c;
  }

  resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.floor(this.canvas.clientWidth * dpr);
    const h = Math.floor(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = Math.max(1, w);
      this.canvas.height = Math.max(1, h);
    }
    this.camera.setViewport(this.canvas.width, this.canvas.height);
  }

  draw(world: World, theme: Theme, time: number): void {
    const ctx = this.ctx;
    const cam = this.camera;
    const W = this.canvas.width;
    const H = this.canvas.height;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#05040a';
    ctx.fillRect(0, 0, W, H);

    const view = cam.visibleRect();

    // ---- 1〜2. 環境 ----
    ctx.save();
    cam.apply(ctx);

    // 床
    ctx.fillStyle = theme.floor;
    ctx.fillRect(world.bounds.x, world.bounds.y, world.bounds.w, world.bounds.h);

    // 床のグリッド（広さの把握を助ける）
    ctx.strokeStyle = theme.floorAlt;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const GRID = 80;
    for (let x = world.bounds.x; x <= world.bounds.x + world.bounds.w; x += GRID) {
      ctx.moveTo(x, world.bounds.y);
      ctx.lineTo(x, world.bounds.y + world.bounds.h);
    }
    for (let y = world.bounds.y; y <= world.bounds.y + world.bounds.h; y += GRID) {
      ctx.moveTo(world.bounds.x, y);
      ctx.lineTo(world.bounds.x + world.bounds.w, y);
    }
    ctx.stroke();

    this.effects.drawDecals(ctx);

    // 脱出地点
    if (world.exit) {
      const done = world.aliveEnemies() === 0;
      ctx.save();
      ctx.globalAlpha = done ? 0.55 + 0.25 * Math.sin(time * 5) : 0.18;
      ctx.fillStyle = done ? '#4affa0' : '#6a6a80';
      ctx.beginPath();
      ctx.arc(world.exit.x, world.exit.y, world.exit.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = done ? 1 : 0.4;
      ctx.strokeStyle = done ? '#4affa0' : '#6a6a80';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    for (const f of world.furniture) {
      if (!rectsOverlap(f.rect, view)) continue;
      drawFurniture(ctx, f, theme);
    }
    for (const g of world.glass) {
      if (!rectsOverlap(g.rect, view)) continue;
      drawGlass(ctx, g, theme);
    }

    // 壁
    for (const w of world.walls) {
      if (!rectsOverlap(w, view)) continue;
      ctx.fillStyle = theme.wall;
      ctx.fillRect(w.x, w.y, w.w, w.h);
    }

    for (const d of world.doors) {
      if (!d.alive) continue;
      drawDoor(ctx, d, theme);
    }

    ctx.restore();

    // ---- 3. ライトマップ ----
    const lights = [...world.lights, Lighting.playerLight(world.player.x, world.player.y, theme)];
    this.lighting.composite(ctx, cam, lights, this.effects.transientLights, theme, time, W, H);

    // ---- 4. ネオンの縁（加算） ----
    ctx.save();
    cam.apply(ctx);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = theme.wallEdge;
    ctx.lineWidth = 1.2;
    for (const w of world.walls) {
      if (!rectsOverlap(w, view)) continue;
      ctx.strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.restore();

    // ---- 5. エンティティ（ライトを乗せない） ----
    ctx.save();
    cam.apply(ctx);

    for (const c of world.corpses) drawCorpse(ctx, c, theme);
    for (const p of world.pickups) {
      if (!p.alive) continue;
      drawPickup(ctx, p, time);
    }

    // 投擲中の武器
    for (const t of world.thrown) {
      if (!t.alive) continue;
      const def = getWeapon(t.weapon.id);
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.angle);
      ctx.fillStyle = def.color;
      ctx.fillRect(-def.visualLength / 2, -2, def.visualLength, 4);
      ctx.restore();
    }

    // キック可能なドアの強調（Space が何をするかを示す）
    if (world.player.alive) {
      const sp = resolveSpace(world);
      if (sp.kind === 'doorKick') drawDoorHint(ctx, sp.door);
    }

    for (const e of world.enemies) {
      if (!e.alive) continue;
      drawEnemy(ctx, e, e.id === world.player.shieldId);
    }

    if (world.player.alive) drawPlayer(ctx, world.player, theme);

    // 弾。見えないと避けられないので必ず明るく描く
    ctx.lineCap = 'round';
    for (const b of world.bullets) {
      if (!b.alive) continue;
      const tailX = b.x - b.vx * 0.014;
      const tailY = b.y - b.vy * 0.014;
      ctx.strokeStyle = b.fromPlayer ? '#ffffff' : '#ff9a3c';
      ctx.lineWidth = 2.6;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.lineCap = 'butt';

    this.effects.draw(ctx);

    ctx.restore();

    // ---- ビネット（雰囲気だけ。中心は暗くしない） ----
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.36, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}
