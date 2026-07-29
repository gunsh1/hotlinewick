/**
 * HUD。
 *
 * 見せ方は Hotline Miami に合わせ、**黒帯の上に大きなピクセル数字**だけを置く。
 * 残弾とスコアは戦っている最中に一瞬だけ視線を落として読むものなので、
 * 小さく整った表示より、視界の端で形として判別できることの方が効く。
 * 逆に、常に読む必要のないもの（章名・難易度）は小さく暗く沈める。
 *
 * 大型 HP バーは使わない。危険状態は画面エフェクトと
 * キャラクター上のスーツ弧で表現する（企画書 15 章）。
 *
 * 企画書にない要素をひとつだけ足している：左右クリック / SPACE が
 * 「今なにをするか」の表示。6 ボタン + 状況自動判定という操作設計では、
 * これがないと誤爆の原因が分からないため必須と判断した。
 */

import { getWeapon, isGun } from '../config/weapons';
import type { World } from '../world/world';
import type { Theme } from '../levels/schema';
import {
  actionLabel,
  attackLabel,
  interactLabel,
  resolveAction,
  resolveAttack,
  resolveInteract,
} from '../systems/interact';
import { drawText, drawTextOutlined, textWidth } from './font';
import { drawJpText, drawJpTextOutlined, jpTextWidth } from './jpfont';

export interface HudInfo {
  areaName: string;
  areaIndex: number;
  areaCount: number;
  missionName: string;
  difficultyName: string;
  showHelp: boolean;
  /** ポインタロックが外れている（クリックを促す） */
  needsClick: boolean;
  retries: number;
  /** 所持金貨 */
  coins: number;
  /** 掟が効いている間の文言。空なら出さない */
  ruleText: string;
}

const DIM = '#b8b2c8';
const FAINT = '#7a7488';
const TEXT = '#f2eefa';
/** HUD の縁取り色。明るい床の上でも文字が沈まないようにする */
const OUTLINE = '#0a0410';
/** 下の帯の高さ */
const BAR_H = 22;

