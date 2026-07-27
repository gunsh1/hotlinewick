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

type PKind = 'blood' | 'spark' | 'glass' | 'casing' | 'smoke' | 'ring' | 'flash';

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
        this.transientLights.push({
          x: fx.x,
          y: fx.y,
          r: 90 * fx.power,
          color: '#ffd9a0',
          life: 0.06,
          max: 0.06,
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
        this.paintBlood(fx.x, fx.y, 9 * fx.power, theme.blood);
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

      case 'finish': {
        const n = Math.round(T.fx.bloodParticles * 2);
        for (let i = 0; i < n; i++) {
          const a = r.range(0, 6.28);
          this.add({
            kind: 'blood',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(80, 330),
            vy: Math.sin(a) * r.range(80, 330),
            life: r.range(0.2, 0.6),
            maxLife: 0.6,
            size: r.next() > 0.5 ? 2 : 1,
            drag: 5,
            color: theme.blood,
          });
        }
        this.paintBlood(fx.x, fx.y, 17, theme.blood);
        this.shake += 7;
        this.hitStop = Math.max(this.hitStop, T.fx.hitStopFinish);
        break;
      }
    }
  }

  /** 血だまり。円をいくつか重ねたドット模様で描く */
  private paintBlood(x: number, y: number, r: number, color: string): void {
    const ctx = this.decalCtx;
    if (!ctx) return;
    const size = Math.ceil(r * 2.6);
    const buf = new PixelBuf(size, size);
    const c = size / 2;
    const dark = shade(color, 0.55);
    buf.circle(c, c, r, dark);
    for (let i = 0; i < 5; i++) {
      const a = this.rng.range(0, 6.28);
      const d = this.rng.range(0, r * 0.9);
      buf.circle(c + Math.cos(a) * d, c + Math.sin(a) * d, this.rng.range(r * 0.35, r * 0.7), dark);
    }
    // 中心を少し明るく
    buf.circle(c, c, r * 0.55, shade(color, 0.75));
    // 飛び散り
    for (let i = 0; i < 10; i++) {
      const a = this.rng.range(0, 6.28);
      const d = this.rng.range(r, r * 1.25);
      buf.rect(c + Math.cos(a) * d, c + Math.sin(a) * d, 1, 1, dark);
    }
    ctx.drawImage(buf.toCanvas(), Math.round(x - c), Math.round(y - c));
  }

  update(dt: number): void {
    this.shake = 0;
    this.hitStop = 0;

    for (const p of this.parts) {
      p.life -= dt;
      if (p.life <= 0) continue;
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
