/**
 * プレイヤー更新。入力 → 行動 → 移動の順に処理する。
 *
 * ボタンの割り当て（Hotline Miami の操作系に合わせてある）：
 *   左クリック      殴る / 振る / 撃つ / 銃口逸らし
 *   右クリック      奪う / 拾う / 投げる
 *   右クリック長押し 落とす
 *   Space          フィニッシュ / 人間盾
 *   Shift          見渡す
 *   Q（長押し）     防弾スーツガード ← 企画書の John Wick 要素。追加分
 *   E              リロード          ← 同上
 *   R              リスタート
 *   Esc            ポーズ
 *
 * ドアキックには専用キーを割り当てず、閉じたドアへ歩いてぶつかると発動する。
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
import { doorRect } from '../world/world';
import type { World } from '../world/world';
import { canAct, startRecovery } from './damage';
import { doDoorKick, doMeleeSwing, doThrow } from './actions';
import {
  cancelFinish,
  doDeflect,
  doDisarm,
  doGrab,
  doInterrogate,
  doRelease,
  doStrike,
  finishPunch,
  startFinish,
  updateFinisher,
  updateShield,
} from './gunfu';
import { nearestClosedDoorWithin, resolveAction, resolveAttack, resolveInteract } from './interact';
import { startReload, tryFire, updateShooter } from './shooting';
import { emitSound } from './sound';
import { createCorpse, createPickup } from '../entities/factory';
import type { Actor } from '../world/types';

export function updatePlayer(
  world: World,
  input: Input,
  dt: number,
  aimX: number,
  aimY: number,
): void {
  const p = world.player;

  if (!p.alive) {
    p.deathTimer += dt;
    cancelFinish(world);
    return;
  }

  // ---- 照準はカーソルの位置を向く ----
  const dx = aimX - p.x;
  const dy = aimY - p.y;
  if (Math.hypot(dx, dy) > 1e-3) p.angle = Math.atan2(dy, dx);

  // ---- タイマー ----
  updateShooter(p, dt);
  if (p.recovery > 0) p.recovery = Math.max(0, p.recovery - dt);
  if (p.recovery === 0) p.action = 'none';
  if (p.doorKickCooldown > 0) p.doorKickCooldown = Math.max(0, p.doorKickCooldown - dt);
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

  // ---- とどめの進行 ----
  // 動きも入力も全部これに持っていかれる。終わるまで下は何も走らない。
  // 唯一通すのが左クリックで、素手のとどめはこれを連打して殴り切る
  updateFinisher(world, dt);
  if (p.finishId !== 0) {
    if (input.wasPressed('attack')) finishPunch(world);
    return;
  }

  // ---- 防弾スーツガード（Q 長押し）----
  // スーツを剥がされた場面では構えそのものが出せない
  const wantGuard =
    !p.noSuit &&
    input.isDown('guard') &&
    !p.suitBroken &&
    p.suitIntegrity > 0 &&
    p.shieldId === 0;
  if (wantGuard) {
    if (!p.guarding) p.guardRaise = 0;
    p.guarding = true;
    p.guardRaise += dt;
  } else {
    p.guarding = false;
    p.guardRaise = 0;
  }

  const free = canAct(world);

  // ---- 左クリック：攻撃 ----
  const attackDef = getWeapon(p.weapon.id);
  const autoFire = isGun(attackDef) && attackDef.auto && input.isDown('attack');
  if (free && (input.wasPressed('attack') || autoFire)) {
    const intent = resolveAttack(world);
    switch (intent.kind) {
      case 'talk':
        // 会話の再生は Game に任せる。ここでは「どの会話か」だけ決める。
        // 話しかけて何も起きないと壊れて見えるので、必ず force で再生する
        intent.actor.talked = true;
        world.pendingDialogue = { id: intent.actor.tag || intent.actor.who, force: true };
        break;
      case 'meleeSwing':
        doMeleeSwing(world);
        break;
      case 'deflect':
        doDeflect(world, intent.enemy);
        break;
      case 'shoot':
        if (!tryFire(world, p, true) && p.weapon.ammo <= 0) startReload(p);
        break;
      case 'dryFire':
        // 弾切れなら自動でリロードを始める。予備がなければ「投げるしかない」
        if (!startReload(p)) world.events.emitFx('impact', p.x, p.y, p.angle, 0.2);
        break;
      case 'strike':
        doStrike(world, intent.enemy);
        break;
      case 'none':
        break;
    }
  }

  // ---- 右クリック：奪う / 拾う / 投げる、長押しで落とす ----
  updateInteractButton(world, input, dt, free);

  // ---- Space：フィニッシュ / 人間盾 ----
  if (free && input.wasPressed('action')) {
    const intent = resolveAction(world);
    switch (intent.kind) {
      case 'finish':
        startFinish(world, intent.enemy);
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
    // 押さえ込みに入ったら、その瞬間から動かない。
    // このフレームだけ移動を通すと、始めた位置が 1 フレームぶんずれる
    if (p.finishId !== 0) return;
  }

  // ---- E：リロード ----
  if (free && input.wasPressed('reload')) startReload(p);

  // ---- 1 / 2：武器の持ち替え ----
  if (input.wasPressed('slot1')) selectSlot(world, 0);
  if (input.wasPressed('slot2')) selectSlot(world, 1);

  // ---- 移動 ----
  moveStep(world, input, dt);
}

/**
 * 武器の持ち替え。
 *
 * 二枠あるので「拾う＝今の武器を捨てる」ではなくなる。
 * 弾切れの拳銃を腰に回したまま散弾銃を撃ち、撃ち尽くしたら
 * 拳銃に戻して距離を取る、という組み立てがここで成立する。
 *
 * 硬直は短く入れる。無料で切り替えられると、
 * 常に最適な一丁を持っているのと変わらなくなる。
 */
