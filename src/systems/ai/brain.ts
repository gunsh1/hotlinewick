/**
 * 敵の判断と行動。
 *
 * 企画書 5 章の通り、個々の AI は意図的に複雑化しない。
 *   巡回 → 音を察知 → 調査 → プレイヤー発見 → 攻撃・追跡
 * という一本道の状態機械にとどめ、面白さは
 * 「音の伝播と仲間への伝達によって複数体が同時に動くこと」から出す。
 *
 * 経路探索は持たない。代わりに短いレイで前方の空きを調べる簡易ステアリングで、
 * 壁の角に引っかかり続けることだけを防ぐ。
 */

import { T } from '../../config/tuning';
import { getDifficulty } from '../../config/difficulty';
import { getWeapon, isGun } from '../../config/weapons';
import { dist2, normAngle, rotateToward } from '../../core/math';
import { lineOfSight, moveCircle, raycastRects } from '../../world/collision';
import type { Enemy, EnemyType } from '../../world/types';
import type { World } from '../../world/world';
import { canShoot, needsReload, startReload, tryFire, updateShooter } from '../shooting';
import { CHEATS } from '../../dev/cheats';
import { beginNavFrame, navigate } from './navgrid';
import { killPlayer, canGuardAbsorb } from '../damage';
import { canSeePlayer, checkCorpses, friendInLineOfFire, processSounds } from './senses';
import { shout } from './alert';

interface TypeParams {
  /** 戦闘中に保とうとする距離 */
  preferred: number;
  /** これより近いと下がる */
  tooClose: number;
  speedMul: number;
  /** 突っ込む（近接敵） */
  charges: boolean;
}

function paramsFor(type: EnemyType): TypeParams {
  switch (type) {
    case 'melee':
      return { preferred: 0, tooClose: 0, speedMul: T.enemy.meleeChargeMul, charges: true };
    case 'shotgun':
      return { preferred: 105, tooClose: 45, speedMul: 1.05, charges: false };
    case 'rifle':
      // 最も遠いが、それでも画面の縦半分（180）に収まる範囲に留める
      return { preferred: 250, tooClose: 175, speedMul: 0.9, charges: false };
    case 'smg':
      return { preferred: 155, tooClose: 85, speedMul: 1.0, charges: false };
    case 'heavy':
      // 装甲があるので前に出てくる。速度は遅い
      return { preferred: 120, tooClose: 0, speedMul: T.enemy.heavySpeedMul, charges: false };
    case 'pistol':
    default:
      return {
        preferred: T.enemy.preferredRange,
        tooClose: T.enemy.tooCloseRange,
        speedMul: 1.0,
        charges: false,
      };
  }
}

export function updateEnemies(world: World, dt: number): void {
  // 配置と地形だけを見たい時のために、AI ごと止められるようにしてある
  if (CHEATS.freezeAi) return;
  // 経路探索の予算をこのフレームぶん戻す
  beginNavFrame();
  for (const e of world.enemies) {
    if (!e.alive) continue;
    updateEnemy(world, e, dt);
  }
}

