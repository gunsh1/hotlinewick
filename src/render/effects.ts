/**
 * エフェクト。
 * 企画書 12 章の要求は「攻撃結果を瞬間的に判断できること」なので、
 * 見栄えより見分けやすさを優先する。特に防弾スーツへの着弾は
 * 通常被弾（赤い血）と別の色・形（白青い火花＋リング）にする。
 */

import { T } from '../config/tuning';
import type { FxEvent } from '../core/events';
import { Rng } from '../core/rng';
import type { Theme } from '../levels/schema';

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
  angle: number;
  spin: number;
  drag: number;
  color: string;
}

export class Effects {
  private parts: Particle[] = [];
  private rng = new Rng(0xc0ffee);

  /** 血だまりなどの永続デカール */
  private decals: HTMLCanvasElement | null = null;
  private decalCtx: CanvasRenderingContext2D | null = null;
  private decalOx = 0;
  private decalOy = 0;

  /** マズルフラッシュ等の一時的な光源（lighting が読む） */
  transientLights: { x: number; y: number; r: number; color: string; life: number; max: number }[] = [];

  /** このフレームで発生したカメラシェイク量 */
  shake = 0;
  /** このフレームで要求されたヒットストップ */
  hitStop = 0;

  initDecals(w: number, h: number, ox = 0, oy = 0): void {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    this.decals = c;
    this.decalCtx = c.getContext('2d');
    this.decalOx = ox;
    this.decalOy = oy;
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
    // 上限。パーティクルが増えすぎてフレームが落ちる方が体験を壊す
    if (this.parts.length > 900) this.parts.shift();
    this.parts.push(p);
  }

