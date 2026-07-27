/**
 * 「今そのボタンを押すと何が起きるか」の判定を 1 箇所に集約する。
 *
 * 6 ボタン + 状況自動判定という設計上、誤爆（掴みたいのに殴る、
 * 拾いたいのに掴む）が最大のリスクになる。判定をここに集約し、
 * HUD とデバッグ表示が同じ関数を読むことで、
 * プレイヤーが常に「次に何が起きるか」を確認できるようにする。
 */

import { T } from '../config/tuning';
import { getWeapon, isGun, isMelee } from '../config/weapons';
import { dist2 } from '../core/math';
import { doorRect } from '../world/world';
import type { Door, Enemy, Pickup } from '../world/types';
import type { World } from '../world/world';

export type AttackIntent =
  | { kind: 'none' }
  | { kind: 'finish'; enemy: Enemy }
  | { kind: 'meleeSwing' }
  | { kind: 'deflect'; enemy: Enemy }
  | { kind: 'shoot' }
  | { kind: 'dryFire' }
  | { kind: 'strike'; enemy: Enemy | null };

export type InteractIntent =
  | { kind: 'none' }
  | { kind: 'disarm'; enemy: Enemy }
  | { kind: 'pickup'; pickup: Pickup }
  | { kind: 'grab'; enemy: Enemy }
  | { kind: 'release' };

export type SpaceIntent = { kind: 'doorKick'; door: Door } | { kind: 'dash' };

/** 拾得判定の距離。掴み距離より短くして、拾得を優先しても掴みが死なないようにする */
export const PICKUP_RANGE = 27;

export function nearestEnemyWithin(
  world: World,
  range: number,
  filter?: (e: Enemy) => boolean,
): Enemy | null {
  const p = world.player;
  let best: Enemy | null = null;
  let bestD = range * range;
  for (const e of world.enemies) {
    if (!e.alive) continue;
    if (e.id === p.shieldId) continue;
    if (filter && !filter(e)) continue;
    const d = dist2(p.x, p.y, e.x, e.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

export function nearestPickupWithin(world: World, range: number): Pickup | null {
  const p = world.player;
  let best: Pickup | null = null;
  let bestD = range * range;
  for (const pk of world.pickups) {
    if (!pk.alive || pk.settleTimer > 0) continue;
    const d = dist2(p.x, p.y, pk.x, pk.y);
    if (d < bestD) {
      bestD = d;
      best = pk;
    }
  }
  return best;
}

export function nearestClosedDoorWithin(world: World, range: number): Door | null {
  const p = world.player;
  let best: Door | null = null;
  let bestD = range * range;
  for (const d of world.doors) {
    if (!d.alive || d.open) continue;
    const r = doorRect(d);
    // 矩形上の最近点との距離
    const cx = Math.max(r.x, Math.min(p.x, r.x + r.w));
    const cy = Math.max(r.y, Math.min(p.y, r.y + r.h));
    const dd = dist2(p.x, p.y, cx, cy);
    if (dd < bestD) {
      bestD = dd;
      best = d;
    }
  }
  return best;
}

/** 敵が怯んでいる（＝武器を奪える）か */
export function isStaggered(e: Enemy): boolean {
  return e.stunTimer > 0 || e.knockdownTimer > 0;
}

/**
 * 左クリックの意図。
 * 優先順位: フィニッシュ > 近接武器の振り > 銃口逸らし > 射撃 > 素手打撃
 */
export function resolveAttack(world: World): AttackIntent {
  const p = world.player;
  const def = getWeapon(p.weapon.id);

  // 1. 倒れている敵に密着 → フィニッシュ
  const downed = nearestEnemyWithin(world, T.gunfu.range, (e) => e.knockdownTimer > 0);
  if (downed) return { kind: 'finish', enemy: downed };

  // 2. 近接武器を持っていれば常に振る
  if (isMelee(def) && def.category === 'melee') return { kind: 'meleeSwing' };

  // 3. 銃を持っていて密着に敵 → 銃口逸らし（相手が銃持ちの場合のみ成立）
  if (isGun(def)) {
    const close = nearestEnemyWithin(world, T.gunfu.range);
    if (close) {
      const cd = getWeapon(close.weapon.id);
      if (isGun(cd)) return { kind: 'deflect', enemy: close };
      return { kind: 'strike', enemy: close };
    }
    if (p.weapon.ammo > 0) return { kind: 'shoot' };
    return { kind: 'dryFire' };
  }

  // 4. 素手
  const near = nearestEnemyWithin(world, T.melee.fistRange);
  return { kind: 'strike', enemy: near };
}

/**
 * E の意図。
 * 優先順位: 奪取 > 拾得 > 掴み
 *
 * 拾得を掴みより優先するのは、拾得が最も頻度が高く「確実に効いてほしい」行動だから。
 * 掴みは拾える武器が足元にない時の選択肢として位置づける。
 */
export function resolveInteract(world: World): InteractIntent {
  const p = world.player;

  if (p.shieldId !== 0) return { kind: 'release' };

  const staggered = nearestEnemyWithin(world, T.gunfu.range, (e) => {
    if (T.gunfu.disarmRequiresStun && !isStaggered(e)) return false;
    return getWeapon(e.weapon.id).category !== 'fists';
  });
  if (staggered) return { kind: 'disarm', enemy: staggered };

  const pk = nearestPickupWithin(world, PICKUP_RANGE);
  if (pk) return { kind: 'pickup', pickup: pk };

  const grabbable = nearestEnemyWithin(
    world,
    T.gunfu.range,
    (e) => e.regrabCooldown <= 0 && e.knockdownTimer <= 0,
  );
  if (grabbable) return { kind: 'grab', enemy: grabbable };

  return { kind: 'none' };
}

/** Space の意図。ドアが近ければキック、そうでなければダッシュ */
export function resolveSpace(world: World): SpaceIntent {
  const d = nearestClosedDoorWithin(world, T.door.kickRange);
  if (d) return { kind: 'doorKick', door: d };
  return { kind: 'dash' };
}

/** HUD 表示用の短いラベル */
export function attackLabel(i: AttackIntent): string {
  switch (i.kind) {
    case 'finish':
      return 'FINISH';
    case 'meleeSwing':
      return 'SWING';
    case 'deflect':
      return 'DEFLECT';
    case 'shoot':
      return 'FIRE';
    case 'dryFire':
      return 'EMPTY';
    case 'strike':
      return 'STRIKE';
    default:
      return '-';
  }
}

export function interactLabel(i: InteractIntent): string {
  switch (i.kind) {
    case 'disarm':
      return 'DISARM';
    case 'pickup':
      return 'PICK UP';
    case 'grab':
      return 'GRAB';
    case 'release':
      return 'RELEASE';
    default:
      return '-';
  }
}
