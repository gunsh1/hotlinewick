/**
 * 物語まわりの画面。会話ウィンドウ・幕間のカード・暗転。
 *
 * 会話の見せ方は Hotline Miami の会話画面に合わせてある。
 *
 *   - 画面下に全幅の黒帯。枠は描かず、帯そのものが枠
 *   - 顔グラは右端に、拡大して**画面の外へはみ出すくらい大きく**置く
 *   - 本文は大きく、行数を絞る
 *
 * 顔を小さな四角に収めると「アイコン」に見えてしまう。
 * 大きく置いて帯からはみ出させることで、会話の瞬間だけ画面の主役が
 * 人物に移る。ゲーム本編が真上からの見下ろしで顔が一切見えないので、
 * この落差そのものが演出になる。
 *
 * 文字は [jpfont.ts](jpfont.ts) の二値化グリフで描く。
 * HUD の 5x7 と混ぜるとベースラインが合わず行が踊るので、
 * ここでは英数字もすべて日本語側で描いている。
 */

import type { CardRunner, DialogueRunner } from '../story/dialogue';
import type { Theme } from '../levels/schema';
import { drawJpText, drawJpTextBold, jpLineHeight, jpTextWidth, wrapJpText } from './jpfont';
import { portrait, PORTRAIT } from './portrait';

const TEXT = '#f4f0e0';
const NAME = '#ffd24a';
const HINT = '#8a8498';

/**
 * 顔グラの拡大率。
 * 内部バッファは高さ 264 前後なので、64px の顔を 2 倍で 128px。
 * これで帯の上にちょうど収まり、顎が帯に触れる位置に置ける。
 */
function portraitScale(H: number): number {
  return H >= 380 ? 3 : 2;
}

/** 会話ウィンドウ。画面下部の黒帯 + 右の大きな顔 */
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

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;

  const size = H >= 230 ? 16 : 12;
  const lh = jpLineHeight(size) + 2;
  const bh = Math.round(lh * 2 + 20);
  const by = H - bh;

  // ---- 顔。帯より先に置く ----
  // 顎が帯の上端に触れる位置に置き、首と襟だけを帯に沈める。
  // 深く沈めると目と口が隠れて、何を言っているのか分からない顔になる
  const face = portrait(line.who);
  let textRight = W - 12;
  if (face) {
    const ps = portraitScale(H);
    const pw = PORTRAIT * ps;
    // 右端から少しはみ出させる。枠に収まっていないほうが画が締まる
    const px = W - pw + Math.round(pw * 0.1);
    const py = by - pw + Math.round(pw * 0.14);
    ctx.drawImage(face, 0, 0, PORTRAIT, PORTRAIT, px, py, pw, pw);
    textRight = px + 6;
  }

  // ---- 黒帯 ----
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, by, W, bh);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(0, by, W, 1);
  ctx.globalAlpha = 0.25;
  ctx.fillRect(0, by + 2, W, 1);
  ctx.globalAlpha = 1;

  // ---- 名前 ----
  const textX = 12;
  if (line.name) {
    drawJpText(ctx, line.name, textX, by + 5, NAME, 12);
  }

  // ---- 本文 ----
  const maxW = Math.max(80, textRight - textX);
  const visible = line.text.slice(0, d.shown);
  const rows = wrapJpText(visible, maxW, size);
  const y0 = by + (line.name ? 20 : 13);
  // 溢れた行は捨てず、後ろの行を優先して出す。
  // 文字送りの途中で先頭が消えると読めなくなるので、末尾 2 行を見せる
  const start = Math.max(0, rows.length - 2);
  for (let i = start; i < rows.length; i++) {
    drawJpText(ctx, rows[i], textX, y0 + (i - start) * lh, TEXT, size);
  }

  // ---- 送りの合図 ----
  if (d.lineComplete && Math.sin(time * 6) > 0) {
    const ax = W - 12;
    const ay = H - 9;
    ctx.fillStyle = theme.accent;
    ctx.fillRect(ax, ay, 7, 1);
    ctx.fillRect(ax + 1, ay + 1, 5, 1);
    ctx.fillRect(ax + 2, ay + 2, 3, 1);
    ctx.fillRect(ax + 3, ay + 3, 1, 1);
  }

  // 顔の上に重ならないよう左寄せで出す
  drawSkipHint(ctx, d.skipProgress, textX + 130, by - 15, theme);
  ctx.restore();
}