function updateEnemy(world: World, e: Enemy, dt: number): void {
  const p = world.player;

  // ---- タイマー ----
  e.stateTime += dt;
  e.lastKnownAge += dt;
  if (e.shoutCooldown > 0) e.shoutCooldown -= dt;
  if (e.regrabCooldown > 0) e.regrabCooldown -= dt;
  if (e.alertPop > 0) e.alertPop -= dt;
  updateShooter(e, dt);

  // ---- 掴まれている ----
  if (e.state === 'grabbed') {
    e.seesPlayer = false;
    return;
  }

  // ---- 転倒中 ----
  if (e.knockdownTimer > 0) {
    e.knockdownTimer -= dt;
    slide(world, e, dt, 5.5);
    e.seesPlayer = false;
    if (e.knockdownTimer <= 0) {
      e.knockdownTimer = 0;
      // 起き上がり際は短く隙が残る
      e.stunTimer = 0.35;
      e.state = 'stunned';
      e.stateTime = 0;
      if (p.alive) {
        e.hasTarget = true;
        e.lastKnownX = p.x;
        e.lastKnownY = p.y;
        e.lastKnownAge = 0;
      }
    }
    return;
  }

  // ---- 怯み中 ----
  if (e.stunTimer > 0) {
    e.stunTimer -= dt;
    e.attackWindup = 0;
    slide(world, e, dt, 9);
    e.seesPlayer = false;
    if (e.stunTimer <= 0) {
      e.stunTimer = 0;
      e.state = e.hasTarget ? 'combat' : 'investigate';
      e.stateTime = 0;
    }
    return;
  }

  // ---- 知覚 ----
  const sawBefore = e.seesPlayer;
  const sees = canSeePlayer(world, e);
  e.seesPlayer = sees;

  if (sees) {
    e.hasTarget = true;
    e.lastKnownX = p.x;
    e.lastKnownY = p.y;
    e.lastKnownAge = 0;
    if (e.state !== 'combat') {
      e.state = 'combat';
      e.stateTime = 0;
      // 上書きではなく長い方を残す。開幕の猶予をここで潰すと、
      // 「最初から見えていた敵」だけが猶予なしで撃ってくることになる
      e.reactionTimer = Math.max(
        e.reactionTimer,
        T.enemy.reactionTime * getDifficulty().reactionMul,
      );
      // 気づかれた瞬間を頭上に出す。反応時間ぶんの猶予があることを
      // 画で伝えないと、撃たれてから初めて見つかったと分かることになる
      e.alertPop = 0.6;
    } else if (!sawBefore) {
      // 既に交戦中の敵が、見失っていた相手をもう一度捉えた。
      //
      // 上の分岐は戦闘状態に入る瞬間にしか通らないので、
      // ここを入れないと物陰から出た瞬間に 0 フレームで撃たれる。
      // 「見えた」と「撃った」が同じフレームだと、避ける余地がどこにも無い
      e.reactionTimer = Math.max(
        e.reactionTimer,
        T.enemy.reacquireTime * getDifficulty().reactionMul,
      );
      e.alertPop = Math.max(e.alertPop, 0.3);
    }
    // 見つけた瞬間に叫ぶ。これが連鎖の起点になる
    shout(world, e);
  } else {
    processSounds(world, e);
    checkCorpses(world, e);
  }

  // ---- リロード判断 ----
  if (needsReload(e)) startReload(e);

  // ---- 状態ごとの行動 ----
  switch (e.state) {
    case 'combat':
      combat(world, e, dt, sees);
      break;
    case 'investigate':
      investigate(world, e, dt);
      break;
    case 'search':
      search(world, e, dt);
      break;
    case 'return':
      returnHome(world, e, dt);
      break;
    case 'patrol':
      patrol(world, e, dt);
      break;
    case 'idle':
    default:
      idle(world, e, dt);
      break;
  }
}

// ---------------------------------------------------------------- 状態