  spawn(fx: FxEvent, theme: Theme): void {
    const r = this.rng;
    switch (fx.kind) {
      case 'muzzle': {
        this.transientLights.push({
          x: fx.x,
          y: fx.y,
          r: 130 * fx.power,
          color: '#ffd9a0',
          life: 0.06,
          max: 0.06,
        });
        this.add({
          kind: 'flash',
          x: fx.x,
          y: fx.y,
          vx: 0,
          vy: 0,
          life: 0.05,
          maxLife: 0.05,
          size: 13 * fx.power,
          angle: fx.angle,
          spin: 0,
          drag: 0,
          color: '#fff0c0',
        });
        for (let i = 0; i < 3; i++) {
          const a = fx.angle + r.spread(0.4);
          this.add({
            kind: 'smoke',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(60, 190),
            vy: Math.sin(a) * r.range(60, 190),
            life: r.range(0.15, 0.32),
            maxLife: 0.32,
            size: r.range(3, 6),
            angle: 0,
            spin: 0,
            drag: 5,
            color: '#8a7f74',
          });
        }
        this.shake += 1.6 * fx.power;
        break;
      }

      case 'casing': {
        const a = fx.angle + Math.PI / 2 + r.spread(0.5);
        this.add({
          kind: 'casing',
          x: fx.x,
          y: fx.y,
          vx: Math.cos(a) * r.range(90, 190),
          vy: Math.sin(a) * r.range(90, 190),
          life: T.fx.casingLife,
          maxLife: T.fx.casingLife,
          size: 2.4,
          angle: r.range(0, 6.28),
          spin: r.range(-16, 16),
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
            vx: Math.cos(a) * r.range(90, 320),
            vy: Math.sin(a) * r.range(90, 320),
            life: r.range(0.08, 0.2),
            maxLife: 0.2,
            size: r.range(1.2, 2.4),
            angle: 0,
            spin: 0,
            drag: 9,
            color: '#ffe6a8',
          });
        }
        this.shake += 0.8 * fx.power;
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
            vx: Math.cos(a) * r.range(80, 420) * fx.power,
            vy: Math.sin(a) * r.range(80, 420) * fx.power,
            life: r.range(0.2, 0.55),
            maxLife: 0.55,
            size: r.range(1.8, 4.2),
            angle: 0,
            spin: 0,
            drag: 5.5,
            color: theme.blood,
          });
        }
        this.paintDecal(fx.x, fx.y, 13 * fx.power, theme.blood, 0.55);
        this.shake += 2.2 * fx.power;
        this.hitStop = Math.max(this.hitStop, T.fx.hitStopKill);
        break;
      }

      case 'suitHit': {
        // 通常被弾と明確に区別する：白青い火花 + リング
        this.transientLights.push({
          x: fx.x,
          y: fx.y,
          r: 95,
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
          size: 8,
          angle: 0,
          spin: 0,
          drag: 0,
          color: '#9fd8ff',
        });
        for (let i = 0; i < 9; i++) {
          const a = fx.angle + Math.PI + r.spread(1.1);
          this.add({
            kind: 'spark',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(140, 400),
            vy: Math.sin(a) * r.range(140, 400),
            life: r.range(0.1, 0.26),
            maxLife: 0.26,
            size: r.range(1.2, 2.2),
            angle: 0,
            spin: 0,
            drag: 8,
            color: '#dff0ff',
          });
        }
        this.shake += 3.4 * fx.power;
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
          size: 16,
          angle: 0,
          spin: 0,
          drag: 0,
          color: '#ff7a3c',
        });
        this.shake += 6;
        break;
      }

      case 'glassBreak': {
        for (let i = 0; i < T.fx.glassParticles; i++) {
          const a = fx.angle + r.spread(1.4);
          this.add({
            kind: 'glass',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(120, 440),
            vy: Math.sin(a) * r.range(120, 440),
            life: r.range(0.3, 0.8),
            maxLife: 0.8,
            size: r.range(2, 5),
            angle: r.range(0, 6.28),
            spin: r.range(-12, 12),
            drag: 4,
            color: '#bfe8ff',
          });
        }
        this.shake += 3;
        break;
      }

      case 'doorKick': {
        for (let i = 0; i < 10; i++) {
          const a = fx.angle + r.spread(1.2);
          this.add({
            kind: 'smoke',
            x: fx.x,
            y: fx.y,
            vx: Math.cos(a) * r.range(80, 260),
            vy: Math.sin(a) * r.range(80, 260),
            life: r.range(0.2, 0.5),
            maxLife: 0.5,
            size: r.range(3, 8),
            angle: 0,
            spin: 0,
            drag: 4,
            color: '#9a8f84',
          });
        }
        this.shake += 8;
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
          size: 10,
          angle: 0,
          spin: 0,
          drag: 0,
          color: '#ffffff',
        });
        this.shake += 2 * fx.power;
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
            vx: Math.cos(a) * r.range(120, 520),
            vy: Math.sin(a) * r.range(120, 520),
            life: r.range(0.25, 0.7),
            maxLife: 0.7,
            size: r.range(2, 5),
            angle: 0,
            spin: 0,
            drag: 5,
            color: theme.blood,
          });
        }
        this.paintDecal(fx.x, fx.y, 26, theme.blood, 0.6);
        this.shake += 9;
        this.hitStop = Math.max(this.hitStop, T.fx.hitStopFinish);
        break;
      }
    }
  }

  private paintDecal(x: number, y: number, r: number, color: string, alpha: number): void {
    const ctx = this.decalCtx;
    if (!ctx) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    const cx = x - this.decalOx;
    const cy = y - this.decalOy;
    // 円をいくつか重ねて有機的な形にする
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    for (let i = 0; i < 4; i++) {
      const a = this.rng.range(0, 6.28);
      const d = this.rng.range(0, r * 0.9);
      ctx.moveTo(cx + Math.cos(a) * d + r * 0.6, cy + Math.sin(a) * d);
      ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, this.rng.range(r * 0.3, r * 0.7), 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.restore();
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
      p.angle += p.spin * dt;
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
    ctx.drawImage(this.decals, this.decalOx, this.decalOy);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const p of this.parts) {
      const t = p.life / p.maxLife;
      ctx.save();
      switch (p.kind) {
        case 'ring': {
          ctx.globalAlpha = t;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2.5 * t + 0.5;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (2.2 - t * 1.2), 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
        case 'flash': {
          ctx.globalAlpha = t;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(p.size * 1.9, -p.size * 0.5);
          ctx.lineTo(p.size * 2.4, 0);
          ctx.lineTo(p.size * 1.9, p.size * 0.5);
          ctx.closePath();
          ctx.fill();
          break;
        }
        case 'spark': {
          ctx.globalAlpha = t;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.012, p.y - p.vy * 0.012);
          ctx.stroke();
          break;
        }
        case 'glass': {
          ctx.globalAlpha = Math.min(1, t * 1.4);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          break;
        }
        case 'casing': {
          ctx.globalAlpha = Math.min(1, t * 4);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.fillStyle = p.color;
          ctx.fillRect(-1.6, -0.9, 3.2, 1.8);
          break;
        }
        case 'smoke': {
          ctx.globalAlpha = t * 0.35;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (2 - t), 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'blood':
        default: {
          ctx.globalAlpha = Math.min(1, t * 2);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
      }
      ctx.restore();
    }
  }
}
