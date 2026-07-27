/**
 * プレイヤー更新。入力 → 行動 → 移動の順に処理する。
 *
 * 連続性の作り方（企画書 4 章・10 章）：
 *   専用の連携仕様は作らず、すべての行動を短い共通硬直で繋ぐ。
 *   硬直の後半（T.recovery.cancelAfter を超えた分）は次の入力で
 *   キャンセルできるので、入力を続けている限り行動が途切れない。
 */

import { T } from '../config/tuning';
import { getWeapon, isGun } from '../config/weapons';
import { damp } from '../core/math';
import type { Input } from '../core/input';
import { moveCircle } from '../world/collision';
import type { World } from '../world/world';
import { canAct, startRecovery } from './damage';
import { doDoorKick, doMeleeSwing, doThrow } from './actions';
import { doDeflect, doDisarm, doFinish, doGrab, doRelease, doStrike, updateShield } from './gunfu';
import { resolveAttack, resolveInteract, resolveSpace } from './interact';
import { startReload, tryFire, updateShooter } from './shooting';
import { emitSound } from './sound';
import { createPickup } from '../entities/factory';

export function updatePlayer(world: World, input: Input, dt: number, aimX: number, aimY: number): void {
  const p = world.player;

  if (!p.alive) {
    p.deathTimer += dt;
    return;
  }

  // ---- 照準 ----
  p.angle = Math.atan2(aimY - p.y, aimX - p.x);

  // ---- タイマー ----
  updateShooter(p, dt);
  if (p.recovery > 0) p.recovery = Math.max(0, p.recovery - dt);
  if (p.recovery === 0) p.action = 'none';
  if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - dt);
  if (p.suitBreakTimer > 0) {
    p.suitBreakTimer -= dt;
    if (p.suitBreakTimer <= 0) {
      p.suitBreakTimer = 0;
      // 崩れたスーツは「再度構えられる」だけで、耐久は戻らない
      p.suitBroken = false;
      p.suitIntegrity = Math.max(p.suitIntegrity, 1);
    }
  }

  updateShield(world, dt);

  // ---- 防弾スーツガード（右クリック押しっぱなし） ----
  const wantGuard = input.isDown('guard') && !p.suitBroken && p.suitIntegrity > 0 && p.shieldId === 0;
  if (wantGuard) {
    if (!p.guarding) p.guardRaise = 0;
    p.guarding = true;
    p.guardRaise += dt;
  } else {
    p.guarding = false;
    p.guardRaise = 0;
  }

  const free = canAct(world);

  // ---- 攻撃（左クリック） ----
  const attackDef = getWeapon(p.weapon.id);
  const autoFire = isGun(attackDef) && attackDef.auto && input.isDown('attack');
  if (free && (input.wasPressed('attack') || autoFire)) {
    const intent = resolveAttack(world);
    switch (intent.kind) {
      case 'finish':
        doFinish(world, intent.enemy);
        break;
      case 'meleeSwing':
        doMeleeSwing(world);
        break;
      case 'deflect':
        doDeflect(world, intent.enemy);
        break;
      case 'shoot':
        if (!tryFire(world, p, true) && p.weapon.ammo <= 0) {
          startReload(p);
        }
        break;
      case 'dryFire':
        // 弾切れなら自動でリロードを始める。予備がなければ「投げるしかない」
        if (!startReload(p)) {
          world.events.emitFx('impact', p.x, p.y, p.angle, 0.2);
        }
        break;
      case 'strike':
        doStrike(world, intent.enemy);
        break;
      case 'none':
        break;
    }
  }

  // ---- E: 拾う / 奪う / 掴む ----
  if (free && input.wasPressed('interact')) {
    const intent = resolveInteract(world);
    switch (intent.kind) {
      case 'disarm':
        doDisarm(world, intent.enemy);
        break;
      case 'pickup':
        pickUp(world, intent.pickup.id);
        break;
      case 'grab':
        doGrab(world, intent.enemy);
        break;
      case 'release':
        doRelease(world, false);
        break;
      case 'none':
        break;
    }
  }

  // ---- F: 投擲 ----
  if (free && input.wasPressed('throw')) {
    doThrow(world);
  }

  // ---- R: リロード ----
  if (free && input.wasPressed('reload')) {
    startReload(p);
  }

  // ---- Space: ドアキック / ダッシュ ----
  if (free && input.wasPressed('dash')) {
    const intent = resolveSpace(world);
    if (intent.kind === 'doorKick') {
      doDoorKick(world, intent.door);
    } else if (p.dashCooldown <= 0) {
      const mv = input.moveVector();
      const dx = mv.x !== 0 || mv.y !== 0 ? mv.x : Math.cos(p.angle);
      const dy = mv.x !== 0 || mv.y !== 0 ? mv.y : Math.sin(p.angle);
      p.dashDirX = dx;
      p.dashDirY = dy;
      p.dashTimer = T.player.dashDuration;
      p.dashCooldown = T.player.dashCooldown;
    }
  }

  // ---- 移動 ----
  moveStep(world, input, dt);
}

