/**
 * デバッグ可視化。
 *
 * このゲームで壊れやすいのは
 *   1. 敵の視界と壁の遮蔽
 *   2. 音がどこまで届いているか
 *   3. 「今そのボタンを押すと何が起きるか」
 * の 3 つ。全部この画面から見えるようにする。
 *
 * 視界コーンはレイキャストで壁に沿って切る。扇形をそのまま描くと
 * 「見えているはずなのに反応しない」の原因を見誤るため。
 */

import { T } from '../config/tuning';
import { getDifficulty } from '../config/difficulty';
import { deg } from '../core/math';
import { lineOfSight, raycastRects } from '../world/collision';
import type { World } from '../world/world';
import { debugCombatReason } from '../systems/ai/brain';
import {
  resolveAction,
  resolveAttack,
  resolveInteract,
  PICKUP_RANGE,
} from '../systems/interact';
import type { Camera } from './camera';
import { hearStrength } from '../systems/sound';
import { drawText, FONT_H } from './font';
import { music } from '../audio/music';
import { CHEATS, cheatLines } from '../dev/cheats';
import { navStats } from '../systems/ai/navgrid';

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
  if (echoes.length > 40) echoes.splice(0, echoes.length - 40);
}

export function updateEchoes(dt: number): void {
  for (const e of echoes) e.life -= dt;
  for (let i = echoes.length - 1; i >= 0; i--) {
    if (echoes[i].life <= 0) echoes.splice(i, 1);
  }
}

/** ドットで円を描く（低解像度でも太らない） */
function dotCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  const steps = Math.max(12, Math.round(r * 1.6));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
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
    ctx.globalAlpha = (e.life / 0.5) * 0.4;
    ctx.fillStyle = e.fromPlayer ? '#ffd24a' : '#7affd0';
    dotCircle(ctx, e.x, e.y, e.r * (1.2 - e.life / 0.5));
  }
  ctx.globalAlpha = 1;

  for (const e of world.enemies) {
    if (!e.alive) continue;

    // 壁で切った実際の可視範囲
    const sees = e.seesPlayer;
    ctx.globalAlpha = sees ? 0.22 : 0.1;
    ctx.fillStyle = sees ? '#ff2e4d' : '#4ad0ff';
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    const RAYS = 26;
    for (let i = 0; i <= RAYS; i++) {
      const a = e.angle - halfArc + (halfArc * 2 * i) / RAYS;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const hit = raycastRects(e.x, e.y, dx, dy, viewDist, world.sightBlockers);
      const dist = hit === Infinity ? viewDist : hit;
      ctx.lineTo(e.x + dx * dist, e.y + dy * dist);
    }
    ctx.closePath();
    ctx.fill();

    // 至近距離の察知範囲
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#ffffff';
    dotCircle(ctx, e.x, e.y, T.enemy.proximityAwareness);

    // 視線
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = lineOfSight(e.x, e.y, p.x, p.y, world.sightBlockers) ? '#7aff9a' : '#553355';
    const steps = Math.max(2, Math.round(Math.hypot(p.x - e.x, p.y - e.y) / 6));
    for (let i = 1; i < steps; i++) {
      ctx.fillRect(
        Math.round(e.x + ((p.x - e.x) * i) / steps),
        Math.round(e.y + ((p.y - e.y) * i) / steps),
        1,
        1,
      );
    }

    // 状態と理由
    ctx.globalAlpha = 1;
    drawText(ctx, debugCombatReason(world, e), Math.round(e.x), Math.round(e.y) - 24, '#ffffff', 1, 'center');

    // 最後に見た位置
    if (e.hasTarget) {
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = '#ffd24a';
      dotCircle(ctx, e.lastKnownX, e.lastKnownY, 5);
    }

    // 今フレームの音が届いているか
    for (const s of world.events.sounds) {
      if (hearStrength(world, e, s) >= 0) {
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#ffffff';
        dotCircle(ctx, e.x, e.y, 17);
        break;
      }
    }
  }

  // ---- プレイヤーの判定範囲 ----
  ctx.globalAlpha = 0.65;
  ctx.fillStyle = '#4affa0';
  dotCircle(ctx, p.x, p.y, T.gunfu.range);
  ctx.fillStyle = '#ffd24a';
  dotCircle(ctx, p.x, p.y, PICKUP_RANGE);

  // スーツの正面弧
  if (p.guarding) {
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = '#9fd8ff';
    const half = deg(T.suit.frontArcDeg);
    for (let i = 0; i <= 24; i++) {
      const a = p.angle - half + (half * 2 * i) / 24;
      ctx.fillRect(Math.round(p.x + Math.cos(a) * 22), Math.round(p.y + Math.sin(a) * 22), 1, 1);
    }
  }

  ctx.globalAlpha = 1;
  ctx.restore();
}

