/**
 * カメラ。固定距離のトップダウンで、演出のために大きく動かさない（企画書 11 章）。
 * 俯瞰キーでのみズームアウトする。
 */

import { T } from '../config/tuning';
import { clamp, damp } from '../core/math';
import type { Rect } from '../world/types';

export class Camera {
  x = 0;
  y = 0;
  zoom = 1;

  private targetZoom = 1;
  private shakeAmount = 0;
  private shakeX = 0;
  private shakeY = 0;
  private shakeSeed = 0;

  viewW = 1280;
  viewH = 720;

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
   * 追従。マウス方向へ少しだけ寄る（先が見える）が、
   * 周囲が見えなくなるほどは動かさない。
   */
  follow(px: number, py: number, aimX: number, aimY: number, overview: boolean, bounds: Rect, dt: number): void {
    let dx = aimX - px;
    let dy = aimY - py;
    const d = Math.hypot(dx, dy);
    if (d > 1e-4) {
      const lead = Math.min(d * T.camera.aimLead, T.camera.aimLeadMax);
      dx = (dx / d) * lead;
      dy = (dy / d) * lead;
    } else {
      dx = 0;
      dy = 0;
    }

    // 俯瞰はステージ全体がちょうど入るところまで引く。
    // それ以上引いてもステージ外の黒い余白が増えるだけで情報は増えない。
    // 逆に小さいステージで通常より寄ってしまわないよう上限も掛ける。
    const fitZoom = Math.min(this.viewW / bounds.w, this.viewH / bounds.h);
    this.targetZoom = overview
      ? clamp(fitZoom, T.camera.overviewZoom, T.camera.zoom)
      : T.camera.zoom;
    this.zoom = damp(this.zoom, this.targetZoom, T.camera.zoomSmoothing, dt);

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

    // シェイク
    this.shakeSeed += dt * 47;
    this.shakeAmount = Math.max(0, this.shakeAmount - T.camera.shakeDecay * dt * (1 + this.shakeAmount * 0.1));
    this.shakeX = Math.sin(this.shakeSeed * 1.7) * this.shakeAmount;
    this.shakeY = Math.cos(this.shakeSeed * 2.3) * this.shakeAmount;
  }

  /** キャンバス座標 → ワールド座標 */
  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return {
      x: (sx - this.viewW / 2) / this.zoom + this.x,
      y: (sy - this.viewH / 2) / this.zoom + this.y,
    };
  }

  /** ワールド座標 → キャンバス座標 */
  worldToScreen(wx: number, wy: number): { x: number; y: number } {
    return {
      x: (wx - this.x) * this.zoom + this.viewW / 2,
      y: (wy - this.y) * this.zoom + this.viewH / 2,
    };
  }

  /** 描画変換を適用する */
  apply(ctx: CanvasRenderingContext2D): void {
    ctx.translate(this.viewW / 2, this.viewH / 2);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-(this.x + this.shakeX), -(this.y + this.shakeY));
  }

  /** 画面に映っている範囲（カリング用） */
  visibleRect(margin = 80): Rect {
    const halfW = this.viewW / 2 / this.zoom + margin;
    const halfH = this.viewH / 2 / this.zoom + margin;
    return { x: this.x - halfW, y: this.y - halfH, w: halfW * 2, h: halfH * 2 };
  }
}