export function selectSlot(world: World, slot: 0 | 1): void {
  const p = world.player;
  if (!p.alive || p.slot === slot) return;
  if (p.finishId !== 0 || p.shieldId !== 0) return;

  const tmp = p.weapon;
  p.weapon = p.stowed;
  p.stowed = tmp;
  p.slot = slot;
  p.reloadTimer = 0;
  p.fireCooldown = Math.max(p.fireCooldown, T.player.swapTime);
  emitSound(world, 'weapondrop', p.x, p.y, 45, p.id, true);
  startRecovery(world, T.player.swapTime, 'pickup');
}

/**
 * 右クリックはタップと長押しで別の行動になる。
 *
 * 奪取と拾得は押した瞬間に確定させる（窓が短く、遅延すると取り逃す）。
 * 投げる／落とすの分岐だけは押し続けた時間を見る必要があるため、
 * 投擲は離した時に成立する。
 */
function updateInteractButton(world: World, input: Input, dt: number, free: boolean): void {
  const p = world.player;

  if (input.wasPressed('interact')) {
    p.interactHeld = 0;
    p.interactConsumed = false;

    if (free) {
      const intent = resolveInteract(world);
      if (intent.kind === 'interrogate') {
        doInterrogate(world, intent.enemy);
        p.interactConsumed = true;
      } else if (intent.kind === 'disarm') {
        doDisarm(world, intent.enemy);
        p.interactConsumed = true;
      } else if (intent.kind === 'pickup') {
        pickUp(world, intent.pickup.id);
        p.interactConsumed = true;
      } else if (intent.kind === 'none') {
        p.interactConsumed = true;
      }
    } else {
      p.interactConsumed = true;
    }
  }

  if (input.isDown('interact')) {
    p.interactHeld += dt;
    if (!p.interactConsumed && p.interactHeld >= T.player.dropHoldTime) {
      dropWeapon(world);
      p.interactConsumed = true;
    }
  }

  if (input.wasReleased('interact')) {
    if (!p.interactConsumed && free) doThrow(world);
    p.interactConsumed = true;
    p.interactHeld = 0;
  }
}

/** 武器をその場に置く。投げずに持ち替えたい時に使う */
export function dropWeapon(world: World): void {
  const p = world.player;
  const def = getWeapon(p.weapon.id);
  if (def.category === 'fists') return;

  createPickup(
    world,
    p.x + Math.cos(p.angle) * 10,
    p.y + Math.sin(p.angle) * 10,
    { ...p.weapon },
    p.angle,
    0.25,
  );
  p.weapon = { id: 'fists', ammo: 0, spareMags: 0 };
  p.reloadTimer = 0;
  p.fireCooldown = 0;
  emitSound(world, 'weapondrop', p.x, p.y, 100, p.id, true);
  startRecovery(world, T.recovery.pickup, 'pickup');
}

