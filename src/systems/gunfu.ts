/**
 * ガンフー層（企画書 3 章の John Wick 要素）。
 *
 * 設計方針は「防ぐ・崩す・奪う」を短い硬直で射撃に接続すること。
 * 長い専用演出は作らず、どの行動からも次の入力へ繋がるようにする。
 *
 * 崩しの段階：
 *   打撃 → 怯み → （怯み中に再度打撃）→ 転倒 → フィニッシュ
 *   銃口逸らし → 怯み（＋即座に至近射撃）
 *   怯み中の敵からのみ武器を奪える
 */

import { T } from '../config/tuning';
import { getWeapon } from '../config/weapons';
import { normAngle } from '../core/math';
import { createPickup } from '../entities/factory';
import type { Enemy } from '../world/types';
import type { World } from '../world/world';
import { killEnemy, knockdown, stagger, startRecovery } from './damage';
import { tryFire } from './shooting';
import { emitSound } from './sound';

// 崩しの段階そのものは damage.ts が持つ（killEnemy がボスをそこへ振り分けるため）。
// 従来どおりここから読めるように通しておく。
export { knockdown, stagger };

/**
 * 銃口逸らし。相手の狙いを外して怯ませ、そのまま至近距離で撃つ。
 * 「防ぐ」ではなく「崩して撃つ」ための行動なので、射撃まで一体で行う。
 */
export function doDeflect(world: World, e: Enemy): void {
  const p = world.player;
  const away = Math.atan2(e.y - p.y, e.x - p.x);

  // 相手の銃口を大きく逸らす
  const push = world.rng.bool() ? 1 : -1;
  e.angle = normAngle(e.angle + push * 1.15);
  e.stunTimer = Math.max(e.stunTimer, T.gunfu.deflectStun);
  e.state = 'stunned';
  e.stateTime = 0;
  e.fireCooldown = Math.max(e.fireCooldown, 0.4);
  e.burstLeft = 0;

  world.events.emitFx('disarm', e.x, e.y, away, 1);
  emitSound(world, 'melee', p.x, p.y, 110, p.id, true);

  // 逸らした直後に至近射撃（弾があれば）
  if (p.weapon.ammo > 0) {
    p.fireCooldown = 0;
    p.angle = away;
    tryFire(world, p, true);
  }

  startRecovery(world, T.recovery.gunfuDeflect, 'deflect');
}

/** 素手・銃床での打撃。崩しの起点 */
export function doStrike(world: World, e: Enemy | null): void {
  const p = world.player;
  emitSound(world, 'melee', p.x, p.y, 90, p.id, true);
  if (e) {
    const away = Math.atan2(e.y - p.y, e.x - p.x);
    stagger(world, e, away, T.gunfu.strikeKnockback);
    world.events.emitFx('impact', e.x, e.y, away, 0.8);
  }
  startRecovery(world, T.recovery.gunfuStrike, 'strike');
}

/**
 * 武器奪取。怯んだ敵から直接奪う。
 * 手持ちの武器は床に落ちるので、奪取は同時に「武器を置く」行動でもある。
 */
export function doDisarm(world: World, e: Enemy): void {
  const p = world.player;
  const taken = { ...e.weapon };
  const eDef = getWeapon(taken.id);
  if (eDef.category === 'fists') return;

  // 奪った銃には予備マガジンが付いてくる
  taken.spareMags += T.gunfu.disarmSpareMags;

  // 今持っている武器を落とす
  const cur = getWeapon(p.weapon.id);
  if (cur.category !== 'fists') {
    createPickup(world, p.x, p.y, { ...p.weapon }, p.angle, 0.2);
  }

  p.weapon = taken;
  p.fireCooldown = 0.1;
  p.reloadTimer = 0;

  e.weapon = { id: 'fists', ammo: 0, spareMags: 0 };
  e.stunTimer = Math.max(e.stunTimer, T.gunfu.strikeStun);
  e.state = 'stunned';
  e.stateTime = 0;

  const away = Math.atan2(e.y - p.y, e.x - p.x);
  world.events.emitFx('disarm', e.x, e.y, away, 1.2);
  emitSound(world, 'melee', p.x, p.y, 120, p.id, true);
  startRecovery(world, T.recovery.disarm, 'disarm');
}