export function drawHud(
  ctx: CanvasRenderingContext2D,
  world: World,
  theme: Theme,
  info: HudInfo,
  time: number,
): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const p = world.player;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;

  // ---- 危険状態の画面エフェクト ----
  if (p.alive) {
    const frac = p.suitIntegrity / p.suitMax;
    if (p.wounded) {
      // 負傷は脈打つ。スーツの損傷とは別の周期にして混同させない
      paintEdge(ctx, W, H, `rgba(180,20,30,${0.16 + 0.1 * Math.sin(time * 3.4)})`);
    }
    if (p.suitBroken || frac <= 0.001) {
      paintEdge(ctx, W, H, `rgba(255,40,60,${0.18 + 0.1 * Math.sin(time * 8)})`);
    } else if (frac < 0.35) {
      paintEdge(ctx, W, H, `rgba(255,120,60,${0.06 + 0.05 * Math.sin(time * 5)})`);
    }
  } else {
    paintEdge(ctx, W, H, 'rgba(255,20,40,0.34)');
  }

  // ---- 右上：スコア。黒帯の上に大きく ----
  const pts = `${world.score}PTS`;
  const ptsW = textWidth(pts, 3);
  ctx.fillStyle = '#000000';
  ctx.fillRect(W - ptsW - 12, 0, ptsW + 12, 27);
  drawText(ctx, pts, W - 6, 6, theme.accent, 3, 'right');

  if (world.combo > 1 && world.comboTimer > 0) {
    const c = `${world.combo}X`;
    const cw = textWidth(c, 2);
    ctx.fillStyle = '#000000';
    ctx.fillRect(W - cw - 12, 27, cw + 12, 18);
    drawText(ctx, c, W - 6, 31, '#ffffff', 2, 'right');
    const bw = cw + 6;
    ctx.fillStyle = theme.accent;
    ctx.fillRect(W - 6 - bw, 43, Math.round(bw * Math.min(1, world.comboTimer / 3)), 1);
  }

  // ---- 左上：章とエリア。読む必要が薄いので暗く小さく ----
  drawJpTextOutlined(ctx, info.missionName, 6, 4, FAINT, OUTLINE, 10);
  drawJpTextOutlined(ctx, info.areaName, 6, 16, theme.accent2, OUTLINE, 12);
  drawTextOutlined(
    ctx,
    `${info.areaIndex + 1}/${info.areaCount}  ${info.difficultyName}  ENEMIES ${world.aliveEnemies()}`,
    6,
    32,
    FAINT,
    OUTLINE,
    1,
  );
  if (info.retries > 0 && !world.cleared) {
    drawTextOutlined(ctx, `RETRY ${info.retries}`, 6, 42, FAINT, OUTLINE, 1);
  }

  // ---- 上中央：コンチネンタルの掟 ----
  // 撃てないことは常時見えていないと、事故で失敗して理不尽になる
  if (info.ruleText) {
    const tw = jpTextWidth(info.ruleText, 12);
    ctx.fillStyle = '#000000';
    ctx.fillRect(Math.round(W / 2 - tw / 2) - 10, 0, tw + 20, 20);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(Math.round(W / 2 - tw / 2) - 10, 20, tw + 20, 1);
    drawJpText(ctx, info.ruleText, W / 2, 5, theme.accent, 12, 'center');
  }

  // ---- 下の黒帯 ----
  const barY = H - BAR_H;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, barY, W, BAR_H);

  // 左：残弾を大きく
  const def = getWeapon(p.weapon.id);
  if (isGun(def)) {
    const dry = p.weapon.ammo === 0;
    const rnds = `${p.weapon.ammo}/${def.magSize}RNDS`;
    drawText(ctx, rnds, 6, barY + 5, dry ? '#ff3a4a' : TEXT, 2);
    const mx = 6 + textWidth(rnds, 2) + 6;
    drawText(
      ctx,
      `MAG${p.weapon.spareMags}`,
      mx,
      barY + 10,
      p.weapon.spareMags > 0 ? DIM : '#e07070',
      1,
    );
    if (p.reloadTimer > 0) {
      const t = 1 - p.reloadTimer / def.reloadTime;
      ctx.fillStyle = '#2a2440';
      ctx.fillRect(6, barY + 1, 80, 2);
      ctx.fillStyle = theme.accent2;
      ctx.fillRect(6, barY + 1, Math.round(80 * t), 2);
    } else if (dry && p.weapon.spareMags === 0) {
      drawText(ctx, 'THROW IT', mx, barY + 3, '#ff6a5a', 1);
    }
  } else {
    drawText(ctx, def.category === 'fists' ? 'FISTS' : def.name, 6, barY + 5, TEXT, 2);
  }

  // 右：金貨
  if (info.coins > 0) {
    const ct = `${info.coins}`;
    drawText(ctx, ct, W - 6, barY + 7, '#ffd24a', 2, 'right');
    const cx = W - 8 - textWidth(ct, 2) - 10;
    ctx.fillStyle = '#a87a1e';
    ctx.fillRect(cx, barY + 8, 8, 8);
    ctx.fillStyle = '#ffd24a';
    ctx.fillRect(cx + 1, barY + 9, 6, 6);
  }

  // ---- 帯の上：スーツと武器の枠 ----
  drawSuit(ctx, world, theme, barY - 9);
  drawSlots(ctx, world, theme, barY - 21);

  // ---- 中央下：状況判定の表示 ----
  if (p.alive && !world.cleared) {
    const parts: string[] = [`左 ${attackLabel(resolveAttack(world))}`];
    const ul = interactLabel(resolveInteract(world));
    if (ul !== '-') parts.push(`右 ${ul}`);
    const al = actionLabel(resolveAction(world));
    if (al !== '-') parts.push(`SPACE ${al}`);
    const text = parts.join('   ');
    const tw = jpTextWidth(text, 11);
    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fillRect(Math.round(W / 2 - tw / 2) - 6, barY - 36, tw + 12, 15);
    drawJpText(ctx, text, W / 2, barY - 34, TEXT, 11, 'center');
  }

  // ---- 中央：状態表示 ----
  if (!p.alive) {
    drawText(ctx, 'DEAD', W / 2, H / 2 - 18, '#ff2e4d', 5, 'center');
    drawJpText(ctx, 'R かクリックでやり直す', W / 2, H / 2 + 22, TEXT, 12, 'center');
  } else if (world.cleared) {
    drawText(ctx, 'AREA CLEAR', W / 2, H / 2 - 18, '#4affa0', 3, 'center');
    drawText(
      ctx,
      `MAX COMBO ${world.maxCombo}   KILLS ${world.kills}`,
      W / 2,
      H / 2 + 10,
      TEXT,
      1,
      'center',
    );
    drawJpText(ctx, 'クリックで進む', W / 2, H / 2 + 24, DIM, 12, 'center');
  } else if (info.needsClick) {
    // ポインタロックが外れている
    const bw = 160;
    const bh = 28;
    ctx.fillStyle = '#000000';
    ctx.fillRect(Math.round(W / 2 - bw / 2), Math.round(H / 2 - bh / 2), bw, bh);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(Math.round(W / 2 - bw / 2), Math.round(H / 2 - bh / 2), bw, 1);
    ctx.fillRect(Math.round(W / 2 - bw / 2), Math.round(H / 2 + bh / 2) - 1, bw, 1);
    drawText(ctx, 'CLICK TO AIM', W / 2, H / 2 - 9, theme.accent, 1, 'center');
    drawText(ctx, 'ESC RELEASES THE MOUSE', W / 2, H / 2 + 1, DIM, 1, 'center');
  }

  if (info.showHelp) drawHelp(ctx, W, H, theme);

  ctx.restore();
}