function moveStep(world: World, input: Input, dt: number): void {
  const p = world.player;

  let speed = T.player.speed;
  if (p.guarding) speed *= T.player.guardSpeedMul;
  if (p.shieldId !== 0) speed *= T.humanShield.moveSpeedMul;
  // 硬直中は動けるが遅い（完全停止させるとテンポが死ぬ）
  if (p.recovery > 0) speed *= 0.55;
  // 負傷。走れないので、正面から撃ち合う戦い方が成立しなくなる
  if (p.wounded) speed *= T.player.woundedSpeedMul;

  const mv = input.moveVector();
  const tx = mv.x * speed;
  const ty = mv.y * speed;

  p.vx = damp(p.vx, tx, T.player.accelSmoothing, dt);
  p.vy = damp(p.vy, ty, T.player.accelSmoothing, dt);

  // 閉じたドアへ歩いてぶつかると蹴り開ける（専用キーを持たない）。
  //
  // 判定はドアの中心ではなく「ドアの最寄りの点」へ向かっているかで見る。
  // 中心で見ると、ドアの端に体当たりした時に向きが横向き扱いになり、
  // 押しているのに開かないという状態が起きる。
  if (p.doorKickCooldown <= 0 && (mv.x !== 0 || mv.y !== 0)) {
    const d = nearestClosedDoorWithin(world, p.radius + T.door.kickRange);
    if (d) {
      const r = doorRect(d);
      const nx = Math.max(r.x, Math.min(p.x, r.x + r.w));
      const ny = Math.max(r.y, Math.min(p.y, r.y + r.h));
      const dx = nx - p.x;
      const dy = ny - p.y;
      const len = Math.hypot(dx, dy);
      // 真横に歩いているだけでは開かない程度に留める
      const facing = len < 1e-4 ? 1 : (mv.x * dx + mv.y * dy) / len;
      if (facing > T.door.kickFacing) {
        doDoorKick(world, d);
        p.doorKickCooldown = T.door.kickCooldown;
      }
    }
  }

  const res = moveCircle(p.x, p.y, p.radius, p.vx * dt, p.vy * dt, world.moveBlockers);
  p.x = res.x;
  p.y = res.y;
  if (res.hitX) p.vx = 0;
  if (res.hitY) p.vy = 0;
}

/**
 * 床の武器を拾う。
 *
 * 枠が二つあるので、空いていれば何も捨てずに済む。
 * 両手が塞がっている時だけ、今持っている方を落として持ち替える
 * （腰に回している方は落とさない。意図せず失うのを避けるため）。
 */
