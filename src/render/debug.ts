/**
 * デバッグ可視化。
 *
 * このゲームで壊れやすいのは
 *   1. 敵の視界と壁の遮蔽
 *   2. 音がどこまで届いているか
 *   3. 「今そのボタンを押すと何が起きるか」
 * の 3 つ。全部この画面から見えるようにする。
 */

import { T } from '../config/tuning';
import { getDifficulty } from '../config/difficulty';
import { deg } from '../core/math';
import { lineOfSight, raycastRects } from '../world/collision';
import type { World } from '../world/world';
import { debugCombatReason } from '../systems/ai/brain';
import { attackLabel, interactLabel, resolveAttack, resolveInteract, resolveSpace, PICKUP_RANGE } from '../systems/interact';
import type { Camera } from './camera';
import { hearStrength } from '../systems/sound';

/** 直近の音を数フレーム残して見せる */
interface SoundEcho {
  x: number;
  y: number;
  r: number;
  life: number;
  fromPlayer: boolean;
}

const echoes: SoundEcho[] = [];

export function recordSoundEchoes(world: World): void {
  for (const s of world.events.sounds) {
    echoes.push({ x: s.x, y: s.y, r: s.radius, life: 0.5, fromPlayer: s.fromPlayer });
  }
  if (echoes.length > 60) echoes.splice(0, echoes.length - 60);
}

export function updateEchoes(dt: number): void {
  for (const e of echoes) e.life -= dt;
  for (let i = echoes.length - 1; i >= 0; i--) {
    if (echoes[i].life <= 0) echoes.splice(i, 1);
  }
}

export function drawDebugWorld(ctx: CanvasRenderingContext2D, world: World): void {
  const p = world.player;
  const d = getDifficulty();
  const viewDist = T.enemy.viewDistance * d.viewDistanceMul;
  const halfArc = deg((T.enemy.viewArcDeg * d.viewArcMul) / 2);

  ctx.save();

  // ---- 音の伝播 ----
  for (const e of echoes) {
    ctx.globalAlpha = (e.life / 0.5) * 0.3;
    ctx.strokeStyle = e.fromPlayer ? '#ffd24a' : '#7affd0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r * (1.2 - e.life / 0.5), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // ---- 敵の視界コーン ----
  for (const e of world.enemies) {
    if (!e.alive) continue;

    // 壁で切った実際の可視範囲を描く。
    // 扇形をそのまま描くと「見えているはずなのに反応しない」の原因を
    // 見誤るので、遮蔽まで含めて描かないとデバッグ表示の意味がない
    const sees = e.seesPlayer;
    ctx.globalAlpha = sees ? 0.2 : 0.09;
    ctx.fillStyle = sees ? '#ff2e4d' : '#4ad0ff';
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    const RAYS = 28;
    for (let i = 0; i <= RAYS; i++) {
      const a = e.angle - halfArc + (halfArc * 2 * i) / RAYS;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const hit = raycastRects(e.x, e.y, dx, dy, viewDist, world.sightBlockers);
      const d = hit === Infinity ? viewDist : hit;
      ctx.lineTo(e.x + dx * d, e.y + dy * d);
    }
    ctx.closePath();
    ctx.fill();

    // 至近距離の察知範囲
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(e.x, e.y, T.enemy.proximityAwareness, 0, Math.PI * 2);
    ctx.fill();

    // 視線
    ctx.globalAlpha = 0.5;
    const los = lineOfSight(e.x, e.y, p.x, p.y, world.sightBlockers);
    ctx.strokeStyle = los ? '#7aff9a' : '#553355';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();

    // 状態と理由
    ctx.globalAlpha = 1;
    ctx.font = '10px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(debugCombatReason(world, e), e.x, e.y - e.radius - 8);

    // 最後に見た位置
    if (e.hasTarget) {
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#ffd24a';
      ctx.beginPath();
      ctx.arc(e.lastKnownX, e.lastKnownY, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.lastKnownX, e.lastKnownY);
      ctx.stroke();
    }

    // 音が届く範囲にいるか（直近の音に対して）
    for (const s of world.events.sounds) {
      if (hearStrength(world, e, s) >= 0) {
        ctx.globalAlpha = 0.8;
        ctx.strokeStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 3, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // ---- プレイヤーの判定範囲 ----
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#4affa0';
  ctx.beginPath();
  ctx.arc(p.x, p.y, T.gunfu.range, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffd24a';
  ctx.beginPath();
  ctx.arc(p.x, p.y, PICKUP_RANGE, 0, Math.PI * 2);
  ctx.stroke();

  // スーツの正面弧
  if (p.guarding) {
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#9fd8ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius + 20, p.angle - deg(T.suit.frontArcDeg), p.angle + deg(T.suit.frontArcDeg));
    ctx.stroke();
  }

  ctx.restore();
}

export function drawDebugPanel(
  ctx: CanvasRenderingContext2D,
  world: World,
  cam: Camera,
  fps: number,
): void {
  const p = world.player;
  const atk = resolveAttack(world);
  const use = resolveInteract(world);
  const sp = resolveSpace(world);

  const lines = [
    `fps      ${fps.toFixed(0)}`,
    `entities ${world.enemies.length}e ${world.bullets.length}b ${world.pickups.length}p`,
    `time     ${world.time.toFixed(1)}s`,
    ``,
    `LMB      ${attackLabel(atk)}`,
    `E        ${interactLabel(use)}`,
    `SPACE    ${sp.kind === 'doorKick' ? 'DOOR KICK' : 'DASH'}`,
    ``,
    `weapon   ${p.weapon.id} ${p.weapon.ammo}/${p.weapon.spareMags}mag`,
    `suit     ${p.suitIntegrity.toFixed(0)}/${p.suitMax.toFixed(0)} ${p.suitBroken ? 'BROKEN' : p.guarding ? 'GUARD' : ''}`,
    `recovery ${p.recovery.toFixed(2)} ${p.action}`,
    `shield   ${p.shieldId ? `id${p.shieldId} ${p.shieldTimer.toFixed(1)}s hp${p.shieldHp}` : '-'}`,
    `dash     ${p.dashTimer.toFixed(2)} cd ${p.dashCooldown.toFixed(2)}`,
    `combo    ${world.combo} (max ${world.maxCombo})`,
  ];

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const s = Math.max(1, Math.min(cam.viewW / 1280, cam.viewH / 720));
  const w = 260 * s;
  const h = (lines.length * 15 + 16) * s;
  const x = cam.viewW - w - 14 * s;
  const y = cam.viewH - h - 14 * s;
  ctx.fillStyle = 'rgba(6,4,12,0.82)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#3a2f5c';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.font = `${11 * s}px Consolas, monospace`;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fe8d8';
  lines.forEach((l, i) => ctx.fillText(l, x + 10 * s, y + 20 * s + i * 15 * s));
  ctx.restore();
}
