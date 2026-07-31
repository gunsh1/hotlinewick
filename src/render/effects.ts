/**
 * エフェクト。
 *
 * 企画書 12 章の要求は「攻撃結果を瞬間的に判断できること」なので、
 * 見栄えより見分けやすさを優先する。特に防弾スーツへの着弾は
 * 通常被弾（赤い血）と別の色・形（白青い火花＋リング）にする。
 *
 * ドット絵に合わせ、粒子は整数座標に 1px 単位で置く。
 * 半透明のグラデーションは使わない（低解像度では濁って見えるだけ）。
 *
 * **軸に揃った四角は描かない。** 2x2 や 3x3 の塊を置くと、
 * 何を描いても等しく「四角」に見えてしまい、血が血に見えない。
 * 血の粒は進行方向に伸びる筋、肉片は回転する不定形として描く。
 * 血痕も同じで、飛沫は回転した細い筋、塊は崩れた円で作る。
 */

import { T } from '../config/tuning';
import type { FxEvent } from '../core/events';
import { Rng } from '../core/rng';
import type { Theme } from '../levels/schema';
import type { Rect } from '../world/types';
import { PixelBuf, shade } from './pixel';

type PKind = 'blood' | 'spark' | 'glass' | 'casing' | 'smoke' | 'ring' | 'flash' | 'gore';

interface Particle {
  kind: PKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  drag: number;
  color: string;
  /** 肉片の向き。形が回るので、同じ塊でも毎回違う輪郭になる */
  rot: number;
}

export class Effects {
  private parts: Particle[] = [];
  private rng = new Rng(0xc0ffee);

  /** 血だまりなどの永続デカール。ワールド解像度で 1 枚持つ */
  private decals: HTMLCanvasElement | null = null;
  private decalCtx: CanvasRenderingContext2D | null = null;

  /**
   * 壁に付いた血。床とは別の層で持つ。
   *
   * 床の血痕は壁より下に敷かれるので、同じ層に描くと壁の絵で隠れて
   * 全く見えない。壁の上に載せる層をもう 1 枚用意する。
   */
  private wallDecals: HTMLCanvasElement | null = null;
  private wallCtx: CanvasRenderingContext2D | null = null;

  /**
   * 血が当たって止まるもの（壁・家具・閉じたドア）。
   *
   * 「壁が近ければ壁にも散る」を距離で判定はしない。
   * 粒子が実際に飛んで当たった所に残す方が、近い壁だけが汚れるという
   * 当たり前の結果になり、角に追い詰めて殺した時の画が変わる。
   */
  private blockers: readonly Rect[] = [];

  transientLights: {
    x: number;
    y: number;
    r: number;
    color: string;
    life: number;
    max: number;
  }[] = [];

  shake = 0;
  hitStop = 0;

  initDecals(w: number, h: number): void {
    const ww = Math.max(1, Math.ceil(w));
    const hh = Math.max(1, Math.ceil(h));
    const floor = document.createElement('canvas');
    floor.width = ww;
    floor.height = hh;
    this.decals = floor;
    this.decalCtx = floor.getContext('2d');
    if (this.decalCtx) this.decalCtx.imageSmoothingEnabled = false;

    const wall = document.createElement('canvas');
    wall.width = ww;
    wall.height = hh;
    this.wallDecals = wall;
    this.wallCtx = wall.getContext('2d');
    if (this.wallCtx) this.wallCtx.imageSmoothingEnabled = false;
  }

  /** 血が当たって止まるものを毎フレーム渡す（ドアが開けば変わる） */
  setBlockers(rects: readonly Rect[]): void {
    this.blockers = rects;
  }

  clear(): void {
    this.parts.length = 0;
    this.transientLights.length = 0;
    this.shake = 0;
    this.hitStop = 0;
    if (this.decalCtx && this.decals) {
      this.decalCtx.clearRect(0, 0, this.decals.width, this.decals.height);
    }
    if (this.wallCtx && this.wallDecals) {
      this.wallCtx.clearRect(0, 0, this.wallDecals.width, this.wallDecals.height);
    }
  }

  private add(p: Omit<Particle, 'rot'> & { rot?: number }): void {
    if (this.parts.length > 900) this.parts.shift();
    this.parts.push({ ...p, rot: p.rot ?? this.rng.range(0, 6.28) });
  }

