/**
 * 敵の知覚。視界コーン・壁遮蔽・音の受信・死体の発見。
 *
 * 判断（brain.ts）とは分離しておく。デバッグ表示が知覚結果だけを
 * 描けるようにするためと、「見えているのに撃たない」といった不具合の
 * 切り分けを容易にするため。
 */

import { T } from '../../config/tuning';
import { getDifficulty } from '../../config/difficulty';
import { deg, dist2, normAngle } from '../../core/math';
import { lineOfSight } from '../../world/collision';
import type { Enemy } from '../../world/types';
import type { World } from '../../world/world';
import { hearStrength } from '../sound';
import { CHEATS } from '../../dev/cheats';

export interface Senses {
  viewDistance: number;
  viewHalfArc: number;
}

export function sensesOf(_e: Enemy): Senses {
  const d = getDifficulty();
  return {
    viewDistance: T.enemy.viewDistance * d.viewDistanceMul,
    viewHalfArc: deg((T.enemy.viewArcDeg * d.viewArcMul) / 2),
  };
}

/** 敵がプレイヤーを見ているか */
export function canSeePlayer(world: World, e: Enemy): boolean {
  const p = world.player;
  if (!p.alive) return false;
  if (CHEATS.ghost) return false;

  const s = sensesOf(e);
  const d2 = dist2(e.x, e.y, p.x, p.y);

  // 至近距離は視界外でも気づく（背後に密着されたら分かる）
  if (d2 <= T.enemy.proximityAwareness * T.enemy.proximityAwareness) {
    return lineOfSight(e.x, e.y, p.x, p.y, world.sightBlockers);
  }

  if (d2 > s.viewDistance * s.viewDistance) return false;

  const a = Math.atan2(p.y - e.y, p.x - e.x);
  if (Math.abs(normAngle(a - e.angle)) > s.viewHalfArc) return false;

  return lineOfSight(e.x, e.y, p.x, p.y, world.sightBlockers);
}

/** 敵から見て別の敵が射線上にいるか（同士討ちを避けるため） */
export function friendInLineOfFire(world: World, e: Enemy, tx: number, ty: number): boolean {
  const dx = tx - e.x;
  const dy = ty - e.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) return false;
  const nx = dx / dist;
  const ny = dy / dist;

  for (const o of world.enemies) {
    if (o === e || !o.alive) continue;
    // 掴まれている敵は撃ってよい（人間盾を撃ち抜く判断は AI に任せない）
    if (o.id === world.player.shieldId) continue;
    const ox = o.x - e.x;
    const oy = o.y - e.y;
    const proj = ox * nx + oy * ny;
    if (proj <= 0 || proj >= dist) continue;
    const perp = Math.abs(ox * -ny + oy * nx);
    if (perp < o.radius + 6) return true;
  }
  return false;
}

/**
 * 今フレームの音を処理する。
 * プレイヤー由来の音は「調査目標」として、そこへ向かわせる。
 */
export function processSounds(world: World, e: Enemy): void {
  if (e.knockdownTimer > 0 || e.stunTimer > 0 || e.state === 'grabbed') return;

  let bestStrength = -1;
  let bestX = 0;
  let bestY = 0;
  let bestIsCombatInfo = false;

  for (const s of world.events.sounds) {
    if (s.sourceId === e.id) continue;
    const strength = hearStrength(world, e, s);
    if (strength < 0) continue;

    // 叫び（仲間からの伝達）は位置情報の信頼度が高い
    const isCombatInfo = s.kind === 'shout' || (s.fromPlayer && s.kind !== 'footstep');
    if (strength > bestStrength || (isCombatInfo && !bestIsCombatInfo)) {
      bestStrength = strength;
      bestX = s.x;
      bestY = s.y;
      bestIsCombatInfo = isCombatInfo;
    }
  }

  if (bestStrength < 0) return;

  // 既に戦闘中で、より新しい情報を持っているなら無視する
  if (e.state === 'combat' && e.lastKnownAge < 0.8) return;

  e.investigateX = bestX;
  e.investigateY = bestY;

  if (bestIsCombatInfo) {
    e.hasTarget = true;
    e.lastKnownX = bestX;
    e.lastKnownY = bestY;
    e.lastKnownAge = 0;
  }

  if (e.state !== 'combat') {
    e.state = 'investigate';
    e.stateTime = 0;
  }
}

/** 味方の死体を見つけたら警戒する */
export function checkCorpses(world: World, e: Enemy): boolean {
  if (e.state === 'combat' || e.state === 'investigate') return false;
  for (const c of world.corpses) {
    if (c.type === 'player') continue;
    if (dist2(e.x, e.y, c.x, c.y) > T.enemy.corpseNoticeDist * T.enemy.corpseNoticeDist) continue;
    if (!lineOfSight(e.x, e.y, c.x, c.y, world.sightBlockers)) continue;
    e.investigateX = c.x;
    e.investigateY = c.y;
    e.state = 'investigate';
    e.stateTime = 0;
    return true;
  }
  return false;
}
