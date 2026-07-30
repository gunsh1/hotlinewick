/**
 * 「今そのボタンを押すと何が起きるか」の判定を 1 箇所に集約する。
 *
 * ボタンは 3 つしかなく、それぞれが状況で別の行動になる。
 *   左クリック … 殴る / 振る / 撃つ / 銃口逸らし / 話す
 *   右クリック … 尋問 / 奪う / 拾う / 投げる（長押しで落とす）
 *   Space      … フィニッシュ / 人間盾
 *
 * この構成では誤爆（投げたいのに拾う、掴みたいのに殴る）が最大のリスクになる。
 * 判定をここに集約し、HUD とデバッグ表示が同じ関数を読むことで、
 * プレイヤーが常に「次に何が起きるか」を確認できるようにする。
 *
 * 戦わない場面（walk / lobby / cutscene）では攻撃そのものを封じる。
 * ここで封じておけば、非戦闘の場面で誤って撃つ経路が存在しなくなる。
 */

import { T } from '../config/tuning';
import { getWeapon, isGun, isMelee } from '../config/weapons';
import { dist2 } from '../core/math';
import { doorRect } from '../world/world';
import type { Actor, Door, Enemy, FinishStyle, Pickup } from '../world/types';
import type { World } from '../world/world';

export type AttackIntent =
  | { kind: 'none' }
  | { kind: 'talk'; actor: Actor }
  | { kind: 'meleeSwing' }
  | { kind: 'deflect'; enemy: Enemy }
  | { kind: 'shoot' }
  | { kind: 'dryFire' }
  | { kind: 'strike'; enemy: Enemy | null };

export type InteractIntent =
  | { kind: 'none' }
  | { kind: 'interrogate'; enemy: Enemy }
  | { kind: 'disarm'; enemy: Enemy }
  | { kind: 'pickup'; pickup: Pickup }
  | { kind: 'throw' };

export type ActionIntent =
  | { kind: 'none' }
  | { kind: 'finish'; enemy: Enemy }
  | { kind: 'grab'; enemy: Enemy }
  | { kind: 'release' };

/** 拾得判定の距離 */
export const PICKUP_RANGE = 27;
/** 話しかけられる距離。少し広めにして、近づけば必ず出るようにする */
export const TALK_RANGE = 40;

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

export function nearestActorWithin(world: World, range: number): Actor | null {
  const p = world.player;
  let best: Actor | null = null;
  let bestD = range * range;
  for (const a of world.actors) {
    if (!a.alive || !a.talk) continue;
    const d = dist2(p.x, p.y, a.x, a.y);
    if (d < bestD) {
      bestD = d;
      best = a;
    }
  }
  return best;
}

