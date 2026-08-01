/** エンティティ生成。初期値をここに集約する。 */

import { T } from '../config/tuning';
import { getWeapon } from '../config/weapons';
import type {
  Actor,
  Bullet,
  Coin,
  Corpse,
  Enemy,
  EnemyType,
  FlungBody,
  Pickup,
  Player,
  Thrown,
  WeaponInstance,
} from '../world/types';
import type { World } from '../world/world';
import { getDifficulty } from '../config/difficulty';

export function makeWeapon(id: string, ammo?: number, spareMags?: number): WeaponInstance {
  const def = getWeapon(id);
  return {
    id: def.id,
    ammo: ammo ?? def.magSize,
    spareMags: spareMags ?? def.spareMags,
  };
}

export function createPlayer(world: World, x: number, y: number, weaponId = 'fists'): Player {
  const suitMax = T.suit.maxIntegrity * getDifficulty().suitIntegrityMul;
  return {
    id: world.newId(),
    x,
    y,
    vx: 0,
    vy: 0,
    radius: T.player.radius,
    angle: 0,
    alive: true,
    weapon: makeWeapon(weaponId),
    stowed: makeWeapon('fists'),
    slot: 0,
    recovery: 0,
    recoveryTotal: 0,
    action: 'none',
    fireCooldown: 0,
    reloadTimer: 0,
    triggerHeld: false,
    interactHeld: 0,
    interactConsumed: false,
    doorKickCooldown: 0,
    suitIntegrity: suitMax,
    suitMax,
    guarding: false,
    guardRaise: 0,
    suitBroken: false,
    suitBreakTimer: 0,
    shieldId: 0,
    shieldTimer: 0,
    shieldHp: 0,
    finishId: 0,
    finishHits: 0,
    finishNext: 0,
    finishSwing: 0,
    finishX: x,
    finishY: y,
    finishStyle: 'pummel',
    finishMash: false,
    finishIdle: 0,
    deathTimer: 0,
    footstepTimer: 0,
    animT: 0,
    recoil: 0,
    wounded: false,
    noSuit: false,
    outfit: 'suit',
  };
}

/** 敵タイプごとの既定武器 */
export function defaultWeaponFor(type: EnemyType, rngPick: () => number): string {
  switch (type) {
    case 'pistol':
      return 'pistol';
    case 'melee':
      return rngPick() < 0.5 ? 'knife' : 'bat';
    case 'shotgun':
      return 'shotgun';
    case 'smg':
      return 'smg';
    case 'heavy':
      return 'smg';
    case 'rifle':
      return 'rifle';
  }
}

export function createEnemy(
  world: World,
  x: number,
  y: number,
  type: EnemyType,
  angle = 0,
  weaponId?: string,
  patrol: { x: number; y: number }[] = [],
): Enemy {
  const wid = weaponId ?? defaultWeaponFor(type, () => world.rng.next());
  return {
    id: world.newId(),
    x,
    y,
    vx: 0,
    vy: 0,
    radius: T.enemy.radius,
    angle,
    alive: true,
    type,
    weapon: makeWeapon(wid),
    state: patrol.length > 0 ? 'patrol' : 'idle',
    stateTime: 0,
    // 生まれた直後は撃てない。
    // エリアの開幕にこちらを見ている敵がいても、振り向く時間だけは必ずある。
    // 途中で湧く増援にも同じ猶予が要るので、生成そのものに持たせる
    reactionTimer: T.enemy.spawnGrace,
    fireCooldown: 0,
    reloadTimer: 0,
    burstLeft: 0,
    burstPause: 0,
    stunTimer: 0,
    knockdownTimer: 0,
    crawling: false,
    bleedTimer: 0,
    pinned: false,
    attackWindup: 0,
    lastKnownX: 0,
    lastKnownY: 0,
    lastKnownAge: 999,
    hasTarget: false,
    investigateX: 0,
    investigateY: 0,
    patrol,
    patrolIndex: 0,
    waitTimer: 0,
    homeAngle: angle,
    homeX: x,
    homeY: y,
    shoutCooldown: 0,
    armored: type === 'heavy',
    regrabCooldown: 0,
    seesPlayer: false,
    animT: 0,
    recoil: 0,
    alertPop: 0,
    navAngle: angle,
    navTimer: 0,
    navGoalX: x,
    navGoalY: y,
    boss: null,
    interrogate: null,
    interrogated: false,
    tag: '',
    outfit: 'suit',
  };
}

export function createActor(
  world: World,
  x: number,
  y: number,
  who: string,
  angle = 0,
  talk = false,
  tag = '',
  follow = false,
  civilian = false,
): Actor {
  const a: Actor = {
    id: world.newId(),
    x,
    y,
    angle,
    who,
    talk,
    tag,
    alive: true,
    follow,
    talked: false,
    civilian,
    panic: 0,
    vx: 0,
    vy: 0,
    fleeAngle: angle,
    fromX: x,
    fromY: y,
    toX: x,
    toY: y,
    moveT: 0,
    moveDur: 0,
  };
  world.actors.push(a);
  return a;
}

export function createCoin(world: World, x: number, y: number, n = 1): Coin {
  const c: Coin = { id: world.newId(), x, y, n, alive: true, pickTimer: 0 };
  world.coins.push(c);
  return c;
}

export function createBullet(
  world: World,
  x: number,
  y: number,
  angle: number,
  speed: number,
  ownerId: number,
  fromPlayer: boolean,
  weaponId: string,
  suitDamage: number,
  piercesSuit: boolean,
): Bullet {
  const b: Bullet = {
    id: world.newId(),
    x,
    y,
    px: x,
    py: y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    life: T.bullet.maxLife,
    ownerId,
    fromPlayer,
    weaponId,
    suitDamage,
    piercesSuit,
    alive: true,
  };
  world.bullets.push(b);
  return b;
}

export function createPickup(
  world: World,
  x: number,
  y: number,
  weapon: WeaponInstance,
  angle = 0,
  settle = 0.12,
): Pickup {
  const p: Pickup = {
    id: world.newId(),
    x,
    y,
    angle,
    weapon,
    settleTimer: settle,
    alive: true,
  };
  world.pickups.push(p);
  return p;
}

export function createThrown(
  world: World,
  x: number,
  y: number,
  angle: number,
  weapon: WeaponInstance,
  ownerId: number,
  fromPlayer: boolean,
): Thrown {
  const def = getWeapon(weapon.id);
  const t: Thrown = {
    id: world.newId(),
    x,
    y,
    px: x,
    py: y,
    vx: Math.cos(angle) * T.throwing.speed,
    vy: Math.sin(angle) * T.throwing.speed,
    spin: T.throwing.spin,
    angle,
    weapon,
    ownerId,
    fromPlayer,
    blade: def.blade,
    life: 2.5,
    alive: true,
  };
  world.thrown.push(t);
  return t;
}

export function createFlung(
  world: World,
  x: number,
  y: number,
  angle: number,
  speed: number,
): FlungBody {
  const f: FlungBody = {
    id: world.newId(),
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: T.enemy.radius,
    angle,
    life: 0.9,
    alive: true,
  };
  world.flung.push(f);
  return f;
}

export function createCorpse(
  world: World,
  x: number,
  y: number,
  angle: number,
  type: Corpse['type'],
): Corpse {
  const c: Corpse = { id: world.newId(), x, y, angle, type, age: 0, noticed: false };
  world.corpses.push(c);
  return c;
}
