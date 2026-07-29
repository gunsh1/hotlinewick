/**
 * エフェクト。
 *
 * 企画書 12 章の要求は「攻撃結果を瞬間的に判断できること」なので、
 * 見栄えより見分けやすさを優先する。特に防弾スーツへの着弾は
 * 通常被弾（赤い血）と別の色・形（白青い火花＋リング）にする。
 *
 * ドット絵に合わせ、粒子はすべて整数座標の四角ドットで描く。
 * 半透明のグラデーションは使わない（低解像度では濁って見えるだけ）。
 */

import { T } from '../config/tuning';
import type { FxEvent } from '../core/events';
import { Rng } from '../core/rng';
import type { Theme } from '../levels/schema';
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
}

export class Effects {
  private parts: Particle[] = [];
  private rng = new Rng(0xc0ffee);

  /** 血だまりなどの永続デカール。ワールド解像度で 1 枚持つ */
  private decals: HTMLCanvasElement | null = null;
  private decalCtx: CanvasRenderingContext2D | null = null;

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
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    this.decals = c;
    const ctx = c.getContext('2d');
    if (ctx) ctx.imageSmoothingEnabled = false;
    this.decalCtx = ctx;
  }

  clear(): void {
    this.parts.length = 0;
    this.transientLights.length = 0;
    this.shake = 0;
    this.hitStop = 0;
    if (this.decalCtx && this.decals) {
      this.decalCtx.clearRect(0, 0, this.decals.width, this.decals.height);
    }
  }

  private add(p: Particle): void {
    if (this.parts.length > 700) this.parts.shift();
    this.parts.push(p);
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
        const n = Math.round(T.fx.bloodParticles * fx.power);
        for (let i = 0; i < n; i++) {
          const a = fx.angle + r.spread(0.85);
          this.add({
            kind: 'blood',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(50, 260) * fx.power,
            vy: Math.sin(a) * r.range(50, 260) * fx.power,
            life: r.range(0.18, 0.5),
            maxLife: 0.5,
            size: r.next() > 0.6 ? 2 : 1,
            drag: 5.5,
            color: theme.blood,
          });
        }
        this.paintBlood(fx.x, fx.y, 11 * fx.power, theme.blood, fx.angle);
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
        const n = Math.round(T.fx.bloodParticles * 2.4);
        for (let i = 0; i < n; i++) {
          const a = r.range(0, 6.28);
          this.add({
            kind: 'blood',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(80, 380),
            vy: Math.sin(a) * r.range(80, 380),
            life: r.range(0.2, 0.7),
            maxLife: 0.7,
            size: r.next() > 0.5 ? 3 : 2,
            drag: 5,
            color: theme.blood,
          });
        }
        this.paintBlood(fx.x, fx.y, 26, theme.blood, this.rng.range(0, 6.28));
        this.shake += 8;
        this.hitStop = Math.max(this.hitStop, T.fx.hitStopFinish);
        break;
      }

      /**
       * とどめの途中の一打。まだ死んでいないので死体は出ないが、
       * 殴るたびに床が汚れていく。3 発ぶんの跡が残ることで
       * 「時間を掛けて殺した」ことが後から見て分かる。
       */
      case 'pummel': {
        for (let i = 0; i < 9; i++) {
          const a = fx.angle + r.spread(1.2);
          this.add({
            kind: 'blood',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(40, 190),
            vy: Math.sin(a) * r.range(40, 190),
            life: r.range(0.14, 0.4),
            maxLife: 0.4,
            size: r.next() > 0.55 ? 2 : 1,
            drag: 6,
            color: theme.blood,
          });
        }
        this.paintBlood(fx.x, fx.y, 7, theme.blood, fx.angle);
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
        const n = Math.round(10 * fx.power);
        for (let i = 0; i < n; i++) {
          const a = r.range(0, 6.28);
          this.add({
            kind: 'gore',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(60, 240) * fx.power,
            vy: Math.sin(a) * r.range(60, 240) * fx.power,
            life: r.range(0.5, 1.4),
            maxLife: 1.4,
            size: r.int(2, 4),
            drag: 8,
            color: r.next() > 0.6 ? shade(theme.blood, 0.55) : theme.blood,
          });
        }
        // 骨の欠片。白を少し混ぜると一気に生々しくなる
        for (let i = 0; i < 4; i++) {
          const a = r.range(0, 6.28);
          this.add({
            kind: 'gore',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(80, 260),
            vy: Math.sin(a) * r.range(80, 260),
            life: r.range(0.6, 1.5),
            maxLife: 1.5,
            size: 2,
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
   * 這った跡。丸い血だまりと違い、進行方向に細長く伸ばす。
   * これが繋がって道になり、逃げた先が一目で分かる。
   */
  private paintSmear(x: number, y: number, angle: number, color: string): void {
    const ctx = this.decalCtx;
    if (!ctx) return;
    const size = 18;
    const buf = new PixelBuf(size, size);
    const c = size / 2;
    const dark = shade(color, 0.6);
    buf.oriented(c, c, this.rng.range(3, 5.5), this.rng.range(1.2, 2.2), angle, color);
    for (let i = 0; i < 5; i++) {
      const a = angle + this.rng.spread(0.5);
      const d = this.rng.range(2, 7);
      buf.rect(c + Math.cos(a) * d, c + Math.sin(a) * d, 1, 1, dark);
    }
    ctx.drawImage(buf.toCanvas(), Math.round(x - c), Math.round(y - c));
  }

  /**
   * 血だまり。
   *
   * 参考にしている見た目では血がキャラクターより大きく、
   * 明るい原色の赤で、輪郭が不定形に崩れている。
   * 円を重ねた塊 + 放射状の飛沫 + 細い尾、の 3 要素で作る。
   *
   * @param dirAngle 攻撃の向き。飛沫をこちら側へ偏らせる
   */
  private paintBlood(x: number, y: number, r: number, color: string, dirAngle: number): void {
    const ctx = this.decalCtx;
    if (!ctx) return;

    const reach = r * 3.4;
    const size = Math.ceil(reach * 2 + 8);
    const buf = new PixelBuf(size, size);
    const c = size / 2;
    const mid = color;
    const dark = shade(color, 0.62);

    // 中心の塊。円を重ねて縁を崩す
    buf.circle(c, c, r, mid);
    for (let i = 0; i < 9; i++) {
      const a = this.rng.range(0, 6.28);
      const d = this.rng.range(0, r * 1.1);
      buf.circle(c + Math.cos(a) * d, c + Math.sin(a) * d, this.rng.range(r * 0.4, r * 0.85), mid);
    }
    buf.circle(c, c, r * 0.5, shade(color, 1.15));

    // 攻撃方向へ伸びる飛沫の帯
    for (let i = 0; i < 26; i++) {
      const a = dirAngle + this.rng.spread(0.75);
      const d = this.rng.range(r * 0.9, reach);
      const px = c + Math.cos(a) * d;
      const py = c + Math.sin(a) * d;
      const s = d < reach * 0.6 ? this.rng.int(2, 4) : this.rng.int(1, 2);
      buf.rect(px, py, s, s, d < reach * 0.7 ? mid : dark);
    }

    // 全方位の細かい飛び散り
    for (let i = 0; i < 22; i++) {
      const a = this.rng.range(0, 6.28);
      const d = this.rng.range(r, reach * 0.75);
      buf.rect(c + Math.cos(a) * d, c + Math.sin(a) * d, 1, 1, dark);
    }

    // 尾を引く筋を数本
    for (let i = 0; i < 4; i++) {
      const a = dirAngle + this.rng.spread(0.9);
      const d0 = this.rng.range(r * 0.8, r * 1.6);
      const d1 = this.rng.range(reach * 0.6, reach);
      buf.line(
        c + Math.cos(a) * d0,
        c + Math.sin(a) * d0,
        c + Math.cos(a) * d1,
        c + Math.sin(a) * d1,
        mid,
      );
    }

    ctx.drawImage(buf.toCanvas(), Math.round(x - c), Math.round(y - c));
  }

  update(dt: number): void {
    this.shake = 0;
    this.hitStop = 0;

    for (const p of this.parts) {
      p.life -= dt;
      if (p.life <= 0) {
        // 肉片は落ちた場所に染みを残す。飛んだ跡が床に残らないと嘘になる
        if (p.kind === 'gore') this.paintSmear(p.x, p.y, this.rng.range(0, 6.28), p.color);
        continue;
      }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vy *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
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

  /** すべて整数座標の四角ドットで描く */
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
        // 縁を暗く落として塊に見せる。1 色の四角だと血の粒子と区別が付かない
        const s = Math.max(2, Math.round(p.size));
        ctx.fillStyle = '#2a060c';
        ctx.fillRect(x - 1, y - 1, s + 2, s + 2);
        ctx.fillStyle = p.color;
        ctx.fillRect(x, y, s, s);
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

      ctx.fillStyle = p.color;
      const s = Math.max(1, Math.round(p.size));
      ctx.fillRect(x, y, s, s);
    }
  }
}