export function nearestClosedDoorWithin(world: World, range: number): Door | null {
  const p = world.player;
  let best: Door | null = null;
  let bestD = range * range;
  for (const d of world.doors) {
    if (!d.alive || d.open || d.locked) continue;
    const r = doorRect(d);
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
 * 優先順位: 話す > 近接武器の振り > 銃口逸らし > 射撃 > 素手打撃
 *
 * フィニッシュはここには無い。Space 側へ移してある。
 */
export function resolveAttack(world: World): AttackIntent {
  const p = world.player;

  // 戦わない場面では、話す以外の何も出ない
  if (!world.combatEnabled) {
    const a = nearestActorWithin(world, TALK_RANGE);
    if (a) return { kind: 'talk', actor: a };
    return { kind: 'none' };
  }

  const def = getWeapon(p.weapon.id);

  // 近接武器を持っていれば常に振る
  if (isMelee(def) && def.category === 'melee') return { kind: 'meleeSwing' };

  // 銃を持っていて密着に敵 → 銃口逸らし（相手が銃持ちの場合のみ成立）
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

  // 素手
  return { kind: 'strike', enemy: nearestEnemyWithin(world, T.melee.fistRange) };
}

/**
 * 右クリック（タップ）の意図。
 * 優先順位: 尋問 > 奪取 > 拾得 > 投擲
 *
 * 尋問は対象が限定的（レベル側で指定した相手だけ）なので、
 * 最優先に置いても誤爆しない。窓を逃すと殺すしかなくなるため最優先。
 *
 * 手ぶらなら足元の武器を拾い、持っていれば投げる。
 * 「投げて拾う」を強制することで企画書 4 章の武器交換の流れが生まれる。
 * 持ったまま置きたい場合は長押し（落とす）。
 */
export function resolveInteract(world: World): InteractIntent {
  const p = world.player;
  const holding = getWeapon(p.weapon.id).category !== 'fists';

  if (world.combatEnabled) {
    // 尋問できる相手。生きたまま情報を取る
    const target = nearestEnemyWithin(
      world,
      T.gunfu.range + 6,
      (e) => e.interrogate !== null && !e.interrogated,
    );
    if (target) return { kind: 'interrogate', enemy: target };

    // 怯んだ敵から奪う。窓が短く価値が高い
    const staggered = nearestEnemyWithin(world, T.gunfu.range, (e) => {
      if (T.gunfu.disarmRequiresStun && !isStaggered(e)) return false;
      return getWeapon(e.weapon.id).category !== 'fists';
    });
    if (staggered) return { kind: 'disarm', enemy: staggered };
  }

  if (!holding) {
    const pk = nearestPickupWithin(world, PICKUP_RANGE);
    if (pk) return { kind: 'pickup', pickup: pk };
    return { kind: 'none' };
  }

  // 戦わない場面では投げるものが飛ばない
  if (!world.combatEnabled) return { kind: 'none' };

  return { kind: 'throw' };
}

/**
 * Space の意図。
 * 優先順位: 掴み解除 > フィニッシュ > 人間盾
 */
export function resolveAction(world: World): ActionIntent {
  const p = world.player;
  if (!world.combatEnabled) return { kind: 'none' };
  if (p.shieldId !== 0) return { kind: 'release' };

  const downed = nearestEnemyWithin(world, T.gunfu.range, (e) => e.knockdownTimer > 0);
  if (downed) return { kind: 'finish', enemy: downed };

  const grabbable = nearestEnemyWithin(
    world,
    T.gunfu.range,
    // ボスは掴めない。掴んで人間盾にできると、崩して倒す流れが崩れる
    (e) => e.regrabCooldown <= 0 && e.knockdownTimer <= 0 && e.boss === null,
  );
  if (grabbable) return { kind: 'grab', enemy: grabbable };

  return { kind: 'none' };
}

// ---------------------------------------------------------------- 表示用

export function attackLabel(i: AttackIntent): string {
  switch (i.kind) {
    case 'talk':
      return '話す';
    case 'meleeSwing':
      return '振る';
    case 'deflect':
      return '銃口を逸らす';
    case 'shoot':
      return '撃つ';
    case 'dryFire':
      return '弾切れ';
    case 'strike':
      return '殴る';
    default:
      return '-';
  }
}

export function interactLabel(i: InteractIntent): string {
  switch (i.kind) {
    case 'interrogate':
      return '問い詰める';
    case 'disarm':
      return '奪う';
    case 'pickup':
      return '拾う';
    case 'throw':
      return '投げる';
    default:
      return '-';
  }
}

/**
 * とどめの表示は手にしているもので変わる。
 * 「連打」なのか「一発」なのかは押す前に分かっていないといけない。
 */
const FINISH_LABEL: Record<FinishStyle, string> = {
  pummel: 'のっかって連打',
  stab: '刺す',
  bash: '叩き潰す',
  execute: '撃ち抜く',
};

export function actionLabel(i: ActionIntent, style?: FinishStyle): string {
  switch (i.kind) {
    case 'finish':
      return style ? FINISH_LABEL[style] : 'とどめ';
    case 'grab':
      return '人間盾';
    case 'release':
      return '離す';
    default:
      return '-';
  }
}