export function drawDebugPanel(
  ctx: CanvasRenderingContext2D,
  world: World,
  cam: Camera,
  fps: number,
  locked: boolean,
): void {
  const p = world.player;
  let alerted = 0;
  let crawling = 0;
  for (const e of world.enemies) {
    if (!e.alive) continue;
    if (e.state === 'combat') alerted++;
    if (e.crawling) crawling++;
  }
  const lines = [
    `FPS      ${fps.toFixed(0)}`,
    `SCENE    ${world.kind}${world.noKilling ? ' NO-KILL' : ''}`,
    `MUSIC    ${music.mood} I${music.intensity.toFixed(2)}`,
    `ENTITIES ${world.enemies.length}E ${world.bullets.length}B ${world.pickups.length}P ${world.actors.length}A`,
    `AI       ${world.aliveEnemies()}/${world.enemies.length} HOT${alerted} CRL${crawling}`,
    `NAV      ${navStats().cells} CELLS ${navStats().fields} FIELD`,
    `TIME     ${world.time.toFixed(1)}S SND${world.soundMul}`,
    `AIM      ${locked ? 'LOCKED' : 'CURSOR'}${world.looking ? ' LOOK' : ''}`,
    ``,
    `LMB      ${resolveAttack(world).kind.toUpperCase()}`,
    `RMB      ${resolveInteract(world).kind.toUpperCase()}`,
    `SPACE    ${resolveAction(world).kind.toUpperCase()}`,
    ``,
    `WEAPON   ${p.weapon.id} ${p.weapon.ammo}/${p.weapon.spareMags}MAG`,
    `STOWED   ${p.stowed.id} (SLOT${p.slot + 1})`,
    `SUIT     ${p.suitIntegrity.toFixed(0)}/${p.suitMax.toFixed(0)} ${p.noSuit ? 'NONE' : p.suitBroken ? 'BRK' : p.guarding ? 'GRD' : ''}`,
    `STATE    ${p.wounded ? 'WOUNDED ' : ''}${p.outfit}`,
    `ANIM     T${p.animT.toFixed(0)} RECOIL${p.recoil.toFixed(2)}`,
    `RECOVERY ${p.recovery.toFixed(2)} ${p.action}`,
    `FINISH   ${p.finishId ? `ID${p.finishId} x${p.finishHits}` : '-'}`,
    `SHIELD   ${p.shieldId ? `ID${p.shieldId} ${p.shieldTimer.toFixed(1)}S HP${p.shieldHp}` : '-'}`,
    `COMBO    ${world.combo}/${world.maxCombo} ${world.score}PTS`,
    `CHEATS   ${CHEATS.any ? CHEATS.labels.join(' ') : '-'}`,
  ];

  const w = 168;
  const h = lines.length * (FONT_H + 2) + 8;
  const x = cam.viewW - w - 5;
  const y = cam.viewH - h - 5;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(6,4,12,0.86)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#3a2f5c';
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x, y, 1, h);
  ctx.fillRect(x + w - 1, y, 1, h);
  lines.forEach((l, i) => drawText(ctx, l, x + 4, y + 4 + i * (FONT_H + 2), '#9fe8d8', 1));
  ctx.restore();

  drawCheatPanel(ctx, cam);
}

/**
 * チートの一覧。
 *
 * 状態の表示とは別の枠に分けてある。同じ枠へ足すと画面から溢れるし、
 * そもそも別のものなので、見た目でも分かれているほうがいい。
 * 入っているものは赤くする。**自分で入れたことを忘れないように。**
 */
function drawCheatPanel(ctx: CanvasRenderingContext2D, cam: Camera): void {
  const lines = cheatLines();
  const w = 118;
  const h = lines.length * (FONT_H + 2) + 14;
  const x = 5;
  // HUD の下帯（残弾）と武器の枠を避ける
  const y = cam.viewH - h - 46;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(10,3,6,0.9)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = CHEATS.any ? '#e0303c' : '#4a2030';
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x, y, 1, h);
  ctx.fillRect(x + w - 1, y, 1, h);

  drawText(ctx, 'CHEATS', x + 4, y + 4, CHEATS.any ? '#ff4a58' : '#8a5060', 1);
  lines.forEach((l, i) => {
    // ON のものだけ赤く。off は沈める
    const on = l.includes('ON') || (l.startsWith(', .') && !l.endsWith('x1'));
    drawText(ctx, l, x + 4, y + 14 + i * (FONT_H + 2), on ? '#ff8a70' : '#7a6a70', 1);
  });
  ctx.restore();
}