  spawn(fx: FxEvent, theme: Theme): void {
    const r = this.rng;
    switch (fx.kind) {
      case 'muzzle': {
        // 発砲の瞬間だけ部屋が暖色に照らされる。
        // 寒色の暗部の中で一瞬だけ暖色が走るのが、
        // 参考にしている映画の画の一番の見どころ
        this.transientLights.push({
          x: fx.x,
          y: fx.y,
          r: 190 * fx.power,
          color: '#ffa040',
          life: 0.09,
          max: 0.09,
        });
        this.add({
          kind: 'flash',
          x: fx.x + Math.cos(fx.angle) * 3,
          y: fx.y + Math.sin(fx.angle) * 3,
          vx: Math.cos(fx.angle) * 40,
          vy: Math.sin(fx.angle) * 40,
          life: 0.05,
          maxLife: 0.05,
          size: 3 * fx.power,
          drag: 0,
          color: '#fff0c0',
        });
        for (let i = 0; i < 3; i++) {
          const a = fx.angle + r.spread(0.4);
          this.add({
            kind: 'smoke',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(40, 130),
            vy: Math.sin(a) * r.range(40, 130),
            life: r.range(0.12, 0.26),
            maxLife: 0.26,
            size: 2,
            drag: 5,
            color: '#8a7f74',
          });
        }
        this.shake += 1.1 * fx.power;
        break;
      }

      case 'casing': {
        const a = fx.angle + Math.PI / 2 + r.spread(0.5);
        this.add({
          kind: 'casing',
          x: fx.x,
          y: fx.y,
          vx: Math.cos(a) * r.range(60, 130),
          vy: Math.sin(a) * r.range(60, 130),
          life: T.fx.casingLife,
          maxLife: T.fx.casingLife,
          size: 1,
          drag: 6.5,
          color: '#d8b45a',
        });
        break;
      }

      case 'impact': {
        const n = Math.round(5 * fx.power);
        for (let i = 0; i < n; i++) {
          const a = fx.angle + r.spread(1.0);
          this.add({
            kind: 'spark',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(60, 210),
            vy: Math.sin(a) * r.range(60, 210),
            life: r.range(0.07, 0.18),
            maxLife: 0.18,
            size: 1,
            drag: 9,
            color: '#ffe6a8',
          });
        }
        this.shake += 0.6 * fx.power;
        break;
      }

      case 'blood': {
        this.spray(fx.x, fx.y, fx.angle, fx.power, theme.blood);
        this.paintBlood(fx.x, fx.y, 6.5 * fx.power, theme.blood, fx.angle);
        this.shake += 1.8 * fx.power;
        this.hitStop = Math.max(this.hitStop, T.fx.hitStopKill);
        break;
      }

      case 'suitHit': {
        // 通常被弾と明確に区別する：白青い火花 + 広がるリング
        this.transientLights.push({
          x: fx.x,
          y: fx.y,
          r: 66,
          color: '#bfe4ff',
          life: 0.1,
          max: 0.1,
        });
        this.add({
          kind: 'ring',
          x: fx.x,
          y: fx.y,
          vx: 0,
          vy: 0,
          life: 0.22,
          maxLife: 0.22,
          size: 5,
          drag: 0,
          color: '#9fd8ff',
        });
        for (let i = 0; i < 9; i++) {
          const a = fx.angle + Math.PI + r.spread(1.1);
          this.add({
            kind: 'spark',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(90, 260),
            vy: Math.sin(a) * r.range(90, 260),
            life: r.range(0.08, 0.22),
            maxLife: 0.22,
            size: 1,
            drag: 8,
            color: '#dff0ff',
          });
        }
        this.shake += 2.6 * fx.power;
        break;
      }

      case 'shieldBreak': {
        this.add({
          kind: 'ring',
          x: fx.x,
          y: fx.y,
          vx: 0,
          vy: 0,
          life: 0.4,
          maxLife: 0.4,
          size: 9,
          drag: 0,
          color: '#ff7a3c',
        });
        this.shake += 5;
        break;
      }

      case 'glassBreak': {
        for (let i = 0; i < T.fx.glassParticles; i++) {
          const a = fx.angle + r.spread(1.4);
          this.add({
            kind: 'glass',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(80, 280),
            vy: Math.sin(a) * r.range(80, 280),
            life: r.range(0.25, 0.7),
            maxLife: 0.7,
            size: r.next() > 0.5 ? 2 : 1,
            drag: 4,
            color: '#bfe8ff',
          });
        }
        this.shake += 2.4;
        break;
      }

      case 'doorKick': {
        for (let i = 0; i < 10; i++) {
          const a = fx.angle + r.spread(1.2);
          this.add({
            kind: 'smoke',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(50, 170),
            vy: Math.sin(a) * r.range(50, 170),
            life: r.range(0.18, 0.45),
            maxLife: 0.45,
            size: 3,
            drag: 4,
            color: '#9a8f84',
          });
        }
        this.shake += 6;
        break;
      }

      case 'disarm': {
        this.add({
          kind: 'ring',
          x: fx.x,
          y: fx.y,
          vx: 0,
          vy: 0,
          life: 0.2,
          maxLife: 0.2,
          size: 6,
          drag: 0,
          color: '#ffffff',
        });
        this.shake += 1.6 * fx.power;
        break;
      }

      case 'bossBlock': {
        // 弾が効かないことは一目で伝わらないといけない。
        // 分からないまま撃ち尽くすと詰むので、ここは派手にする
        this.transientLights.push({
          x: fx.x,
          y: fx.y,
          r: 54,
          color: '#ffd08a',
          life: 0.08,
          max: 0.08,
        });
        this.add({
          kind: 'ring',
          x: fx.x,
          y: fx.y,
          vx: 0,
          vy: 0,
          life: 0.18,
          maxLife: 0.18,
          size: 4,
          drag: 0,
          color: '#ffe0a0',
        });
        for (let i = 0; i < 12; i++) {
          const a = fx.angle + r.spread(1.3);
          this.add({
            kind: 'spark',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(120, 330),
            vy: Math.sin(a) * r.range(120, 330),
            life: r.range(0.08, 0.24),
            maxLife: 0.24,
            size: 1,
            drag: 7,
            color: '#fff2c8',
          });
        }
        this.shake += 2.2;
        break;
      }

      case 'coin': {
        this.transientLights.push({
          x: fx.x,
          y: fx.y,
          r: 40,
          color: '#ffd24a',
          life: 0.2,
          max: 0.2,
        });
        for (let i = 0; i < 7; i++) {
          const a = r.range(0, 6.28);
          this.add({
            kind: 'spark',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(20, 70),
            vy: Math.sin(a) * r.range(20, 70) - 40,
            life: r.range(0.2, 0.45),
            maxLife: 0.45,
            size: 1,
            drag: 3,
            color: '#ffd24a',
          });
        }
        break;
      }

      case 'fire': {
        this.transientLights.push({
          x: fx.x,
          y: fx.y,
          r: 150 * fx.power,
          color: '#ff8020',
          life: 0.4,
          max: 0.4,
        });
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + r.spread(1.1);
          this.add({
            kind: 'smoke',
            x: fx.x + r.spread(8),
            y: fx.y + r.spread(8),
            vx: Math.cos(a) * r.range(10, 50),
            vy: Math.sin(a) * r.range(30, 90),
            life: r.range(0.3, 0.9),
            maxLife: 0.9,
            size: 3,
            drag: 1.4,
            color: r.next() > 0.45 ? '#ff9a30' : '#6a5a50',
          });
        }
        break;
      }

      case 'finish': {
        // 全方位に噴く。とどめは「向き」ではなく「潰した」の絵
        const n = Math.round(T.fx.bloodParticles * fx.power);
        for (let i = 0; i < n; i++) {
          const a = r.range(0, 6.28);
          this.add({
            kind: 'blood',
            x: fx.x + r.spread(2),
            y: fx.y + r.spread(2),
            vx: Math.cos(a) * r.range(90, 430),
            vy: Math.sin(a) * r.range(90, 430),
            life: r.range(0.25, 0.85),
            maxLife: 0.85,
            size: r.next() > 0.45 ? 3 : 2,
            drag: 4.2,
            color: theme.blood,
          });
        }
        this.spray(fx.x, fx.y, fx.angle, fx.power * 0.85, theme.blood);
        this.paintBlood(fx.x, fx.y, 11 * fx.power, theme.blood, fx.angle);
        this.shake += 8;
        this.hitStop = Math.max(this.hitStop, T.fx.hitStopFinish);
        break;
      }

      /**
       * とどめの途中の一打。まだ死んでいないので死体は出ないが、
       * 殴るたびに床が汚れていく。連打ぶんの跡が残ることで
       * 「時間を掛けて殺した」ことが後から見て分かる。
       */
      case 'pummel': {
        for (let i = 0; i < 7; i++) {
          const a = fx.angle + r.spread(1.3);
          this.add({
            kind: 'blood',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(60, 260),
            vy: Math.sin(a) * r.range(60, 260),
            life: r.range(0.16, 0.48),
            maxLife: 0.48,
            size: r.next() > 0.5 ? 2 : 1,
            drag: 5.5,
            color: theme.blood,
          });
        }
        this.paintBlood(fx.x, fx.y, 3.5, theme.blood, fx.angle);
        this.shake += T.finisher.shake;
        this.hitStop = Math.max(this.hitStop, T.finisher.hitStop);
        break;
      }

      /**
       * 肉片。
       *
       * 血の粒子とは別に、大きくて重く、すぐ落ちて止まるものを混ぜる。
       * 血だけだと「赤い霧」に見えてしまい、質量が出ない。
       */
      case 'gore': {
        const n = Math.round(7 * fx.power);
        for (let i = 0; i < n; i++) {
          const a = fx.angle + r.spread(2.2);
          this.add({
            kind: 'gore',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(70, 280) * fx.power,
            vy: Math.sin(a) * r.range(70, 280) * fx.power,
            life: r.range(0.5, 1.4),
            maxLife: 1.4,
            size: r.range(2, 4.5),
            drag: 8,
            color: r.next() > 0.6 ? shade(theme.blood, 0.55) : theme.blood,
          });
        }
        // 骨の欠片。白を少し混ぜると一気に生々しくなる。
        // 混ぜすぎると骨だらけになるので、潰された死に方の時だけ多くする
        for (let i = 0; i < Math.round(3 * fx.power); i++) {
          const a = r.range(0, 6.28);
          this.add({
            kind: 'gore',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(80, 260),
            vy: Math.sin(a) * r.range(80, 260),
            life: r.range(0.6, 1.5),
            maxLife: 1.5,
            size: 1.8,
            drag: 9,
            color: '#e8dcc0',
          });
        }
        break;
      }

      /** 這っている敵が落とす血の跡。粒子は出さず、床だけ汚す */
      case 'bleed': {
        this.paintSmear(fx.x, fx.y, fx.angle, theme.blood);
        break;
      }
    }
  }

  /**
   * 傷から噴く血。
   *
   * 攻撃の向きへ偏らせた霧に、遠くまで届く細い筋を混ぜる。
   * この筋が壁まで飛んで壁を汚す本体になるので、寿命と速度を長く取る ──
   * すぐ止まる粒子だけだと、どんなに近い壁にも血は届かない。
   */
  private spray(x: number, y: number, angle: number, power: number, color: string): void {
    const r = this.rng;
    const n = Math.round(T.fx.bloodParticles * power);
    for (let i = 0; i < n; i++) {
      const a = angle + r.spread(0.9);
      this.add({
        kind: 'blood',
        x,
        y,
        vx: Math.cos(a) * r.range(60, 300) * power,
        vy: Math.sin(a) * r.range(60, 300) * power,
        life: r.range(0.18, 0.55),
        maxLife: 0.55,
        size: r.next() > 0.55 ? 2 : 1,
        drag: 5.5,
        color,
      });
    }
    // 動脈から噴く筋。速く、抵抗が小さく、長く生きる
    for (let i = 0; i < T.fx.arterialStreaks; i++) {
      const a = angle + r.spread(0.45);
      this.add({
        kind: 'blood',
        x,
        y,
        vx: Math.cos(a) * r.range(340, 620) * power,
        vy: Math.sin(a) * r.range(340, 620) * power,
        life: r.range(0.4, 0.8),
        maxLife: 0.8,
        size: 2,
        drag: 1.6,
        color,
      });
    }
  }

  /**
   * 這った跡。丸い血だまりと違い、進行方向に細長く伸ばす。
   * これが繋がって道になり、逃げた先が一目で分かる。
   */
  private paintSmear(x: number, y: number, angle: number, color: string): void {
    const ctx = this.decalCtx;
    if (!ctx) return;
    const size = 20;
    const buf = new PixelBuf(size, size);
    const c = size / 2;
    const dark = shade(color, 0.6);
    buf.oriented(c, c, this.rng.range(2.5, 4.5), this.rng.range(0.9, 1.8), angle, color);
    // 引きずった端から散る細かい滴。1px なので四角には見えない
    for (let i = 0; i < 4; i++) {
      const a = angle + this.rng.spread(0.6);
      const d = this.rng.range(2, 8);
      buf.setHex(Math.round(c + Math.cos(a) * d), Math.round(c + Math.sin(a) * d), dark);
    }
    const ox = Math.round(x - c);
    const oy = Math.round(y - c);
    this.carveBlockers(buf, ox, oy);
    ctx.drawImage(buf.toCanvas(), ox, oy);
  }

  /**
   * 壁に付いた血。
   *
   * 飛んできた粒子が壁に当たった点に残す。当たった向きに潰れて広がり、
   * そこから重力で垂れる ── 上から見た画でも「垂れている」筋があると、
   * 床の血痕とは別のものとして読める。
   */
  private paintWallSplat(
    x: number,
    y: number,
    angle: number,
    color: string,
    power: number,
    surface: Rect,
  ): void {
    const ctx = this.wallCtx;
    if (!ctx) return;
    const r = this.rng;
    const rad = T.fx.wallSplat * power;
    const drip = rad * r.range(1.6, 3.0);
    const size = Math.ceil(rad * 2 + drip + 6);
    const buf = new PixelBuf(size, size);
    const cx = size / 2;
    const cy = size / 2 - drip * 0.35;
    const dark = shade(color, 0.66);
    const hot = shade(color, 1.18);

    // 当たって潰れた塊。飛んできた向きに直交する方向へ広がる
    const across = angle + Math.PI / 2;
    for (let i = 0; i < 4; i++) {
      const d = r.spread(rad * 0.8);
      buf.circle(cx + Math.cos(across) * d, cy + Math.sin(across) * d, r.range(rad * 0.3, rad * 0.65), color);
    }
    buf.circle(cx, cy, rad * 0.34, hot);

    // 垂れ。太さが下へ細っていく筋
    const drips = r.int(1, 3);
    for (let i = 0; i < drips; i++) {
      const ox = r.spread(rad * 1.1);
      const len = drip * r.range(0.45, 1);
      for (let d = 0; d < len; d++) {
        const wob = Math.sin(d * 0.35 + i * 2.1) * 0.9;
        const wide = d < len * 0.35;
        buf.setHex(Math.round(cx + ox + wob), Math.round(cy + d), d > len * 0.8 ? dark : color);
        if (wide) buf.setHex(Math.round(cx + ox + wob + 1), Math.round(cy + d), color);
      }
      // 垂れの先で溜まった玉
      buf.circle(cx + ox, cy + len, r.range(0.9, 1.8), color);
    }

    // 弾けた細かい飛沫。飛んできた向きの反対側へ跳ね返る
    for (let i = 0; i < 9; i++) {
      const a = angle + Math.PI + r.spread(1.5);
      const d = r.range(rad, rad * 3.2);
      buf.setHex(Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d), dark);
    }

    // 当たった面の中だけに残す。はみ出させると壁の向こう側の床まで
    // 汚れて、「壁を抜けて飛んだ」ように見える
    ctx.save();
    ctx.beginPath();
    ctx.rect(surface.x, surface.y, surface.w, surface.h);
    ctx.clip();
    ctx.drawImage(buf.toCanvas(), Math.round(x - cx), Math.round(y - cy));
    ctx.restore();
  }

  /**
   * 血だまり。
   *
   * 円を重ねた塊 + 放射状の飛沫 + 細い尾、の 3 要素で作る。
   * 輪郭は不定形に崩す。
   *
   * 量は実物に寄せる。人ひとりぶんより多く出すと、
   * 一人殺すごとに床が塗り潰されて、何人どこで死んだのかが読めなくなる。
   * 血だまりの意味は「そこで誰かが死んだ」という記録なので、
   * 重ねて赤一色になった時点でその意味が消える。
   *
   * 飛沫に四角は使わない。飛んだ滴は必ず飛んだ向きに伸びているので、
   * 回転した細い筋（oriented）で描く。四角を並べると、
   * どれだけ数を増やしても「赤いモザイク」にしか見えない。
   *
   * @param dirAngle 攻撃の向き。飛沫をこちら側へ偏らせる
   */
  private paintBlood(x: number, y: number, r: number, color: string, dirAngle: number): void {
    const ctx = this.decalCtx;
    if (!ctx) return;

    const rng = this.rng;
    // 遠くまで飛ぶ飛沫はここでは描かない。
    // 遠距離の飛沫は粒子が実際に飛んで、落ちた場所を汚す（dropStain）。
    // 絵として遠くまで塗ってしまうと、壁を跨いで隣の部屋の床まで
    // 赤くなる ── 壁の手前で死んだのに向こう側に血が付くのは嘘になる
    const reach = r * 2.4;
    const size = Math.ceil(reach * 2 + 10);
    const buf = new PixelBuf(size, size);
    const c = size / 2;
    const mid = color;
    const dark = shade(color, 0.62);

    // 中心の塊。円を重ねて縁を崩す
    buf.circle(c, c, r, mid);
    for (let i = 0; i < 6; i++) {
      const a = rng.range(0, 6.28);
      const d = rng.range(0, r * 0.9);
      buf.circle(c + Math.cos(a) * d, c + Math.sin(a) * d, rng.range(r * 0.35, r * 0.75), mid);
    }
    buf.circle(c, c, r * 0.45, shade(color, 1.15));

    // 攻撃方向へ伸びる飛沫の帯。滴は飛んだ向きに伸びる
    for (let i = 0; i < 14; i++) {
      const a = dirAngle + rng.spread(0.8);
      const d = rng.range(r * 0.9, reach);
      const near = d < reach * 0.65;
      buf.oriented(
        c + Math.cos(a) * d,
        c + Math.sin(a) * d,
        near ? rng.range(1.2, 2.6) : rng.range(0.8, 1.6),
        near ? rng.range(0.6, 1.1) : 0.5,
        a,
        near ? mid : dark,
      );
    }

    // 全方位の細かい飛び散り。1px なので形を持たない
    for (let i = 0; i < 14; i++) {
      const a = rng.range(0, 6.28);
      const d = rng.range(r, reach * 0.8);
      buf.setHex(Math.round(c + Math.cos(a) * d), Math.round(c + Math.sin(a) * d), dark);
    }

    // 尾を引く筋。塊から外へ流れ出た線
    for (let i = 0; i < 3; i++) {
      const a = dirAngle + rng.spread(1.1);
      const d0 = rng.range(r * 0.8, r * 1.6);
      const d1 = rng.range(reach * 0.55, reach);
      buf.line(
        c + Math.cos(a) * d0,
        c + Math.sin(a) * d0,
        c + Math.cos(a) * d1,
        c + Math.sin(a) * d1,
        mid,
      );
      // 筋の先で切れて玉になる
      buf.circle(c + Math.cos(a) * d1, c + Math.sin(a) * d1, rng.range(0.8, 1.7), mid);
    }

    const ox = Math.round(x - c);
    const oy = Math.round(y - c);
    this.carveBlockers(buf, ox, oy);
    ctx.drawImage(buf.toCanvas(), ox, oy);
  }

  /**
   * 落ちた滴が床に残す汚れ。
   *
   * 遠距離の飛沫はこれで作る。粒子は壁で止まるので、
   * 血が壁を跨いで向こう側の床に付くことが構造的に起きない。
   * 血だまりの絵で遠くまで塗る方法だと、そこが必ず嘘になる。
   */
  private dropStain(x: number, y: number, angle: number, size: number, color: string): void {
    const ctx = this.decalCtx;
    if (!ctx) return;
    ctx.fillStyle = color;
    const cx = Math.cos(angle);
    const cy = Math.sin(angle);
    const len = size >= 2 ? 3 : 2;
    for (let i = 0; i < len; i++) {
      ctx.fillRect(Math.round(x - cx * i), Math.round(y - cy * i), 1, 1);
    }
    // 落ちた向きに直交する 1px。丸みが出て、点の列に見えなくなる
    if (size >= 2) ctx.fillRect(Math.round(x - cy), Math.round(y + cx), 1, 1);
  }

  /**
   * 床の血痕から、壁に掛かった分を削る。
   *
   * 血だまりは人より大きいので、壁際で死ぬと壁を跨いで
   * 向こう側の部屋の床まで赤くなる。壁は上から見ても
   * 中身のある塊なので、その下に血は回らない。
   *
   * @param ox バッファ左上のワールド座標
   */
  private carveBlockers(buf: PixelBuf, ox: number, oy: number): void {
    const clear: [number, number, number] = [0, 0, 0];
    for (const r of this.blockers) {
      const x0 = Math.max(0, Math.floor(r.x - ox));
      const x1 = Math.min(buf.w - 1, Math.ceil(r.x + r.w - ox));
      const y0 = Math.max(0, Math.floor(r.y - oy));
      const y1 = Math.min(buf.h - 1, Math.ceil(r.y + r.h - oy));
      if (x1 < x0 || y1 < y0) continue;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) buf.set(x, y, clear, 0);
      }
    }
  }

  /** その点が血の止まるものの中か */
  private blocked(x: number, y: number): Rect | null {
    for (const r of this.blockers) {
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    return null;
  }

  update(dt: number): void {
    this.shake = 0;
    this.hitStop = 0;

    for (const p of this.parts) {
      p.life -= dt;
      if (p.life <= 0) {
        // 飛んだ跡が床に残らないと嘘になる。
        // 肉片は引きずった染み、血は落ちた滴として残す
        if (p.kind === 'gore') this.paintSmear(p.x, p.y, this.rng.range(0, 6.28), p.color);
        else if (p.kind === 'blood') {
          this.dropStain(p.x, p.y, Math.atan2(p.vy, p.vx), p.size, p.color);
        }
        continue;
      }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vy *= k;
      p.rot += p.vx * dt * 0.06;
      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;

      // 血と肉が壁に届いた。そこに残して粒子を殺す。
      // 「近ければ壁も汚れる」を距離で判定しないので、
      // 角に押し込んで殺した時だけ壁一面が汚れる
      if ((p.kind === 'blood' || p.kind === 'gore') && this.blockers.length > 0) {
        const hit = this.blocked(nx, ny);
        if (hit) {
          const sp = Math.hypot(p.vx, p.vy);
          // ぽとりと落ちた程度では壁に飛沫は付かない
          if (sp > 55) {
            this.paintWallSplat(
              nx,
              ny,
              Math.atan2(p.vy, p.vx),
              p.color,
              p.kind === 'gore' ? 1.5 : Math.min(1.5, 0.45 + sp / 420),
              hit,
            );
          }
          p.life = 0;
          continue;
        }
      }

      p.x = nx;
      p.y = ny;
    }
    let w = 0;
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      if (p.life > 0) this.parts[w++] = p;
    }
    this.parts.length = w;

    for (const l of this.transientLights) l.life -= dt;
    let lw = 0;
    for (let i = 0; i < this.transientLights.length; i++) {
      const l = this.transientLights[i];
      if (l.life > 0) this.transientLights[lw++] = l;
    }
    this.transientLights.length = lw;
  }

  drawDecals(ctx: CanvasRenderingContext2D): void {
    if (!this.decals) return;
    ctx.drawImage(this.decals, 0, 0);
  }

  /** 壁に付いた血。壁を描いた後に呼ぶ */
  drawWallDecals(ctx: CanvasRenderingContext2D): void {
    if (!this.wallDecals) return;
    ctx.drawImage(this.wallDecals, 0, 0);
  }

  /**
   * 進行方向へ伸びる滴。
   *
   * 速いほど細く長い筋になり、止まりかけると丸い玉になる。
   * これが「四角を使わない」の実体で、2x2 の塊を置く代わりに
   * 1px の列を進行方向へ並べる。速度がそのまま形になる。
   */
  private drawDrop(ctx: CanvasRenderingContext2D, p: Particle): void {
    const sp = Math.hypot(p.vx, p.vy);
    ctx.fillStyle = p.color;
    const x = Math.round(p.x);
    const y = Math.round(p.y);

    if (sp < 46) {
      // ほぼ止まっている。菱形に置くと、四角にならずに丸く見える
      ctx.fillRect(x, y, 1, 1);
      if (p.size >= 2) {
        ctx.fillRect(x - 1, y, 1, 1);
        ctx.fillRect(x + 1, y, 1, 1);
        ctx.fillRect(x, y - 1, 1, 1);
        ctx.fillRect(x, y + 1, 1, 1);
      }
      return;
    }

    const a = Math.atan2(p.vy, p.vx);
    const cx = Math.cos(a);
    const cy = Math.sin(a);
    const len = Math.min(10, 1 + sp * 0.026 * p.size);
    const head = Math.max(1, len * 0.35);
    for (let i = 0; i < len; i++) {
      const px = Math.round(p.x - cx * i);
      const py = Math.round(p.y - cy * i);
      ctx.fillRect(px, py, 1, 1);
      // 頭だけ 1px 太らせて、尾へ向かって細る
      if (p.size >= 2 && i < head) {
        ctx.fillRect(Math.round(px - cy), Math.round(py + cx), 1, 1);
      }
    }
  }

  /**
   * 肉片。回転する不定形の塊。
   * 角度で半径を揺らすので、円にも四角にもならない輪郭になる。
   */
  private drawChunk(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, color: string): void {
    const R = Math.ceil(r) + 1;
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const d = Math.hypot(dx, dy);
        if (d > R) continue;
        const a = Math.atan2(dy, dx);
        const lim = r * (0.78 + 0.24 * Math.sin(a * 3 + rot) + 0.1 * Math.sin(a * 5 - rot * 2));
        if (d > lim + 1) continue;
        // 縁は暗く落とす。1 色の塊だと血の粒と区別が付かない
        ctx.fillStyle = d > lim ? '#2a060c' : color;
        ctx.fillRect(x + dx, y + dy, 1, 1);
      }
    }
  }

  /** 粒子はすべて 1px 単位で置く。軸に揃った四角の塊は作らない */
  draw(ctx: CanvasRenderingContext2D): void {
    for (const p of this.parts) {
      const t = p.life / p.maxLife;
      const x = Math.round(p.x);
      const y = Math.round(p.y);

      if (p.kind === 'ring') {
        const rad = Math.round(p.size * (2.4 - t * 1.4));
        ctx.fillStyle = p.color;
        // 8 方向 + 中間で円を粗く描く（低解像度ではこれで十分読める）
        const steps = Math.max(8, rad * 4);
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          ctx.fillRect(x + Math.round(Math.cos(a) * rad), y + Math.round(Math.sin(a) * rad), 1, 1);
        }
        continue;
      }

      if (p.kind === 'flash') {
        ctx.fillStyle = p.color;
        const s = Math.max(1, Math.round(p.size));
        ctx.fillRect(x - s, y - s, s * 2, s * 2);
        ctx.fillRect(x - s - 1, y, 1, 1);
        ctx.fillRect(x + s, y, 1, 1);
        continue;
      }

      if (p.kind === 'gore') {
        this.drawChunk(ctx, x, y, Math.max(1.4, p.size), p.rot, p.color);
        continue;
      }

      if (p.kind === 'blood') {
        this.drawDrop(ctx, p);
        continue;
      }

      if (p.kind === 'spark') {
        ctx.fillStyle = p.color;
        ctx.fillRect(x, y, 1, 1);
        // 進行方向に 1px の尾
        ctx.fillRect(x - Math.sign(Math.round(p.vx * 0.02)), y - Math.sign(Math.round(p.vy * 0.02)), 1, 1);
        continue;
      }

      if (p.kind === 'smoke') {
        // 消えかけは疎らに（ディザ風）
        if (t < 0.5 && ((x + y) & 1) === 0) continue;
        ctx.fillStyle = p.color;
        const s = Math.max(1, Math.round(p.size * (1.6 - t)));
        ctx.fillRect(x - (s >> 1), y - (s >> 1), s, s);
        continue;
      }

      // ガラスと薬莢。破片も飛ぶ向きに細長い。四角では描かない
      ctx.fillStyle = p.color;
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 24) {
        const a = Math.atan2(p.vy, p.vx);
        const len = Math.max(1, Math.min(4, p.size + sp * 0.006));
        for (let i = 0; i < len; i++) {
          ctx.fillRect(Math.round(p.x - Math.cos(a) * i), Math.round(p.y - Math.sin(a) * i), 1, 1);
        }
      } else {
        ctx.fillRect(x, y, 1, 1);
        if (p.size >= 2) ctx.fillRect(x + 1, y, 1, 1);
      }
    }
  }
}
