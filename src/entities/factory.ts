/** エンティティ生成。初期値をここに集約する。 */

import { T } from '../config/tuning';
import { getWeapon } from '../config/weapons';
import type {
  Bullet,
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
    deathTimer: 0,
    footstepTimer: 0,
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
    reactionTimer: 0,
    fireCooldown: 0,
    reloadTimer: 0,
    burstLeft: 0,
    burstPause: 0,
    stunTimer: 0,
    knockdownTimer: 0,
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
    shoutCooldown: 0,
    armored: type === 'heavy',
    regrabCooldown: 0,
    seesPlayer: false,
  };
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
  type: EnemyType | 'player',
): Corpse {
  const c: Corpse = { id: world.newId(), x, y, angle, type, age: 0, noticed: false };
  world.corpses.push(c);
  return c;
}
