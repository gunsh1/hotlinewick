/**
 * カメラ。固定距離のトップダウンで、演出のために大きく動かさない（企画書 11 章）。
 * 俯瞰キーでのみ引く。
 *
 * viewW / viewH は「内部の低解像度バッファ」のサイズ。
 * ドット絵なので、描画時の平行移動は必ず整数ピクセルに丸める。
 * 丸めないとカメラが動くたびに全ドットが滲んで、
 * せっかくの硬い輪郭が台無しになる。
 */

import { T } from '../config/tuning';
import { clamp, damp } from '../core/math';
import type { Rect } from '../world/types';

export class Camera {
  x = 0;
  y = 0;
  zoom = 1;

  private shakeAmount = 0;
  private shakeX = 0;
  private shakeY = 0;
  private shakeSeed = 0;

  /** 内部バッファのサイズ（低解像度） */
  viewW = 640;
  viewH = 360;

  setViewport(w: number, h: number): void {
    this.viewW = w;
    this.viewH = h;
  }

  snapTo(x: number, y: number): void {
    this.x = x;
    this.y = y;
  }

  addShake(amount: number): void {
    this.shakeAmount = Math.min(T.camera.shakeMax, this.shakeAmount + amount);
  }

  /**
   * @param offX カーソルの画面中心からのずれ（ワールド単位）
   *
   * 寄り幅はワールド座標のカーソル位置ではなく「画面上のずれ」から求める。
   * ワールド座標から求めると、カメラが寄る→カーソル下のワールド座標が動く→
   * さらに寄る、という自己参照になって挙動が読めなくなる。
   */
  follow(
    px: number,
    py: number,
    offX: number,
    offY: number,
    overview: boolean,
    bounds: Rect,
    dt: number,
  ): void {
    let dx = offX;
    let dy = offY;
    const d = Math.hypot(dx, dy);
    if (d > 1e-4) {
      const lead = Math.min(d * T.camera.aimLead, T.camera.aimLeadMax);
      dx = (dx / d) * lead;
      dy = (dy / d) * lead;
    } else {
      dx = 0;
      dy = 0;
    }

    // 見渡しは「少し遠くまで見える」だけ。ステージ全体は見せない。
    // 全体が見えると一瞬で敵の配置が分かってしまい、
    // 部屋を覗きながら進むという遊びがまるごと消える。
    // ステージが画面より小さい場合だけは、余白が出ないところで止める。
    const fitZoom = Math.min(this.viewW / bounds.w, this.viewH / bounds.h);
    const targetZoom = overview
      ? clamp(T.camera.overviewZoom, Math.min(fitZoom, T.camera.overviewZoom), T.camera.zoom)
      : T.camera.zoom;
    this.zoom = damp(this.zoom, targetZoom, T.camera.zoomSmoothing, dt);

    const tx = px + dx;
    const ty = py + dy;
    this.x = damp(this.x, tx, T.camera.smoothing, dt);
    this.y = damp(this.y, ty, T.camera.smoothing, dt);

    // ステージ外の余白を見せない
    const halfW = this.viewW / 2 / this.zoom;
    const halfH = this.viewH / 2 / this.zoom;
    if (bounds.w > halfW * 2) {
      this.x = clamp(this.x, bounds.x + halfW, bounds.x + bounds.w - halfW);
    } else {
      this.x = bounds.x + bounds.w / 2;
    }
    if (bounds.h > halfH * 2) {
      this.y = clamp(this.y, bounds.y + halfH, bounds.y + bounds.h - halfH);
    } else {
      this.y = bounds.y + bounds.h / 2;
    }

    this.shakeSeed += dt * 47;
    this.shakeAmount = Math.max(
      0,
      this.shakeAmount - T.camera.shakeDecay * dt * (1 + this.shakeAmount * 0.1),
    );
    this.shakeX = Math.sin(this.shakeSeed * 1.7) * this.shakeAmount;
    this.shakeY = Math.cos(this.shakeSeed * 2.3) * this.shakeAmount;
  }

  /** 実際に描画に使う視点位置（シェイク込み・整数丸め） */
  private renderX(): number {
    return Math.round((this.x + this.shakeX) * this.zoom) / this.zoom;
  }
  private renderY(): number {
    return Math.round((this.y + this.shakeY) * this.zoom) / this.zoom;
  }

  /** 内部バッファ座標 → ワールド座標 */
  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return {
      x: (sx - this.viewW / 2) / this.zoom + this.renderX(),
      y: (sy - this.viewH / 2) / this.zoom + this.renderY(),
    };
  }

  /** ワールド座標 → 内部バッファ座標 */
  worldToScreen(wx: number, wy: number): { x: number; y: number } {
    return {
      x: (wx - this.renderX()) * this.zoom + this.viewW / 2,
      y: (wy - this.renderY()) * this.zoom + this.viewH / 2,
    };
  }

  /** 描画変換を適用する。平行移動は整数ピクセルに丸める */
  apply(ctx: CanvasRenderingContext2D): void {
    ctx.translate(Math.round(this.viewW / 2), Math.round(this.viewH / 2));
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.renderX(), -this.renderY());
  }

  visibleRect(margin = 48): Rect {
    const halfW = this.viewW / 2 / this.zoom + margin;
    const halfH = this.viewH / 2 / this.zoom + margin;
    return { x: this.x - halfW, y: this.y - halfH, w: halfW * 2, h: halfH * 2 };
  }
}
