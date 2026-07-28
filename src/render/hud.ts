/**
 * HUD。企画書 15 章の通り最小限にする。
 * 大型 HP バーは使わず、危険状態は画面エフェクトと
 * キャラクター上のスーツ弧で表現する。
 *
 * 低解像度バッファへ 5x7 のビットマップフォントで描く。
 * ここだけ滑らかなフォントにすると質感が浮くため。
 *
 * ひとつだけ企画書にない要素を足している：左クリック / E が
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
import { drawText, drawTextOutlined, FONT_H, textWidth } from './font';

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
}

const DIM = '#b8b2c8';
const FAINT = '#8a8498';
const TEXT = '#f2eefa';
/** HUD の縁取り色。明るい床の上でも文字が沈まないようにする */
const OUTLINE = '#140a18';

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
    if (p.suitBroken || frac <= 0.001) {
      paintEdge(ctx, W, H, `rgba(255,40,60,${0.18 + 0.1 * Math.sin(time * 8)})`);
    } else if (frac < 0.35) {
      paintEdge(ctx, W, H, `rgba(255,120,60,${0.06 + 0.05 * Math.sin(time * 5)})`);
    }
  } else {
    paintEdge(ctx, W, H, 'rgba(255,20,40,0.3)');
  }

  // ---- 左上：エリア情報 ----
  // 床が明るいので、HUD の文字は必ず縁取る
  drawTextOutlined(ctx, `${info.missionName}`, 6, 6, FAINT, OUTLINE, 1);
  drawTextOutlined(ctx, info.areaName, 6, 16, theme.accent2, OUTLINE, 1);
  drawTextOutlined(
    ctx,
    `${info.areaIndex + 1}/${info.areaCount}  ${info.difficultyName}  ENEMIES ${world.aliveEnemies()}`,
    6,
    26,
    DIM,
    OUTLINE,
    1,
  );
  if (info.retries > 0 && !world.cleared) {
    drawTextOutlined(ctx, `RETRY ${info.retries}`, 6, 36, FAINT, OUTLINE, 1);
  }

  // ---- 左下：スーツ（小さく。大型 HP バーにはしない）----
  const suitY = H - 34;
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
      : '#2a2440';
    ctx.fillRect(6 + i * (segW + 1), suitY, segW, 3);
  }
  drawTextOutlined(
    ctx,
    p.suitBroken ? 'SUIT BROKEN' : 'SUIT',
    6 + segs * (segW + 1) + 4,
    suitY - 2,
    p.suitBroken ? '#ff6a4a' : DIM,
    OUTLINE,
    1,
  );

  // ---- 左下：武器と残弾 ----
  const def = getWeapon(p.weapon.id);
  drawTextOutlined(ctx, def.name, 6, H - 26, theme.accent, OUTLINE, 1);

  if (isGun(def)) {
    const dry = p.weapon.ammo === 0;
    const ammo = `${p.weapon.ammo}`;
    drawTextOutlined(ctx, ammo, 6, H - 16, dry ? '#ff4a4a' : TEXT, OUTLINE, 2);
    const ax = 6 + textWidth(ammo, 2) + 5;
    drawTextOutlined(ctx, `/${def.magSize}`, ax, H - 16 + FONT_H, DIM, OUTLINE, 1);
    drawTextOutlined(
      ctx,
      `MAG x${p.weapon.spareMags}`,
      ax + 26,
      H - 16 + FONT_H,
      p.weapon.spareMags > 0 ? DIM : '#e07070',
      OUTLINE,
      1,
    );

    if (p.reloadTimer > 0) {
      const t = 1 - p.reloadTimer / def.reloadTime;
      ctx.fillStyle = '#2a2440';
      ctx.fillRect(6, H - 5, 70, 2);
      ctx.fillStyle = theme.accent2;
      ctx.fillRect(6, H - 5, Math.round(70 * t), 2);
    } else if (dry && p.weapon.spareMags === 0) {
      drawTextOutlined(ctx, 'THROW IT [RMB]', 6, H - 6, '#ff6a5a', OUTLINE, 1);
    }
  } else {
    drawTextOutlined(ctx, def.category === 'fists' ? 'UNARMED' : 'MELEE', 6, H - 16, TEXT, OUTLINE, 1);
  }

  // ---- 右上：スコアとコンボ ----
  drawTextOutlined(ctx, `${world.score}PTS`, W - 7, 7, theme.accent, '#140a18', 3, 'right');
  if (world.combo > 1 && world.comboTimer > 0) {
    const t = world.comboTimer / 3;
    const y0 = 7 + FONT_H * 3 + 5;
    drawTextOutlined(ctx, `${world.combo}X COMBO`, W - 7, y0, '#ffffff', '#140a18', 2, 'right');
    const bw = 64;
    const by = y0 + FONT_H * 2 + 3;
    ctx.fillStyle = '#140a18';
    ctx.fillRect(W - 8 - bw, by - 1, bw + 2, 4);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(W - 7 - bw, by, Math.round(bw * Math.min(1, t)), 2);
  }

  // ---- 下中央：状況判定の表示 ----
  if (p.alive && !world.cleared) {
    const parts: string[] = [`LMB ${attackLabel(resolveAttack(world))}`];
    const ul = interactLabel(resolveInteract(world));
    if (ul !== '-') parts.push(`RMB ${ul}`);
    const al = actionLabel(resolveAction(world));
    if (al !== '-') parts.push(`SPACE ${al}`);
    const text = parts.join('   ');
    const tw = textWidth(text, 1);
    ctx.fillStyle = 'rgba(10,8,20,0.72)';
    ctx.fillRect(Math.round(W / 2 - tw / 2) - 4, H - 15, tw + 8, FONT_H + 4);
    drawText(ctx, text, W / 2, H - 13, TEXT, 1, 'center');
  }

  // ---- 中央：状態表示 ----
  if (!p.alive) {
    drawText(ctx, 'DEAD', W / 2, H / 2 - 16, '#ff2e4d', 4, 'center');
    drawText(ctx, 'PRESS R OR CLICK TO RETRY', W / 2, H / 2 + 18, TEXT, 1, 'center');
  } else if (world.cleared) {
    drawText(ctx, 'AREA CLEAR', W / 2, H / 2 - 16, '#4affa0', 3, 'center');
    drawText(
      ctx,
      `MAX COMBO ${world.maxCombo}   KILLS ${world.kills}`,
      W / 2,
      H / 2 + 12,
      TEXT,
      1,
      'center',
    );
    drawText(ctx, 'CLICK TO CONTINUE', W / 2, H / 2 + 24, DIM, 1, 'center');
  } else if (info.needsClick) {
    // ポインタロックが外れている
    const bw = 150;
    const bh = 26;
    ctx.fillStyle = 'rgba(8,6,16,0.85)';
    ctx.fillRect(Math.round(W / 2 - bw / 2), Math.round(H / 2 - bh / 2), bw, bh);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(Math.round(W / 2 - bw / 2), Math.round(H / 2 - bh / 2), bw, 1);
    ctx.fillRect(Math.round(W / 2 - bw / 2), Math.round(H / 2 + bh / 2) - 1, bw, 1);
    drawText(ctx, 'CLICK TO AIM', W / 2, H / 2 - 8, theme.accent, 1, 'center');
    drawText(ctx, 'ESC RELEASES THE MOUSE', W / 2, H / 2 + 2, DIM, 1, 'center');
  }

  if (info.showHelp) drawHelp(ctx, W, H, theme);

  ctx.restore();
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
  ['MOVE', 'WASD'],
  ['AIM', 'MOUSE'],
  ['PUNCH / SWING / SHOOT', 'LEFT MOUSE BUTTON'],
  ['DISARM / PICK UP / THROW', 'RIGHT MOUSE BUTTON'],
  ['DROP', 'HOLD RIGHT MOUSE BUTTON'],
  ['FINISH ENEMY', 'SPACE'],
  ['HUMAN SHIELD', 'SPACE'],
  ['DOOR KICK', 'WALK INTO THE DOOR'],
  ['LOOK', 'SHIFT'],
  ['PAUSE', 'ESC'],
  ['RESTART', 'R'],
  ['', ''],
  ['SUIT GUARD', 'HOLD Q'],
  ['RELOAD', 'E'],
  ['', ''],
  ['DEBUG / EDITOR', 'F1 / F2'],
  ['DIFFICULTY / AUDIO', 'F3 / F4'],
  ['PREV / NEXT AREA', '[  ]'],
];

function drawHelp(ctx: CanvasRenderingContext2D, W: number, H: number, theme: Theme): void {
  const bw = 276;
  const bh = HELP_LINES.length * 9 + 24;
  const x = Math.round(W / 2 - bw / 2);
  const y = Math.round(H / 2 - bh / 2);

  ctx.fillStyle = 'rgba(8,6,16,0.94)';
  ctx.fillRect(x, y, bw, bh);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(x, y, bw, 1);
  ctx.fillRect(x, y + bh - 1, bw, 1);
  ctx.fillRect(x, y, 1, bh);
  ctx.fillRect(x + bw - 1, y, 1, bh);

  drawText(ctx, 'PAUSED - CLICK TO RESUME', x + 7, y + 6, theme.accent, 1);
  HELP_LINES.forEach(([k, v], i) => {
    if (!k) return;
    drawText(ctx, k, x + 7, y + 19 + i * 9, TEXT, 1);
    drawText(ctx, v, x + bw - 7, y + 19 + i * 9, '#9fe8d8', 1, 'right');
  });
}
