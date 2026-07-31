/**
 * 被弾解決。ゲームのルールが最も凝縮される場所。
 *
 * プレイヤーの判定順序（この順序自体が仕様）：
 *   1. 人間盾が物理的に前にいれば、そちらに当たる（bullets.ts 側で解決済み）
 *   2. ライフル弾はスーツを無視して即死
 *   3. ガード成立（構え完了 + 正面弧内 + 未崩壊）ならスーツ耐久を削る
 *   4. それ以外は即死
 */

import { T } from '../config/tuning';
import { deg, normAngle } from '../core/math';
import { getWeapon } from '../config/weapons';
import { createCorpse, createPickup } from '../entities/factory';
import type { Bullet, Enemy } from '../world/types';
import type { World } from '../world/world';
import { emitSound } from './sound';
import { CHEATS } from '../dev/cheats';

export type DamageSource = 'bullet' | 'melee' | 'thrown' | 'doorkick' | 'finish' | 'flung';

/**
 * 崩しの段階。
 *
 *   打撃 → 怯み →（怯み中に再度打撃）→ 転倒 → フィニッシュ
 *
 * ここに置いてあるのは、killEnemy がボスを崩しへ振り分けるため。
 * gunfu.ts に置くと damage → gunfu → damage の循環参照になる。
 */
export function stagger(world: World, e: Enemy, fromAngle: number, knockback: number): void {
  if (e.stunTimer > 0 || e.knockdownTimer > 0) {
    knockdown(world, e, fromAngle, knockback * 1.4);
    return;
  }
  e.stunTimer = T.gunfu.strikeStun;
  e.state = 'stunned';
  e.stateTime = 0;
  e.vx += Math.cos(fromAngle) * knockback;
  e.vy += Math.sin(fromAngle) * knockback;
  // 怯んだ相手は狙いを外す
  e.reactionTimer = T.enemy.reactionTime;
  e.burstLeft = 0;
}

export function knockdown(world: World, e: Enemy, fromAngle: number, knockback: number): void {
  e.knockdownTimer = T.gunfu.knockdownTime;
  e.stunTimer = 0;
  e.state = 'knockdown';
  e.stateTime = 0;
  e.vx = Math.cos(fromAngle) * knockback;
  e.vy = Math.sin(fromAngle) * knockback;
  e.burstLeft = 0;
  // 転倒すると装甲の意味がなくなる（isArmorBlocked が false を返す）
  emitSound(world, 'bodyfall', e.x, e.y, 110, e.id, false);
}

/**
 * コンチネンタルの掟を破った。
 * Game がこれを見て場面を失敗にする。
 */
export function breakRule(world: World): void {
  if (!world.noKilling || world.ruleBroken) return;
  world.ruleBroken = true;
}

/** 攻撃が enemy の正面装甲に弾かれるか */
export function isArmorBlocked(e: Enemy, fromX: number, fromY: number): boolean {
  if (!e.armored) return false;
  // 転倒中・怯み中は装甲が機能しない（企画書：崩してから倒す）
  if (e.knockdownTimer > 0 || e.stunTimer > 0) return false;
  const a = Math.atan2(fromY - e.y, fromX - e.x);
  return Math.abs(normAngle(a - e.angle)) <= deg(T.enemy.heavyArmorArcDeg);
}

/**
 * 名前のある相手は銃でも刃物でも死なない。
 * 崩して転倒させ、フィニッシュでしか倒せない。
 *
 * 判定を killEnemy の入口に置くのが要点で、
 * 弾・近接・投擲・ドアキックのどの経路から来ても必ずここを通る。
 * 呼び出し側にそれぞれ書くと、いつか一つ書き漏らして
 * 「ボスがナイフ一本で死ぬ」ようなことが起きる。
 */
export function isBossImmune(e: Enemy, source: DamageSource): boolean {
  return e.boss !== null && source !== 'finish';
}

/**
 * 死に方ごとの肉片の量。
 *
 * 撃たれた死は綺麗に、殴られ潰された死は汚く、で区別が付くようにする。
 * 弾で飛ぶのは組織が少しだけで、体そのものは壊れない。
 * 銃で人が破裂すると、殴り殺すことの意味が無くなる。
 */
const GORE_POWER: Record<DamageSource, number> = {
  bullet: 0.3,
  melee: 0.55,
  thrown: 0.3,
  doorkick: 0.8,
  flung: 0.8,
  finish: 0.9,
};

/**
 * @param woundX 傷の位置。省略すると体の中心。
 *   血はここから飛ぶので、弾なら着弾点、刃物なら刺した点を渡す。
 *   中心から出すと、どこを撃ったかが画に出ない。
 */
