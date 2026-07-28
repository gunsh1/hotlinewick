/**
 * 照明。2 つのパスを持つ。
 *
 *   shade()   … 色付きの影を乗算する。暗部は黒ではなく深い青や暗い赤へ転ぶ
 *   overlay() … 光源の芯を加算する。ネオンの滲み
 *
 * 映画側の画は「寒色の暗部と暖色の光の強いコントラスト」で出来ている。
 * ただし暗部を黒に落とすと、上に乗る敵と武器が見えなくなり
 * 企画書 7 章の視認性要件を割る。そこで
 *
 *   - 影は必ず下限（floor）より暗くしない
 *   - 影を掛けるのは環境レイヤだけ。キャラクターには掛けない
 *
 * という 2 つの歯止めを入れてある。雰囲気は暗さではなく
 * 「色の転び方」で作る。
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
   * 色付きの影を乗算する。環境レイヤにだけ掛けること。
   *
   * 光が全く当たらない場所でも、下限（SHADOW_FLOOR）より暗くはしない。
   * ここを 0 にすると部屋の形も敵も見えなくなる。
   */
  shade(
    target: CanvasRenderingContext2D,
    cam: Camera,
    lights: readonly Light[],
    transient: readonly { x: number; y: number; r: number; color: string; life: number; max: number }[],
    theme: Theme,
    time: number,
    viewW: number,
    viewH: number,
  ): void {
    if (theme.shadowStrength <= 0) return;

    this.resize(viewW, viewH);
    const ctx = this.ctx;

    // 暗部の色は「白から theme.shadow へ寄せた乗算色」として作る。
    //
    // 暗い色を明るさ基準で拡大する方式にすると、彩度の高い成分が
    // 振り切れて画面が単色に染まる（深い青を持ち上げると青だけ 255 になり、
    // 赤の光がまったく乗らなくなる）。白から寄せる方式なら
    // 色相は保たれたまま暗くなる。
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.globalAlpha = Math.min(1, theme.shadowStrength);
    ctx.fillStyle = theme.shadow;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter';

    const draw = (wx: number, wy: number, radius: number, color: string, intensity: number) => {
      const s = cam.worldToScreen(wx, wy);
      const r = radius * cam.zoom;
      if (s.x + r < 0 || s.y + r < 0 || s.x - r > this.w || s.y - r > this.h) return;
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, Math.max(1, r));
      g.addColorStop(0, withAlpha(color, 0.95 * intensity));
      g.addColorStop(0.45, withAlpha(color, 0.45 * intensity));
      g.addColorStop(1, withAlpha(color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();
    };

    for (const l of lights) {
      let inten = l.intensity;
      if (l.flicker > 0) inten *= 0.72 + 0.28 * Math.sin(time * l.flicker * 6.28 + l.x * 0.03);
      draw(l.x, l.y, l.radius, l.color, inten);
    }
    for (const t of transient) draw(t.x, t.y, t.r, t.color, (t.life / t.max) * 0.9);

    target.save();
    target.setTransform(1, 0, 0, 1, 0, 0);
    target.globalCompositeOperation = 'multiply';
    target.globalAlpha = 1;
    target.imageSmoothingEnabled = false;
    target.drawImage(this.canvas, 0, 0, viewW, viewH);
    target.globalCompositeOperation = 'source-over';
    target.restore();
  }

  /**
   * 光源の芯を加算する。暗くする処理は一切しない。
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

function rgbOf(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [255, 255, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function withAlpha(hex: string, a: number): string {
  const [r, g, b] = rgbOf(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`;
}