/**
 * 尋問。殺さずに銃を突きつけて情報を取る。
 *
 * レッドサークルで用心棒を脅してヨセフの居場所を聞き出す場面のためのもの。
 * 対象はレベル側で指定した相手だけなので、右クリックの最優先に置いても
 * 誤爆しない（interact.ts の優先順位表を参照）。
 *
 * 相手は無力化されるが生きたまま残る。ここが「殺すしかない」他の
 * 行動との違いで、殺さない選択肢が一つだけ存在する場面になる。
 */
export function doInterrogate(world: World, e: Enemy): void {
  const p = world.player;
  if (e.interrogated || !e.interrogate) return;

  e.interrogated = true;
  e.weapon = { id: 'fists', ammo: 0, spareMags: 0 };
  // 以後ずっと動けない。倒したのと同じだけ脅威が消える
  e.knockdownTimer = 9999;
  e.state = 'knockdown';
  e.stateTime = 0;
  e.vx = 0;
  e.vy = 0;

  const away = Math.atan2(e.y - p.y, e.x - p.x);
  world.events.emitFx('disarm', e.x, e.y, away, 1.2);
  emitSound(world, 'melee', p.x, p.y, 90, p.id, true);
  startRecovery(world, T.recovery.disarm, 'disarm');

  world.pendingDialogue = { id: e.interrogate, force: true };
  world.interrogatedTags.push(e.tag);
}

/** 敵を掴んで人間盾にする */
export function doGrab(world: World, e: Enemy): void {
  const p = world.player;
  p.shieldId = e.id;
  p.shieldTimer = T.humanShield.duration;
  p.shieldHp = T.humanShield.shieldHp;
  e.state = 'grabbed';
  e.stateTime = 0;
  e.stunTimer = 0;
  e.vx = 0;
  e.vy = 0;
  emitSound(world, 'melee', p.x, p.y, 100, p.id, true);
  startRecovery(world, T.recovery.grab, 'grab');
}

/** 掴みを解除する。throwIt なら前方へ投げ飛ばす */
export function doRelease(world: World, throwIt: boolean): void {
  const p = world.player;
  const e = world.enemyById(p.shieldId);
  p.shieldId = 0;
  p.shieldTimer = 0;
  p.shieldHp = 0;
  if (!e || !e.alive) return;

  e.regrabCooldown = T.humanShield.regrabCooldown;
  if (throwIt && T.humanShield.canThrow) {
    // 投げ飛ばされた敵は転倒状態で滑っていき、当たった敵も巻き込む
    knockdown(world, e, p.angle, T.humanShield.throwSpeed);
    startRecovery(world, T.recovery.throw, 'throw');
  } else {
    e.stunTimer = T.gunfu.strikeStun * 0.6;
    e.state = 'stunned';
    e.stateTime = 0;
  }
}

/** 倒れた敵へのフィニッシュ */
export function doFinish(world: World, e: Enemy): void {
  const p = world.player;
  const a = Math.atan2(e.y - p.y, e.x - p.x);
  killEnemy(world, e, 'finish', a);
  world.events.emitFx('finish', e.x, e.y, a, 1.5);
  emitSound(world, 'melee', e.x, e.y, 150, p.id, true);
  startRecovery(world, T.recovery.finish, 'finish');
}

/** 人間盾の位置更新と時間切れ処理 */
export function updateShield(world: World, dt: number): void {
  const p = world.player;
  if (p.shieldId === 0) return;

  const e = world.enemyById(p.shieldId);
  if (!e || !e.alive) {
    p.shieldId = 0;
    p.shieldTimer = 0;
    return;
  }

  // プレイヤーの正面に固定する
  const off = p.radius + e.radius - 3;
  e.x = p.x + Math.cos(p.angle) * off;
  e.y = p.y + Math.sin(p.angle) * off;
  e.angle = p.angle;
  e.vx = 0;
  e.vy = 0;
  e.state = 'grabbed';

  p.shieldTimer -= dt;
  if (p.shieldTimer <= 0) {
    // 振りほどかれる
    world.events.emitFx('shieldBreak', e.x, e.y, p.angle, 0.8);
    doRelease(world, false);
  }
}