function combat(world: World, e: Enemy, dt: number, sees: boolean): void {
  const p = world.player;
  const pr = paramsFor(e.type);

  if (!p.alive) {
    // 相手が死んだら持ち場へ帰る。倒れた場所に集まったまま固まらない
    e.state = 'return';
    e.stateTime = 0;
    e.hasTarget = false;
    return;
  }

  const tx = sees ? p.x : e.lastKnownX;
  const ty = sees ? p.y : e.lastKnownY;

  faceToward(e, tx, ty, dt);

  if (e.reactionTimer > 0) e.reactionTimer -= dt;

  const d = Math.sqrt(dist2(e.x, e.y, p.x, p.y));
  const def = getWeapon(e.weapon.id);

  if (pr.charges || !isGun(def)) {
    // 近接：とにかく突っ込んで振る
    meleeAttack(world, e, dt, d);
    if (e.attackWindup <= 0) {
      moveToward(world, e, tx, ty, T.enemy.combatSpeed * pr.speedMul, dt);
    }
  } else {
    // 射撃：間合いを取りつつ撃つ
    if (d < pr.tooClose) {
      moveToward(world, e, e.x * 2 - p.x, e.y * 2 - p.y, T.enemy.combatSpeed * pr.speedMul, dt);
    } else if (d > pr.preferred * 1.25 || !sees) {
      moveToward(world, e, tx, ty, T.enemy.combatSpeed * pr.speedMul, dt);
    } else {
      strafe(world, e, dt, pr.speedMul);
    }

    if (
      sees &&
      e.reactionTimer <= 0 &&
      canShoot(e) &&
      e.burstPause <= 0 &&
      !friendInLineOfFire(world, e, p.x, p.y)
    ) {
      // 十分に狙いが定まってから撃つ（振り向きざまの即撃ちを避ける）
      const aimErr = Math.abs(normAngle(Math.atan2(p.y - e.y, p.x - e.x) - e.angle));
      if (aimErr < 0.28) {
        if (e.burstLeft <= 0) {
          e.burstLeft = def.auto
            ? world.rng.int(T.enemy.burstMin, T.enemy.burstMax)
            : 1;
        }
        tryFire(world, e, false);
        e.burstLeft--;
        if (e.burstLeft <= 0) {
          e.burstPause = world.rng.range(T.enemy.burstPauseMin, T.enemy.burstPauseMax);
        }
      }
    }
  }

  if (e.burstPause > 0) e.burstPause -= dt;

  // 見失った
  if (!sees && e.lastKnownAge > T.enemy.loseSightTime) {
    e.state = 'search';
    e.stateTime = 0;
    e.investigateX = e.lastKnownX;
    e.investigateY = e.lastKnownY;
  }
}

function meleeAttack(world: World, e: Enemy, dt: number, d: number): void {
  const p = world.player;

  if (e.attackWindup > 0) {
    e.attackWindup -= dt;
    if (e.attackWindup <= 0) {
      e.attackWindup = 0;
      // 振り抜き。近接攻撃はスーツを無視する
      // （＝ガードしたまま突っ込む戦法への回答が近接敵になる）
      const nd = Math.sqrt(dist2(e.x, e.y, p.x, p.y));
      const facing = Math.abs(normAngle(Math.atan2(p.y - e.y, p.x - e.x) - e.angle));
      if (p.alive && nd <= T.enemy.meleeReach + p.radius && facing < 1.0) {
        killPlayer(world, Math.atan2(p.y - e.y, p.x - e.x));
      }
      world.events.emitFx(
        'impact',
        e.x + Math.cos(e.angle) * 22,
        e.y + Math.sin(e.angle) * 22,
        e.angle,
        0.6,
      );
      e.fireCooldown = T.enemy.meleeSwingInterval;
    }
    return;
  }

  if (d <= T.enemy.meleeReach + p.radius && e.fireCooldown <= 0 && e.reactionTimer <= 0) {
    e.attackWindup = T.enemy.meleeWindup;
    world.events.emitFx('disarm', e.x, e.y, e.angle, 0.4);
  }
}

function investigate(world: World, e: Enemy, dt: number): void {
  faceToward(e, e.investigateX, e.investigateY, dt);
  moveToward(world, e, e.investigateX, e.investigateY, T.enemy.investigateSpeed, dt);

  if (dist2(e.x, e.y, e.investigateX, e.investigateY) < T.enemy.arriveDist ** 2) {
    e.state = 'search';
    e.stateTime = 0;
  }
  // いつまでも辿り着けない場合の打ち切り
  if (e.stateTime > 8) {
    e.state = 'search';
    e.stateTime = 0;
  }
}

function search(world: World, e: Enemy, dt: number): void {
  // その場で周囲を見回す
  const sweep = Math.sin(e.stateTime * 2.2) * 1.5;
  e.angle = rotateToward(e.angle, e.homeAngle + sweep, T.enemy.turnSpeed * dt * 0.5);
  decel(e, dt);
  moveCircleEnemy(world, e, dt);

  if (e.stateTime > T.enemy.searchTime) {
    // 諦める。ここでこちらのことを忘れる
    e.hasTarget = false;
    e.lastKnownAge = 999;
    e.state = e.patrol.length > 0 ? 'patrol' : 'return';
    e.stateTime = 0;
  }
}

