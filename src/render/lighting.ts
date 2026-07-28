/**
 * ネオンの加算光。
 *
 * 重要な方針転換：ライトで画面を暗くしない。
 *
 * 以前は環境光を乗算して暗い部屋を作っていたが、参考にしている
 * トップダウンの見た目は「完全にフラットで高彩度」であり、
 * 暗さで雰囲気を作らない。場所の違いは部屋ごとの床の色で伝え、
 * ライトは色を足すだけの装飾に徹する。
 *
 * これにより企画書 7 章の「一目で敵・武器・危険方向を認識できる視認性」は
 * 常に最大になり、8 章のネオン・ノワールは加算の色味で表現される。
 */

import type { Camera } from './camera';
import type { Light } from '../world/types';
import type { Theme } from '../levels/schema';

export class Lighting {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    const c = this.canvas.getContext('2d');
    if (!c) throw new Error('2D context unavailable');
    this.ctx = c;
  }

  private resize(w: number, h: number): void {
    if (w === this.w && h === this.h) return;
    this.canvas.width = Math.max(1, w);
    this.canvas.height = Math.max(1, h);
    this.w = this.canvas.width;
    this.h = this.canvas.height;
  }

  /**
   * ライトを加算合成する。暗くする処理は一切しない。
   * theme.neon が 0 なら完全に素通り。
   */
  overlay(
    target: CanvasRenderingContext2D,
    cam: Camera,
    lights: readonly Light[],
    transient: readonly { x: number; y: number; r: number; color: string; life: number; max: number }[],
    theme: Theme,
    time: number,
    viewW: number,
    viewH: number,
  ): void {
    if (theme.neon <= 0 && transient.length === 0) return;

    this.resize(viewW, viewH);
    const ctx = this.ctx;

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.globalCompositeOperation = 'lighter';

    const drawLight = (wx: number, wy: number, radius: number, color: string, intensity: number) => {
      const s = cam.worldToScreen(wx, wy);
      const r = radius * cam.zoom;
      if (s.x + r < 0 || s.y + r < 0 || s.x - r > this.w || s.y - r > this.h) return;

      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, Math.max(1, r));
      g.addColorStop(0, withAlpha(color, 0.85 * intensity));
      g.addColorStop(0.5, withAlpha(color, 0.3 * intensity));
      g.addColorStop(1, withAlpha(color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();
    };

    for (const l of lights) {
      let inten = l.intensity * theme.neon;
      if (l.flicker > 0) inten *= 0.72 + 0.28 * Math.sin(time * l.flicker * 6.28 + l.x * 0.03);
      drawLight(l.x, l.y, l.radius, l.color, inten);
    }
    for (const t of transient) {
      drawLight(t.x, t.y, t.r, t.color, (t.life / t.max) * 0.9);
    }

    target.save();
    target.setTransform(1, 0, 0, 1, 0, 0);
    target.globalCompositeOperation = 'lighter';
    target.globalAlpha = 1;
    target.imageSmoothingEnabled = false;
    target.drawImage(this.canvas, 0, 0, viewW, viewH);
    target.globalCompositeOperation = 'source-over';
    target.restore();
  }

  /** プレイヤー周辺のごく弱い光。位置を見失わないための保険 */
  static playerLight(x: number, y: number, theme: Theme): Light {
    return { x, y, radius: 120, color: theme.accent2, intensity: 0.18, flicker: 0 };
  }
}

function withAlpha(hex: string, a: number): string {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return `rgba(255,255,255,${a})`;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
}