/** スーツ耐久。小さな目盛りで、大型 HP バーにはしない */
function drawSuit(ctx: CanvasRenderingContext2D, world: World, theme: Theme, y: number): void {
  const p = world.player;
  void theme;
  if (p.noSuit) {
    drawTextOutlined(ctx, 'NO SUIT', 6, y, '#ff6a4a', OUTLINE, 1);
    return;
  }
  const segs = 10;
  const segW = 5;
  const filled = Math.ceil((p.suitIntegrity / p.suitMax) * segs);
  for (let i = 0; i < segs; i++) {
    const on = i < filled && !p.suitBroken;
    ctx.fillStyle = on
      ? filled > segs * 0.5
        ? '#9fe8ff'
        : filled > segs * 0.22
          ? '#ffd36a'
          : '#ff6a4a'
      : '#241e36';
    ctx.fillRect(6 + i * (segW + 1), y + 2, segW, 4);
  }
  if (p.suitBroken) {
    drawTextOutlined(ctx, 'BROKEN', 6 + segs * (segW + 1) + 5, y, '#ff6a4a', OUTLINE, 1);
  }
}

/**
 * 武器の二枠。
 * 今持っている方を明るく、腰の方を暗く出す。
 * どちらが手にあるかが分からないと、1 / 2 を押す判断ができない。
 */
function drawSlots(ctx: CanvasRenderingContext2D, world: World, theme: Theme, y: number): void {
  const p = world.player;
  const names: [string, boolean][] = [];
  const held = getWeapon(p.weapon.id);
  const stow = getWeapon(p.stowed.id);
  if (p.slot === 0) {
    names.push([held.name, true], [stow.name, false]);
  } else {
    names.push([stow.name, false], [held.name, true]);
  }

  let x = 6;
  names.forEach(([name, active], i) => {
    const label = `${i + 1}`;
    drawTextOutlined(ctx, label, x, y, active ? theme.accent : '#4a4458', OUTLINE, 1);
    x += textWidth(label, 1) + 3;
    drawTextOutlined(ctx, name, x, y, active ? TEXT : '#6a6478', OUTLINE, 1);
    x += textWidth(name, 1) + 8;
  });
}

function paintEdge(ctx: CanvasRenderingContext2D, W: number, H: number, color: string): void {
  const g = ctx.createRadialGradient(
    W / 2,
    H / 2,
    Math.min(W, H) * 0.3,
    W / 2,
    H / 2,
    Math.max(W, H) * 0.6,
  );
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

const HELP_LINES: [string, string][] = [
  ['移動', 'WASD'],
  ['照準', 'マウス'],
  ['殴る / 振る / 撃つ / 話す', '左クリック'],
  ['問い詰める / 奪う / 拾う / 投げる', '右クリック'],
  ['落とす', '右クリック長押し'],
  ['とどめ / 人間盾', 'SPACE'],
  ['武器の持ち替え', '1 / 2'],
  ['ドアキック', 'ドアに歩いてぶつかる'],
  ['遠くを見る / 会話を飛ばす', 'SHIFT'],
  ['ポーズ', 'ESC'],
  ['やり直す', 'R'],
  ['', ''],
  ['スーツガード', 'Q 長押し'],
  ['リロード / ロビーのサービス', 'E'],
  ['', ''],
  ['デバッグ / エディタ', 'F1 / F2'],
  ['難易度 / 音', 'F3 / F4'],
  ['前後のエリア / タイトル', '[  ]  /  F5'],
];

function drawHelp(ctx: CanvasRenderingContext2D, W: number, H: number, theme: Theme): void {
  const bw = Math.min(W - 20, 320);
  // 行数が固定なので、行間の方を画面に合わせて縮める。
  // 決め打ちにすると、内部解像度を変えた途端に上下がはみ出す
  const lh = Math.max(9, Math.min(13, Math.floor((H - 42) / HELP_LINES.length)));
  const bh = Math.min(H - 12, HELP_LINES.length * lh + 26);
  const x = Math.round(W / 2 - bw / 2);
  const y = Math.round(H / 2 - bh / 2);

  ctx.fillStyle = 'rgba(0,0,0,0.95)';
  ctx.fillRect(x, y, bw, bh);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(x, y, bw, 1);
  ctx.fillRect(x, y + bh - 1, bw, 1);
  ctx.fillRect(x, y, 1, bh);
  ctx.fillRect(x + bw - 1, y, 1, bh);

  drawJpText(ctx, 'ポーズ ― クリックで再開', x + 8, y + 5, theme.accent, 11);
  HELP_LINES.forEach(([k, v], i) => {
    if (!k) return;
    const ly = y + 22 + i * lh;
    drawJpText(ctx, k, x + 8, ly, TEXT, 10);
    drawJpText(ctx, v, x + bw - 8 - jpTextWidth(v, 10), ly, '#9fe8d8', 10);
  });
}
