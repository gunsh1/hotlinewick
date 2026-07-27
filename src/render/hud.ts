/**
 * HUD。企画書 15 章の通り最小限にする。
 * 大型 HP バーは使わず、危険状態は画面エフェクトと
 * キャラクター上のスーツ弧で表現する。
 *
 * ひとつだけ企画書にない要素を足している：左クリック / E が
 * 「今なにをするか」の表示。6 ボタン + 状況自動判定という操作設計では、
 * これがないと誤爆の原因が分からないため必須と判断した。
 */

import { getWeapon, isGun } from '../config/weapons';
import type { World } from '../world/world';
import type { Theme } from '../levels/schema';
import { attackLabel, interactLabel, resolveAttack, resolveInteract, resolveSpace } from '../systems/interact';
import type { Camera } from './camera';

export interface HudInfo {
  areaName: string;
  areaIndex: number;
  areaCount: number;
  missionName: string;
  difficultyName: string;
  showHelp: boolean;
}

export function drawHud(
  ctx: CanvasRenderingContext2D,
  world: World,
  theme: Theme,
  cam: Camera,
  info: HudInfo,
  time: number,
): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const p = world.player;
  const s = Math.max(1, Math.min(W / 1280, H / 720));

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // ---- 危険状態の画面エフェクト ----
  if (p.alive) {
    const frac = p.suitIntegrity / p.suitMax;
    if (p.suitBroken || frac <= 0.001) {
      const pulse = 0.16 + 0.1 * Math.sin(time * 8);
      paintEdge(ctx, W, H, `rgba(255,40,60,${pulse})`);
    } else if (frac < 0.35) {
      paintEdge(ctx, W, H, `rgba(255,120,60,${0.05 + 0.05 * Math.sin(time * 5)})`);
    }
  } else {
    paintEdge(ctx, W, H, 'rgba(255,20,40,0.28)');
  }

  // ---- 照準 ----
  if (p.alive) drawCrosshair(ctx, world, cam, theme);

  // ---- 左下：武器と残弾 ----
  const def = getWeapon(p.weapon.id);
  const bx = 22 * s;
  const by = H - 30 * s;

  ctx.font = `bold ${20 * s}px Consolas, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = theme.accent;
  ctx.fillText(def.name, bx, by - 26 * s);

  ctx.font = `bold ${28 * s}px Consolas, monospace`;
  if (isGun(def)) {
    const dry = p.weapon.ammo === 0;
    ctx.fillStyle = dry ? '#ff4a4a' : '#e8e4f0';
    ctx.fillText(`${p.weapon.ammo}`, bx, by);
    ctx.font = `${16 * s}px Consolas, monospace`;
    ctx.fillStyle = '#8a8598';
    ctx.fillText(`/ ${def.magSize}   MAG x${p.weapon.spareMags}`, bx + ctx.measureText(`${p.weapon.ammo}`).width + 34 * s, by);

    if (p.reloadTimer > 0) {
      const t = 1 - p.reloadTimer / def.reloadTime;
      ctx.fillStyle = '#3a3450';
      ctx.fillRect(bx, by + 8 * s, 120 * s, 4 * s);
      ctx.fillStyle = theme.accent2;
      ctx.fillRect(bx, by + 8 * s, 120 * s * t, 4 * s);
    } else if (dry && p.weapon.spareMags === 0) {
      ctx.fillStyle = '#ff4a4a';
      ctx.font = `${14 * s}px Consolas, monospace`;
      ctx.fillText('THROW IT [F]', bx, by + 18 * s);
    }
  } else {
    ctx.fillStyle = '#e8e4f0';
    ctx.fillText(def.category === 'fists' ? '—' : 'MELEE', bx, by);
  }

  // ---- 左下：スーツ（小さく。大型 HP バーにはしない）----
  const suitX = bx;
  const suitY = by - 52 * s;
  const segs = 10;
  const segW = 9 * s;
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
    ctx.fillRect(suitX + i * (segW + 2 * s), suitY, segW, 5 * s);
  }
  ctx.font = `${11 * s}px Consolas, monospace`;
  ctx.fillStyle = p.suitBroken ? '#ff6a4a' : '#6a6480';
  ctx.fillText(p.suitBroken ? 'SUIT BROKEN' : 'SUIT', suitX + segs * (segW + 2 * s) + 8 * s, suitY + 5 * s);

  // ---- 右上：コンボ ----
  if (world.combo > 1 && world.comboTimer > 0) {
    ctx.textAlign = 'right';
    const t = world.comboTimer / 3;
    const scale = 1 + Math.min(0.5, world.combo * 0.04);
    ctx.font = `bold ${34 * s * scale}px Consolas, monospace`;
    ctx.fillStyle = theme.accent;
    ctx.globalAlpha = 0.45 + 0.55 * Math.min(1, t * 2);
    ctx.fillText(`${world.combo}x`, W - 22 * s, 52 * s);
    ctx.globalAlpha = 1;
    ctx.font = `${13 * s}px Consolas, monospace`;
    ctx.fillStyle = '#8a8598';
    ctx.fillText('COMBO', W - 22 * s, 70 * s);

    // 残り時間
    ctx.fillStyle = '#3a3450';
    ctx.fillRect(W - 122 * s, 78 * s, 100 * s, 3 * s);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(W - 122 * s, 78 * s, 100 * s * Math.min(1, t), 3 * s);
  }

  // ---- 左上：エリア情報 ----
  ctx.textAlign = 'left';
  ctx.font = `${13 * s}px Consolas, monospace`;
  ctx.fillStyle = '#6a6480';
  ctx.fillText(`${info.missionName}  ${info.areaIndex + 1}/${info.areaCount}`, 22 * s, 30 * s);
  ctx.font = `bold ${17 * s}px Consolas, monospace`;
  ctx.fillStyle = theme.accent2;
  ctx.fillText(info.areaName, 22 * s, 50 * s);
  ctx.font = `${11 * s}px Consolas, monospace`;
  ctx.fillStyle = '#4a4560';
  ctx.fillText(`${info.difficultyName}   ENEMIES ${world.aliveEnemies()}`, 22 * s, 66 * s);

  // ---- 下中央：状況判定の表示 ----
  if (p.alive) {
    const atk = resolveAttack(world);
    const use = resolveInteract(world);
    const sp = resolveSpace(world);
    const parts: string[] = [];
    parts.push(`LMB ${attackLabel(atk)}`);
    const ul = interactLabel(use);
    if (ul !== '-') parts.push(`E ${ul}`);
    if (sp.kind === 'doorKick') parts.push('SPACE KICK');

    ctx.textAlign = 'center';
    ctx.font = `${14 * s}px Consolas, monospace`;
    const text = parts.join('    ');
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(10,8,20,0.6)';
    ctx.fillRect(W / 2 - tw / 2 - 12 * s, H - 30 * s, tw + 24 * s, 22 * s);
    ctx.fillStyle = '#cfc8e0';
    ctx.fillText(text, W / 2, H - 15 * s);
  }

  // ---- 死亡表示 ----
  if (!p.alive) {
    ctx.textAlign = 'center';
    ctx.font = `bold ${52 * s}px Consolas, monospace`;
    ctx.fillStyle = '#ff2e4d';
    ctx.fillText('DEAD', W / 2, H / 2 - 10 * s);
    ctx.font = `${16 * s}px Consolas, monospace`;
    ctx.fillStyle = '#e8e4f0';
    ctx.fillText('PRESS  R  OR  CLICK  TO  RETRY', W / 2, H / 2 + 22 * s);
  }

  // ---- クリア表示 ----
  if (world.cleared) {
    ctx.textAlign = 'center';
    ctx.font = `bold ${44 * s}px Consolas, monospace`;
    ctx.fillStyle = '#4affa0';
    ctx.fillText('AREA CLEAR', W / 2, H / 2 - 10 * s);
    ctx.font = `${16 * s}px Consolas, monospace`;
    ctx.fillStyle = '#e8e4f0';
    ctx.fillText(`MAX COMBO ${world.maxCombo}    KILLS ${world.kills}`, W / 2, H / 2 + 20 * s);
  }

  // ---- 操作ヘルプ ----
  if (info.showHelp) {
    drawHelp(ctx, W, H, s);
  }

  ctx.restore();
}

function drawCrosshair(ctx: CanvasRenderingContext2D, world: World, cam: Camera, theme: Theme): void {
  const p = world.player;
  const def = getWeapon(p.weapon.id);
  // 照準は「マウス位置」ではなく「銃口が向いている先」を示す
  const reach = isGun(def) ? 520 : Math.max(34, def.meleeRange);
  const ex = p.x + Math.cos(p.angle) * reach;
  const ey = p.y + Math.sin(p.angle) * reach;
  const a = cam.worldToScreen(p.x, p.y);
  const b = cam.worldToScreen(ex, ey);

  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = isGun(def) ? theme.accent : '#ffffff';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(b.x, b.y, 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function paintEdge(ctx: CanvasRenderingContext2D, W: number, H: number, color: string): void {
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.62);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

const HELP_LINES = [
  'WASD          MOVE',
  'MOUSE         AIM',
  'LMB           ATTACK  (auto: fire / deflect / swing / finish)',
  'RMB (hold)    SUIT GUARD',
  'E             PICK UP / DISARM / GRAB',
  'F             THROW  (or throw the grabbed enemy)',
  'SPACE         DASH / DOOR KICK',
  'R             RELOAD  (or retry when dead)',
  'TAB (hold)    OVERVIEW',
  'Q             RESTART AREA',
  'F1            DEBUG    F2  EDITOR    ESC  MENU',
];

function drawHelp(ctx: CanvasRenderingContext2D, W: number, H: number, s: number): void {
  const boxW = 460 * s;
  const boxH = (HELP_LINES.length * 20 + 34) * s;
  const x = W / 2 - boxW / 2;
  const y = H / 2 - boxH / 2;
  ctx.fillStyle = 'rgba(8,6,16,0.9)';
  ctx.fillRect(x, y, boxW, boxH);
  ctx.strokeStyle = '#3a2f5c';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, boxW - 1, boxH - 1);

  ctx.textAlign = 'left';
  ctx.font = `bold ${14 * s}px Consolas, monospace`;
  ctx.fillStyle = '#ff3c78';
  ctx.fillText('CONTROLS', x + 18 * s, y + 24 * s);
  ctx.font = `${13 * s}px Consolas, monospace`;
  ctx.fillStyle = '#cfc8e0';
  HELP_LINES.forEach((l, i) => {
    ctx.fillText(l, x + 18 * s, y + 46 * s + i * 20 * s);
  });
}
