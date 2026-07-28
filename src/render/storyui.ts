/**
 * 物語まわりの画面。会話ウィンドウ・幕間のカード・暗転。
 *
 * 文字は [jpfont.ts](jpfont.ts) の二値化グリフで描く。
 * HUD の 5x7 と混ぜるとベースラインが合わず行が踊るので、
 * ここでは英数字もすべて日本語側で描いている。
 */

import type { CardRunner, DialogueRunner } from '../story/dialogue';
import type { Theme } from '../levels/schema';
import { drawJpText, jpLineHeight, jpTextWidth, wrapJpText } from './jpfont';
import { portrait, PORTRAIT } from './portrait';

const BOX_BG = 'rgba(8,7,14,0.94)';
const TEXT = '#f0ecf8';
const NAME = '#ffd88a';
const HINT = '#8a8498';

/** 会話ウィンドウ。画面下部に出す */
export function drawDialogue(
  ctx: CanvasRenderingContext2D,
  d: DialogueRunner,
  theme: Theme,
  time: number,
): void {
  if (!d.active) return;
  const line = d.current;
  if (!line) return;

  const W = ctx.canvas.width;
  const H = ctx.canvas.height;

  const bh = 78;
  const bx = 14;
  const by = H - bh - 12;
  const bw = W - bx * 2;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;

  // 枠。上下に細い線を入れるだけ。太い装飾はドット絵の邪魔になる
  ctx.fillStyle = BOX_BG;
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(bx, by, bw, 1);
  ctx.fillRect(bx, by + bh - 1, bw, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(bx, by + 1, 1, bh - 2);
  ctx.fillRect(bx + bw - 1, by + 1, 1, bh - 2);

  // ---- 顔 ----
  let textX = bx + 10;
  const face = portrait(line.who);
  if (face) {
    const px = bx + 8;
    const py = by + Math.round((bh - PORTRAIT) / 2);
    ctx.fillStyle = '#000000';
    ctx.fillRect(px - 1, py - 1, PORTRAIT + 2, PORTRAIT + 2);
    ctx.drawImage(face, px, py);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(px - 1, py - 1, PORTRAIT + 2, 1);
    ctx.fillRect(px - 1, py + PORTRAIT, PORTRAIT + 2, 1);
    textX = px + PORTRAIT + 10;
  }

  // ---- 名前 ----
  drawJpText(ctx, line.name, textX, by + 8, NAME, 12);

  // ---- 本文 ----
  const maxW = bx + bw - 12 - textX;
  const visible = line.text.slice(0, d.shown);
  const rows = wrapJpText(visible, maxW, 12);
  const lh = jpLineHeight(12);
  for (let i = 0; i < rows.length && i < 3; i++) {
    drawJpText(ctx, rows[i], textX, by + 26 + i * lh, TEXT, 12);
  }

  // ---- 送りの合図 ----
  if (d.lineComplete && Math.sin(time * 6) > 0) {
    const ax = bx + bw - 14;
    const ay = by + bh - 12;
    ctx.fillStyle = theme.accent;
    ctx.fillRect(ax, ay, 5, 1);
    ctx.fillRect(ax + 1, ay + 1, 3, 1);
    ctx.fillRect(ax + 2, ay + 2, 1, 1);
  }

  drawSkipHint(ctx, d.skipProgress, bx + bw, by - 4, theme);
  ctx.restore();
}

/** 幕間のテキストカード。黒地に文章が順に浮かぶ */
export function drawCard(
  ctx: CanvasRenderingContext2D,
  c: CardRunner,
  theme: Theme,
): void {
  if (!c.active) return;
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = 'rgba(4,4,8,0.96)';
  ctx.fillRect(0, 0, W, H);

  const lh = jpLineHeight(12) + 4;
  const total = c.lines.length * lh;
  const y0 = Math.round(H / 2 - total / 2);
  const maxW = Math.min(W - 80, 420);

  let y = y0;
  for (let i = 0; i < c.lines.length; i++) {
    // 1 行ずつ遅れて浮かび上がる
    const t = Math.max(0, Math.min(1, (c.age - i * 0.45) / 0.4));
    if (t <= 0) break;
    const rows = wrapJpText(c.lines[i], maxW, 12);
    for (const row of rows) {
      ctx.globalAlpha = t;
      drawJpText(ctx, row, W / 2, y, TEXT, 12, 'center');
      y += lh;
    }
  }
  ctx.globalAlpha = 1;

  if (c.revealDone) {
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(c.age * 4);
    drawJpText(ctx, 'クリックで進む', W / 2, H - 26, HINT, 12, 'center');
    ctx.globalAlpha = 1;
  }

  drawSkipHint(ctx, c.skipProgress, W - 10, 10, theme);
  ctx.restore();
}

/** Shift 長押しの進み具合 */
function drawSkipHint(
  ctx: CanvasRenderingContext2D,
  progress: number,
  rightX: number,
  y: number,
  theme: Theme,
): void {
  const label = 'SHIFT 長押しで飛ばす';
  const w = jpTextWidth(label, 10);
  ctx.globalAlpha = progress > 0 ? 1 : 0.45;
  drawJpText(ctx, label, rightX - w, y, HINT, 10);
  ctx.globalAlpha = 1;
  if (progress > 0) {
    ctx.fillStyle = theme.accent;
    ctx.fillRect(rightX - w, y + 12, Math.round(w * progress), 1);
  }
}

/** 暗転。0 で透明、1 で真っ黒 */
export function drawFade(ctx: CanvasRenderingContext2D, amount: number): void {
  if (amount <= 0) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = Math.min(1, amount);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** 掟を破って失敗した時の表示 */
export function drawRuleBroken(ctx: CanvasRenderingContext2D, text: string): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = 'rgba(30,4,8,0.88)';
  ctx.fillRect(0, 0, W, H);

  drawJpText(ctx, '掟を破った', W / 2, H / 2 - 34, '#ff3a4a', 20, 'center');
  const rows = wrapJpText(text, Math.min(W - 60, 380), 12);
  rows.forEach((r, i) => {
    drawJpText(ctx, r, W / 2, H / 2 - 2 + i * jpLineHeight(12), TEXT, 12, 'center');
  });
  drawJpText(ctx, 'R でやり直す', W / 2, H / 2 + 44, HINT, 12, 'center');
  ctx.restore();
}