export function killEnemy(
  world: World,
  e: Enemy,
  source: DamageSource,
  impactAngle: number,
  woundX?: number,
  woundY?: number,
): void {
  if (!e.alive) return;

  if (isBossImmune(e, source)) {
    world.events.emitFx('bossBlock', e.x, e.y, impactAngle + Math.PI, 1);
    // 近接と投擲だけは崩しとして通す。銃は完全に無効。
    // 銃で崩せてしまうと「近接でしか倒せない」が成立しなくなる
    if (source === 'melee' || source === 'thrown') {
      stagger(world, e, impactAngle, T.gunfu.strikeKnockback);
    }
    return;
  }

  // コンチネンタルの掟。館内で殺した時点で失敗
  if (world.noKilling) breakRule(world);

  e.alive = false;
  e.state = 'idle';
  e.crawling = false;
  e.pinned = false;

  // 掴んでいた敵なら解放
  if (world.player.shieldId === e.id) {
    world.player.shieldId = 0;
    world.player.shieldTimer = 0;
    world.events.emitFx('shieldBreak', e.x, e.y, impactAngle, 1);
  }

  const wx = woundX ?? e.x;
  const wy = woundY ?? e.y;
  createCorpse(world, e.x, e.y, impactAngle, e.type);
  // 血は傷から出る。死体の下に湧くのではなく、当たった点から前へ吹く
  world.events.emitFx('blood', wx, wy, impactAngle, source === 'finish' ? 1.25 : 0.95);
  world.events.emitFx('gore', wx, wy, impactAngle, GORE_POWER[source]);

  // 武器を落とす。ここが「次の武器」の供給源になる
  const def = getWeapon(e.weapon.id);
  if (def.category !== 'fists') {
    const spread = source === 'finish' ? 14 : 22;
    createPickup(
      world,
      e.x + Math.cos(impactAngle) * spread * world.rng.range(0.3, 1),
      e.y + Math.sin(impactAngle) * spread * world.rng.range(0.3, 1),
      { ...e.weapon },
      world.rng.range(-Math.PI, Math.PI),
      0.25,
    );
    emitSound(world, 'weapondrop', e.x, e.y, 120, e.id, false);
  }

  emitSound(world, 'bodyfall', e.x, e.y, 95, e.id, false);

  // コンボ
  world.combo++;
  world.comboTimer = T.combo.window;
  if (world.combo > world.maxCombo) world.maxCombo = world.combo;
  world.kills++;
  world.score += Math.round(100 * (1 + (world.combo - 1) * T.combo.multiplierStep));
}

export function killPlayer(
  world: World,
  impactAngle: number,
  woundX?: number,
  woundY?: number,
): void {
  const p = world.player;
  if (!p.alive) return;
  // 無敵。当たったことは分かるように火花だけ出す
  if (CHEATS.god) {
    world.events.emitFx('suitHit', woundX ?? p.x, woundY ?? p.y, impactAngle, 1);
    return;
  }
  p.alive = false;
  p.deathTimer = 0;
  p.guarding = false;
  p.shieldId = 0;
  createCorpse(world, p.x, p.y, impactAngle, 'player');
  world.events.emitFx('blood', woundX ?? p.x, woundY ?? p.y, impactAngle, 1.3);
  world.events.emitFx('gore', woundX ?? p.x, woundY ?? p.y, impactAngle, 0.4);
  emitSound(world, 'bodyfall', p.x, p.y, 95, p.id, false);

  // 持っていた武器を落とす
  const def = getWeapon(p.weapon.id);
  if (def.category !== 'fists') {
    createPickup(world, p.x, p.y, { ...p.weapon }, impactAngle, 0.3);
  }
}

/**
 * プレイヤーへの弾の命中を解決する。
 * 戻り値は「弾を消費したか」。
 */
export function hitPlayerWithBullet(world: World, b: Bullet, hx: number, hy: number): boolean {
  const p = world.player;
  if (!p.alive) return true;

  const impactAngle = Math.atan2(b.vy, b.vx);

  // ライフルはスーツを無視する
  if (!b.piercesSuit && canGuardAbsorb(world, hx, hy)) {
    absorbWithSuit(world, b.suitDamage, hx, hy, impactAngle);
    return true;
  }

  killPlayer(world, impactAngle, hx, hy);
  return true;
}

/** 今この瞬間、(fromX, fromY) から来る攻撃をスーツで防げるか */
export function canGuardAbsorb(world: World, fromX: number, fromY: number): boolean {
  const p = world.player;
  if (!p.guarding) return false;
  if (p.suitBroken) return false;
  if (p.guardRaise < T.suit.raiseTime) return false;
  if (p.suitIntegrity <= 0) return false;
  const a = Math.atan2(fromY - p.y, fromX - p.x);
  return Math.abs(normAngle(a - p.angle)) <= deg(T.suit.frontArcDeg);
}

export function absorbWithSuit(
  world: World,
  amount: number,
  hx: number,
  hy: number,
  impactAngle: number,
): void {
  const p = world.player;
  p.suitIntegrity -= amount;
  // 通常被弾とは明確に別のエフェクト（企画書 12 章）
  world.events.emitFx('suitHit', hx, hy, impactAngle, Math.min(1.5, amount / 40));

  if (p.suitIntegrity <= 0) {
    p.suitIntegrity = 0;
    p.suitBroken = true;
    p.suitBreakTimer = T.suit.breakRecovery;
    p.guarding = false;
    p.guardRaise = 0;
    // 崩された瞬間は短く硬直する
    startRecovery(world, T.suit.breakStun, 'none');
    world.events.emitFx('shieldBreak', p.x, p.y, impactAngle, 1.2);
  }
}

/** プレイヤーの硬直を開始する。既存の硬直より短ければ上書きしない */
export function startRecovery(
  world: World,
  duration: number,
  action: World['player']['action'],
): void {
  const p = world.player;
  if (duration <= p.recovery) return;
  p.recovery = duration;
  p.recoveryTotal = duration;
  p.action = action;
}

/** 硬直中でも次の入力を受け付けられるか（キャンセル可能か） */
export function canAct(world: World): boolean {
  const p = world.player;
  if (p.recovery <= 0) return true;
  const elapsed = p.recoveryTotal - p.recovery;
  return elapsed >= p.recoveryTotal * T.recovery.cancelAfter;
}