export function pickUp(world: World, pickupId: number): void {
  const p = world.player;
  const pk = world.pickups.find((q) => q.id === pickupId);
  if (!pk || !pk.alive) return;

  const incoming = pk.weapon;
  const cur = getWeapon(p.weapon.id);
  const stow = getWeapon(p.stowed.id);
  const inc = getWeapon(incoming.id);

  // 同じ武器を拾ったら弾を合流させる（テンポを止めずに補給する）
  if (cur.id === inc.id && isGun(cur)) {
    p.weapon.spareMags += incoming.spareMags;
    if (incoming.ammo > 0) p.weapon.spareMags += 1;
    pk.alive = false;
  } else if (stow.id === inc.id && isGun(stow)) {
    p.stowed.spareMags += incoming.spareMags;
    if (incoming.ammo > 0) p.stowed.spareMags += 1;
    pk.alive = false;
  } else if (cur.category === 'fists') {
    // 手が空いている
    p.weapon = { ...incoming };
    p.reloadTimer = 0;
    p.fireCooldown = 0.08;
    pk.alive = false;
  } else if (stow.category === 'fists') {
    // もう一枠が空いている。今の一丁を腰へ回し、拾った方を手に取る
    p.stowed = p.weapon;
    p.slot = p.slot === 0 ? 1 : 0;
    p.weapon = { ...incoming };
    p.reloadTimer = 0;
    p.fireCooldown = 0.08;
    pk.alive = false;
  } else {
    // 両方塞がっている。手の方だけ落とす
    createPickup(world, p.x, p.y, { ...p.weapon }, p.angle, 0.25);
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

/** 金貨の半径。踏むだけで拾える距離 */
const COIN_RANGE = 20;

/**
 * 金貨は歩いて踏むだけで拾える。
 * 拾うのにボタンを要求すると、戦闘中に拾えなくなって
 * 「戦いながら集める」という遊びが消える。
 */
export function updateCoins(world: World, dt: number): void {
  const p = world.player;
  let alive = 0;
  for (const c of world.coins) {
    if (!c.alive) {
      c.pickTimer += dt;
      continue;
    }
    if (p.alive && dist2sq(p.x, p.y, c.x, c.y) <= COIN_RANGE * COIN_RANGE) {
      c.alive = false;
      c.pickTimer = 0;
      world.coinsPicked += c.n;
      world.events.emitFx('coin', c.x, c.y, 0, 1);
      emitSound(world, 'weapondrop', c.x, c.y, 40, p.id, true);
      continue;
    }
    alive++;
  }
  void alive;
}

function dist2sq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/**
 * 会話や案内のために立っている人物の更新。
 *
 *   犬       … プレイヤーについてくる
 *   民間人   … 銃声が上がると悲鳴を上げて逃げる
 *   その他   … 立っているだけ
 */
export function updateActors(world: World, dt: number): void {
  const p = world.player;

  // 誰かが撃った / 敵が戦闘状態に入った。この場は既に「そういう場」になっている
  let alarm = world.playerFired;
  if (!alarm) {
    for (const e of world.enemies) {
      if (e.alive && e.state === 'combat') {
        alarm = true;
        break;
      }
    }
  }

  for (const a of world.actors) {
    if (!a.alive) continue;

    // 台本による移動（cutscene）
    if (a.moveDur > 0) {
      a.moveT = Math.min(a.moveDur, a.moveT + dt);
      const t = a.moveT / a.moveDur;
      // なめらかに止まる
      const e = t * t * (3 - 2 * t);
      const nx = a.fromX + (a.toX - a.fromX) * e;
      const ny = a.fromY + (a.toY - a.fromY) * e;
      if (Math.hypot(nx - a.x, ny - a.y) > 0.01) a.angle = Math.atan2(ny - a.y, nx - a.x);
      a.x = nx;
      a.y = ny;
      if (a.moveT >= a.moveDur) a.moveDur = 0;
      continue;
    }

    // 犬。少し離れると追いつき、近ければこちらを見る
    if (a.follow && p.alive) {
      const dx = p.x - a.x;
      const dy = p.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 34) {
        const s = Math.min(T.player.speed * 0.92, (d - 30) * 5);
        const res = moveCircle(a.x, a.y, 7, (dx / d) * s * dt, (dy / d) * s * dt, world.moveBlockers);
        a.x = res.x;
        a.y = res.y;
        a.angle = Math.atan2(dy, dx);
      } else if (d > 1) {
        a.angle = Math.atan2(dy, dx);
      }
      continue;
    }

    // ---- 巻き込まれる側 ----
    if (!a.civilian) continue;

    if (alarm && a.panic <= 0) {
      // 逃げる向きは一度だけ決める。毎フレーム選び直すと震えるだけになる
      a.panic = 8;
      a.talk = false;
      const away = Math.atan2(a.y - p.y, a.x - p.x);
      a.fleeAngle = away + world.rng.spread(0.7);
      world.events.emitFx('impact', a.x, a.y - 12, -Math.PI / 2, 0.3);
    }

    if (a.panic > 0) {
      a.panic -= dt;
      const s = T.player.speed * 0.82;
      // 壁に当たったら向きを変える。角で震え続けるのを避ける
      const res = moveCircle(
        a.x,
        a.y,
        8,
        Math.cos(a.fleeAngle) * s * dt,
        Math.sin(a.fleeAngle) * s * dt,
        world.moveBlockers,
      );
      if (res.hitX || res.hitY) a.fleeAngle += world.rng.range(1.2, 2.4);
      a.x = res.x;
      a.y = res.y;
      a.angle = a.fleeAngle;
    }
  }
}

/**
 * 巻き込まれた民間人を殺す。
 *
 * スコアは入らない。コンボも繋がらない。
 * それでも死体は残り、血だまりも残る。
 */
export function killActor(
  world: World,
  a: Actor,
  impactAngle: number,
  woundX?: number,
  woundY?: number,
): void {
  if (!a.alive) return;
  a.alive = false;
  createCorpse(world, a.x, a.y, impactAngle, a.who === 'daisy' || a.who === 'dog' ? 'dog' : 'civilian');
  // 血は当たった点から。客だからといって綺麗に死ぬわけではない
  world.events.emitFx('blood', woundX ?? a.x, woundY ?? a.y, impactAngle, 1.0);
  world.events.emitFx('gore', woundX ?? a.x, woundY ?? a.y, impactAngle, 0.3);
  emitSound(world, 'bodyfall', a.x, a.y, 95, a.id, false);
}