function moveStep(world: World, input: Input, dt: number): void {
  const p = world.player;

  let speed = T.player.speed;
  if (p.guarding) speed *= T.player.guardSpeedMul;
  if (p.shieldId !== 0) speed *= T.humanShield.moveSpeedMul;
  // 硬直中は動けるが遅い（完全停止させるとテンポが死ぬ）
  if (p.recovery > 0) speed *= 0.55;

  let tx: number;
  let ty: number;
  if (p.dashTimer > 0) {
    tx = p.dashDirX * T.player.dashSpeed;
    ty = p.dashDirY * T.player.dashSpeed;
  } else {
    const mv = input.moveVector();
    tx = mv.x * speed;
    ty = mv.y * speed;
  }

  p.vx = damp(p.vx, tx, T.player.accelSmoothing, dt);
  p.vy = damp(p.vy, ty, T.player.accelSmoothing, dt);

  const res = moveCircle(p.x, p.y, p.radius, p.vx * dt, p.vy * dt, world.moveBlockers);
  p.x = res.x;
  p.y = res.y;
  if (res.hitX) p.vx = 0;
  if (res.hitY) p.vy = 0;

  // ダッシュ中だけ足音が鳴る（＝速さと引き換えに位置がばれる）
  if (p.dashTimer > 0) {
    p.footstepTimer -= dt;
    if (p.footstepTimer <= 0) {
      p.footstepTimer = T.sound.footstepInterval;
      emitSound(world, 'footstep', p.x, p.y, T.sound.footstepRadius, p.id, true);
    }
  } else {
    p.footstepTimer = 0;
  }
}

/** 床の武器を拾う。持っていた武器はその場に落とす */
export function pickUp(world: World, pickupId: number): void {
  const p = world.player;
  const pk = world.pickups.find((q) => q.id === pickupId);
  if (!pk || !pk.alive) return;

  const incoming = pk.weapon;
  const cur = getWeapon(p.weapon.id);
  const inc = getWeapon(incoming.id);

  // 同じ武器を拾ったら弾を合流させる（テンポを止めずに補給する）
  if (cur.id === inc.id && isGun(cur)) {
    p.weapon.spareMags += incoming.spareMags;
    if (incoming.ammo > 0) p.weapon.spareMags += 1;
    pk.alive = false;
  } else {
    if (cur.category !== 'fists') {
      createPickup(world, p.x, p.y, { ...p.weapon }, p.angle, 0.25);
    }
    p.weapon = { ...incoming };
    p.reloadTimer = 0;
    p.fireCooldown = 0.08;
    pk.alive = false;
  }

  emitSound(world, 'weapondrop', p.x, p.y, 80, p.id, true);
  startRecovery(world, T.recovery.pickup, 'pickup');

  let w = 0;
  for (let i = 0; i < world.pickups.length; i++) {
    const q = world.pickups[i];
    if (q.alive) world.pickups[w++] = q;
  }
  world.pickups.length = w;
}

/** 落ちている武器のタイマー更新 */
export function updatePickups(world: World, dt: number): void {
  for (const pk of world.pickups) {
    if (pk.settleTimer > 0) pk.settleTimer = Math.max(0, pk.settleTimer - dt);
  }
}