/**
 * 諦めて持ち場へ帰る。
 *
 * 帰るという行動があること自体が仕掛けになっている。
 * 音を鳴らして部屋から引っ張り出し、空いた側を通り抜ける ──
 * それが一度きりの技で終わらないのは、彼らが戻ってくるからで、
 * 逆に「戻る途中」という無防備な時間もそこで生まれる。
 *
 * 帰り道は経路探索に任せる。引っ張り出された先が別の部屋なら、
 * 壁を回り込んで帰る必要がある。
 */
function returnHome(world: World, e: Enemy, dt: number): void {
  const d2 = dist2(e.x, e.y, e.homeX, e.homeY);
  if (d2 < T.enemy.returnDist ** 2 || e.stateTime > 14) {
    e.state = e.patrol.length > 0 ? 'patrol' : 'idle';
    e.stateTime = 0;
    return;
  }
  faceToward(e, e.homeX, e.homeY, dt);
  moveToward(world, e, e.homeX, e.homeY, T.enemy.returnSpeed, dt);
}

function patrol(world: World, e: Enemy, dt: number): void {
  if (e.patrol.length === 0) {
    e.state = 'idle';
    return;
  }
  if (e.waitTimer > 0) {
    e.waitTimer -= dt;
    decel(e, dt);
    moveCircleEnemy(world, e, dt);
    return;
  }

  const wp = e.patrol[e.patrolIndex % e.patrol.length];
  faceToward(e, wp.x, wp.y, dt);
  moveToward(world, e, wp.x, wp.y, T.enemy.patrolSpeed, dt);

  if (dist2(e.x, e.y, wp.x, wp.y) < T.enemy.arriveDist ** 2) {
    e.patrolIndex = (e.patrolIndex + 1) % e.patrol.length;
    e.waitTimer = 0.6;
  }
}

function idle(world: World, e: Enemy, dt: number): void {
  e.angle = rotateToward(e.angle, e.homeAngle, T.enemy.turnSpeed * dt * 0.4);
  decel(e, dt);
  moveCircleEnemy(world, e, dt);
}

// ---------------------------------------------------------------- 移動

function faceToward(e: Enemy, tx: number, ty: number, dt: number): void {
  const want = Math.atan2(ty - e.y, tx - e.x);
  e.angle = rotateToward(e.angle, want, T.enemy.turnSpeed * getDifficulty().turnSpeedMul * dt);
}

/**
 * 目標へ向かう。
 *
 * まず経路探索（[navgrid.ts](navgrid.ts)）に訊く。これで壁を回り込める。
 * 経路が取れなかった時だけ、従来の局所回避に落ちる ──
 * 探索が答えを返さない場合（予算切れ・完全に隔てられている）でも
 * 挙動が今より悪くならないようにするため。
 *
 * 方向は敵ごとに 0.12 秒ほど保持する。毎フレーム引き直すと、
 * 距離が同じセルの間で方向が振動して、その場で足踏みする。
 */
function moveToward(world: World, e: Enemy, tx: number, ty: number, speed: number, dt: number): void {
  const dx = tx - e.x;
  const dy = ty - e.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-4) {
    decel(e, dt);
    moveCircleEnemy(world, e, dt);
    return;
  }

  e.navTimer -= dt;
  const moved = dist2(e.navGoalX, e.navGoalY, tx, ty) > 40 * 40;
  if (e.navTimer <= 0 || moved) {
    // 敵ごとに少しずらして、全員が同じフレームに引き直すのを避ける
    e.navTimer = 0.12 + (e.id % 5) * 0.01;
    e.navGoalX = tx;
    e.navGoalY = ty;
    const a = navigate(world, e.x, e.y, tx, ty, e.radius);
    e.navAngle = a ?? avoidLocally(world, e, Math.atan2(dy, dx), d);
  }

  e.vx = Math.cos(e.navAngle) * speed;
  e.vy = Math.sin(e.navAngle) * speed;
  moveCircleEnemy(world, e, dt);
}

