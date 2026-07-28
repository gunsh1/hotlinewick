/**
 * タイトルとチャプター選択。
 *
 * 7 ミッションあるので、続きから始められないと通しで遊べない。
 * 到達済みの章だけを選べるようにして、進行は localStorage に置く。
 */

import { CAMPAIGN } from '../levels/campaign';
import { drawJpText, jpTextWidth } from '../render/jpfont';
import { drawText } from '../render/font';
import type { Input } from '../core/input';
import type { Theme } from '../levels/schema';

export type TitleResult = { kind: 'none' } | { kind: 'start'; mission: number };

export class TitleScreen {
  active = true;
  index = 0;
  private unlocked = 0;
  private age = 0;
  /** 開いた直後の入力を食わせない */
  private guard = 0;

  open(unlocked: number): void {
    this.active = true;
    this.unlocked = Math.max(0, Math.min(CAMPAIGN.length - 1, unlocked));
    this.index = this.unlocked;
    this.age = 0;
    this.guard = 3;
  }

  update(input: Input, dt: number): TitleResult {
    if (!this.active) return { kind: 'none' };
    this.age += dt;
    if (this.guard > 0) {
      this.guard--;
      return { kind: 'none' };
    }

    if (input.wasPressed('up')) this.index = Math.max(0, this.index - 1);
    if (input.wasPressed('down')) this.index = Math.min(this.unlocked, this.index + 1);

    if (input.wasPressed('attack') || input.wasPressed('action')) {
      this.active = false;
      return { kind: 'start', mission: this.index };
    }
    return { kind: 'none' };
  }

  draw(ctx: CanvasRenderingContext2D, theme: Theme): void {
    if (!this.active) return;
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = '#07060c';
    ctx.fillRect(0, 0, W, H);

    // 背景の帯。赤い横線が下から上へゆっくり流れる
    for (let i = 0; i < 8; i++) {
      const y = (H + 40 - ((this.age * 12 + i * 46) % (H + 80))) | 0;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,31,74,0.07)' : 'rgba(90,154,208,0.05)';
      ctx.fillRect(0, y, W, 14);
    }

    // タイトルは英字なのでビットマップフォントの方が締まる
    drawText(ctx, 'HOTLINE', W / 2, 40, '#ff1f4a', 5, 'center');
    drawText(ctx, 'WICK', W / 2, 82, '#f0ecf8', 5, 'center');

    const listY = 140;
    CAMPAIGN.forEach((m, i) => {
      const y = listY + i * 26;
      const locked = i > this.unlocked;
      const sel = i === this.index;
      if (sel && !locked) {
        ctx.fillStyle = 'rgba(255,31,74,0.16)';
        ctx.fillRect(W / 2 - 190, y - 4, 380, 24);
        ctx.fillStyle = theme.accent;
        ctx.fillRect(W / 2 - 190, y - 4, 2, 24);
      }
      const col = locked ? '#3a3844' : sel ? '#ffffff' : '#b8b2c8';
      drawJpText(ctx, m.name, W / 2 - 178, y, col, 12);
      const sub = locked ? '― 未到達 ―' : m.subtitle;
      drawJpText(ctx, sub, W / 2 + 182 - jpTextWidth(sub, 10), y + 3, locked ? '#3a3844' : '#8f8a9c', 10);
    });

    const hint = '↑↓ で章を選ぶ    クリックで開始';
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(this.age * 3);
    drawJpText(ctx, hint, W / 2, H - 34, '#c8c2d4', 12, 'center');
    ctx.globalAlpha = 1;

    ctx.restore();
  }
}