/** 幕間のテキストカード。黒地に文章が順に浮かぶ */
export function drawCard(ctx: CanvasRenderingContext2D, c: CardRunner, theme: Theme): void {
  if (!c.active) return;
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);

  // 上下に細い色帯。真っ黒のままだと画面が死んで見える
  ctx.fillStyle = theme.accent;
  ctx.globalAlpha = 0.5;
  ctx.fillRect(0, 10, W, 1);
  ctx.fillRect(0, H - 11, W, 1);
  ctx.globalAlpha = 1;

  // 行数の多いカードは詰める。画面から溢れると最後の一行が読めない
  const many = c.lines.length > 7;
  const size = H >= 230 && !many ? 14 : 12;
  const lh = jpLineHeight(size) + (many ? 2 : 5);
  const maxW = Math.min(W - 60, 420);

  // まず全行の高さを測ってから中央に寄せる
  const all: string[] = [];
  const owner: number[] = [];
  c.lines.forEach((s, i) => {
    for (const row of wrapJpText(s, maxW, size)) {
      all.push(row);
      owner.push(i);
    }
  });
  let y = Math.round(H / 2 - (all.length * lh) / 2);

  for (let i = 0; i < all.length; i++) {
    const t = Math.max(0, Math.min(1, (c.age - owner[i] * 0.45) / 0.4));
    if (t <= 0) break;
    ctx.globalAlpha = t;
    drawJpText(ctx, all[i], W / 2, y, TEXT, size, 'center');
    y += lh;
  }
  ctx.globalAlpha = 1;

  if (c.revealDone) {
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(c.age * 4);
    drawJpText(ctx, 'クリックで進む', W / 2, H - 28, HINT, 12, 'center');
    ctx.globalAlpha = 1;
  }

  drawSkipHint(ctx, c.skipProgress, W - 8, 14, theme);
  ctx.restore();
}

/**
 * 章の頭に一度だけ出す見出し。
 *
 * 幕間の説明カードは全部やめた。読ませて分からせるより、
 * その場に置いた会話と出来事で分かるほうが強いし、
 * 読んでいる間はゲームが止まっている。
 *
 * ただし「今どこの話か」だけは要る。ここは**止めない**。
 * 画面の隅に章の名前を出して、勝手に消える。
 */
export function drawChapterTitle(
  ctx: CanvasRenderingContext2D,
  mission: string,
  subtitle: string,
  age: number,
): void {
  const IN = 0.45;
  const HOLD = 1.7;
  const OUT = 0.7;
  if (age < 0 || age > IN + HOLD + OUT) return;

  const alpha =
    age < IN ? age / IN : age < IN + HOLD ? 1 : 1 - (age - IN - HOLD) / OUT;
  const H = ctx.canvas.height;
  const x = 16;
  const y = Math.round(H * 0.62);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  // 金の縦罫。文字より先に伸びて、文字より後に消える
  const growth = Math.min(1, age / (IN * 0.8));
  ctx.fillStyle = '#d2a044';
  ctx.fillRect(x - 6, y, 2, Math.round(34 * growth));

  drawJpTextBold(ctx, mission, x, y, '#d2a044', 11);
  drawJpTextBold(ctx, subtitle, x, y + 15, '#f4f0e0', 17, 'left', 1);

  ctx.globalAlpha = 1;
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
  ctx.globalAlpha = progress > 0 ? 1 : 0.4;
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
  ctx.fillStyle = 'rgba(30,4,8,0.9)';
  ctx.fillRect(0, 0, W, H);

  drawJpText(ctx, '掟を破った', W / 2, H / 2 - 40, '#ff3a4a', 22, 'center');
  const rows = wrapJpText(text, Math.min(W - 60, 380), 14);
  rows.forEach((r, i) => {
    drawJpText(ctx, r, W / 2, H / 2 - 4 + i * jpLineHeight(14), TEXT, 14, 'center');
  });
  drawJpText(ctx, 'クリックでやり直す', W / 2, H / 2 + 46, HINT, 12, 'center');
  ctx.restore();
}