/**
 * 従来の局所回避。目標方向が塞がっていたら左右にずらす。
 * 遠回りはできないが、角で永久に止まることは防げる。
 */
function avoidLocally(world: World, e: Enemy, want: number, d: number): number {
  const probe = Math.min(46, d);
  const offsets = [0, 0.55, -0.55, 1.15, -1.15, 1.75, -1.75];
  for (const off of offsets) {
    const a = want + off;
    const clear = raycastRects(e.x, e.y, Math.cos(a), Math.sin(a), probe + e.radius, world.moveBlockers);
    if (clear === Infinity) return a;
  }
  return want;
}

/** 戦闘中の横移動。撃たれ続けないよう左右に揺れる */
function strafe(world: World, e: Enemy, dt: number, speedMul: number): void {
  const dir = Math.sin(world.time * 1.3 + e.id * 2.7) > 0 ? 1 : -1;
  const a = e.angle + (Math.PI / 2) * dir;
  const clear = raycastRects(e.x, e.y, Math.cos(a), Math.sin(a), 40, world.moveBlockers);
  if (clear === Infinity) {
    e.vx = Math.cos(a) * T.enemy.combatSpeed * 0.55 * speedMul;
    e.vy = Math.sin(a) * T.enemy.combatSpeed * 0.55 * speedMul;
  } else {
    decel(e, dt);
  }
  moveCircleEnemy(world, e, dt);
}

function decel(e: Enemy, dt: number): void {
  const k = Math.pow(0.0001, dt);
  e.vx *= k;
  e.vy *= k;
}

/** 転倒・怯み中の滑り */
function slide(world: World, e: Enemy, dt: number, friction: number): void {
  const k = Math.exp(-friction * dt);
  e.vx *= k;
  e.vy *= k;
  moveCircleEnemy(world, e, dt);
}

function moveCircleEnemy(world: World, e: Enemy, dt: number): void {
  const res = moveCircle(e.x, e.y, e.radius, e.vx * dt, e.vy * dt, world.moveBlockers);
  e.x = res.x;
  e.y = res.y;
  if (res.hitX) e.vx = 0;
  if (res.hitY) e.vy = 0;

  // 敵同士が重ならないよう軽く押し合う
  for (const o of world.enemies) {
    if (o === e || !o.alive || o.id === world.player.shieldId) continue;
    const dx = e.x - o.x;
    const dy = e.y - o.y;
    const min = e.radius + o.radius;
    const d2 = dx * dx + dy * dy;
    if (d2 >= min * min || d2 < 1e-6) continue;
    const d = Math.sqrt(d2);
    const push = (min - d) * 0.5;
    e.x += (dx / d) * push;
    e.y += (dy / d) * push;
  }
}

/** デバッグ表示が「なぜ撃たないか」を出せるようにする */
export function debugCombatReason(world: World, e: Enemy): string {
  if (!e.alive) return 'dead';
  if (e.state === 'grabbed') return 'grabbed';
  if (e.knockdownTimer > 0) return 'down';
  if (e.stunTimer > 0) return 'stun';
  if (e.reloadTimer > 0) return 'reload';
  if (e.reactionTimer > 0) return 'react';
  if (e.burstPause > 0) return 'pause';
  if (!e.seesPlayer) return e.state;
  if (friendInLineOfFire(world, e, world.player.x, world.player.y)) return 'friendly';
  if (!canShoot(e)) return 'dry';
  return 'fire';
}

/** 敵から見てプレイヤーがガードしているか（デバッグ表示用） */
export function playerIsGuardingAgainst(world: World, e: Enemy): boolean {
  return canGuardAbsorb(world, e.x, e.y);
}

/** 視線が通るか（デバッグ表示用） */
export function hasLineOfSight(world: World, e: Enemy): boolean {
  return lineOfSight(e.x, e.y, world.player.x, world.player.y, world.sightBlockers);
}
