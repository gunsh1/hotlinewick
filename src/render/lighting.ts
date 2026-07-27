/**
 * 疑似ライティング。
 *
 * 重要な設計判断：ライトは「環境（床・壁・家具）」にのみ乗せ、
 * キャラクター・武器・弾には乗せない。
 *
 * 企画書 7 章が求めるのは「一目で敵・武器・危険方向を認識できる視認性」であり、
 * 8 章のネオン・ノワールは雰囲気の要求。両立させるには、
 * 光を情報の遮蔽に使わず、環境の色付けだけに使うのが最も確実。
 * 俯瞰キーでステージ全体を見渡せる仕様とも矛盾しない。
 */

import type { Camera } from './camera';
import type { Light } from '../world/types';
import type { Theme } from '../levels/schema';

/**
 * ライトマップの解像度スケール。
 * 描画先が既に低解像度（およそ 640x360）なので、
 * さらに落とすと光の縁が画面のドットより粗くなってちらつく。
 * 等倍で作り、拡大時の補間も切ってドットの粒を揃える。
 */
const SCALE = 1;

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
    const nw = Math.max(1, Math.ceil(w * SCALE));
    const nh = Math.max(1, Math.ceil(h * SCALE));
    if (nw === this.w && nh === this.h) return;
    this.canvas.width = nw;
    this.canvas.height = nh;
    this.w = nw;
    this.h = nh;
  }

  /**
   * ライトマップを構築して、環境レイヤに multiply で合成する。
   * ctx は既にカメラ変換が解除された（スクリーン座標の）状態で渡すこと。
   */
  composite(
    target: CanvasRenderingContext2D,
    cam: Camera,
    lights: readonly Light[],
    transient: readonly { x: number; y: number; r: number; color: string; life: number; max: number }[],
    theme: Theme,
    time: number,
    viewW: number,
    viewH: number,
  ): void {
    this.resize(viewW, viewH);
    const ctx = this.ctx;

    // 環境光で塗りつぶす。真っ暗にはしない（視認性優先）
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = mixToGray(theme.ambientColor, theme.ambient);
    ctx.fillRect(0, 0, this.w, this.h);

    ctx.globalCompositeOperation = 'lighter';

    const drawLight = (wx: number, wy: number, radius: number, color: string, intensity: number) => {
      const s = cam.worldToScreen(wx, wy);
      const x = s.x * SCALE;
      const y = s.y * SCALE;
      const r = radius * cam.zoom * SCALE;
      if (x + r < 0 || y + r < 0 || x - r > this.w || y - r > this.h) return;

      const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, r));
      g.addColorStop(0, withAlpha(color, 0.95 * intensity));
      g.addColorStop(0.45, withAlpha(color, 0.42 * intensity));
      g.addColorStop(1, withAlpha(color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };

    for (const l of lights) {
      let inten = l.intensity;
      if (l.flicker > 0) {
        inten *= 0.72 + 0.28 * Math.sin(time * l.flicker * 6.28 + l.x * 0.03);
      }
      drawLight(l.x, l.y, l.radius, l.color, inten);
    }

    for (const t of transient) {
      drawLight(t.x, t.y, t.r, t.color, (t.life / t.max) * 0.9);
    }

    // 環境レイヤへ焼き込む
    target.save();
    target.setTransform(1, 0, 0, 1, 0, 0);
    target.globalCompositeOperation = 'multiply';
    target.globalAlpha = 1;
    target.imageSmoothingEnabled = false;
    target.drawImage(this.canvas, 0, 0, viewW, viewH);
    target.globalCompositeOperation = 'source-over';
    target.restore();
  }

  /** プレイヤー周辺のうっすらした手持ち光（位置を見失わないための保険） */
  static playerLight(x: number, y: number, theme: Theme): Light {
    return { x, y, radius: 260, color: theme.accent2, intensity: 0.32, flicker: 0 };
  }
}

/** '#rrggbb' に alpha を付けた rgba 文字列を返す */
function withAlpha(hex: string, a: number): string {
  const { r, g, b } = parseHex(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`;
}

/**
 * 環境光の基底色。
 *
 * multiply 合成なので、ここが暗いと光の当たっていない場所が
 * そのまま黒くなり、部屋の形すら読めなくなる。
 * 企画書 7 章は視認性を最優先と明記しているため、
 * 光が全く届かない場所でも 55% の明るさを残す。
 * 暗さではなく「色」で場所の印象を作る。
 */
function mixToGray(hex: string, ambient: number): string {
  const { r, g, b } = parseHex(hex);
  const floor = 0.55;
  const k = floor + ambient * (1 - floor);
  const tint = 0.3;
  return `rgb(${Math.round(r * tint + 255 * k * (1 - tint))},${Math.round(
    g * tint + 255 * k * (1 - tint),
  )},${Math.round(b * tint + 255 * k * (1 - tint))})`;
}

function parseHex(hex: string): { r: number; g: number; b: number } {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  if (h.length > 6) h = h.slice(0, 6);
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return { r: 255, g: 255, b: 255 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
