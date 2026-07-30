/**
 * プレイヤーの残りの行動：近接の振り / 投擲 / ドアキック と、
 * 投擲物の飛翔更新。
 */

import { T } from '../config/tuning';
import { getWeapon } from '../config/weapons';
import { deg, dist2, normAngle } from '../core/math';
import { createPickup, createThrown } from '../entities/factory';
import { moveCircle, rayAABB, segmentCircle } from '../world/collision';
import { doorRect } from '../world/world';
import type { Door } from '../world/types';
import type { World } from '../world/world';
import { killEnemy, startRecovery } from './damage';
import { knockdown, doRelease } from './gunfu';
import { emitSound } from './sound';

/**
 * 近接武器の振り。
 * 装甲は対弾のものなので、近接は正面からでも通る
 * （＝重装敵に対する回答が「接近する」になる）。
 */
export function doMeleeSwing(world: World): void {
  const p = world.player;
  const def = getWeapon(p.weapon.id);
  const range = def.meleeRange || T.melee.fistRange;
  const halfArc = deg((def.meleeArcDeg || T.melee.fistArcDeg) / 2);

  emitSound(world, 'melee', p.x, p.y, def.soundRadius || 80, p.id, true);
  world.events.emitFx('impact', p.x + Math.cos(p.angle) * range * 0.6, p.y + Math.sin(p.angle) * range * 0.6, p.angle, 0.5);

  for (const e of world.enemies) {
    if (!e.alive || e.id === p.shieldId) continue;
    if (dist2(p.x, p.y, e.x, e.y) > (range + e.radius) * (range + e.radius)) continue;
    const a = Math.atan2(e.y - p.y, e.x - p.x);
    if (Math.abs(normAngle(a - p.angle)) > halfArc) continue;
    // 傷は刃が入った点 ── 相手のこちら側の表面。
    // 一定距離の前方に血を出すと、離れた相手を切った時に
    // 何も無い床から血が湧くことになる
    const back = e.radius * 0.6;
    killEnemy(world, e, 'melee', a, e.x - Math.cos(a) * back, e.y - Math.sin(a) * back);
  }

  startRecovery(world, T.recovery.melee, 'melee');
}

/** 投擲。人間盾を掴んでいる場合は敵ごと投げ飛ばす */
export function doThrow(world: World): void {
  const p = world.player;

  if (p.shieldId !== 0) {
    doRelease(world, true);
    return;
  }

  const def = getWeapon(p.weapon.id);
  if (!def.throwable || def.category === 'fists') return;

  createThrown(world, p.x, p.y, p.angle, { ...p.weapon }, p.id, true);
  p.weapon = { id: 'fists', ammo: 0, spareMags: 0 };
  p.reloadTimer = 0;
  p.fireCooldown = 0;
  emitSound(world, 'melee', p.x, p.y, 70, p.id, true);
  startRecovery(world, T.recovery.throw, 'throw');
}

/**
 * 開いたドアの先端が向かう側を求める。
 *
 * 描画は蝶番を中心に (横向き ? 0 : PI/2) + dir * PI/2 だけ回すので、
 *   横向きのドア … dir=+1 で先端は +Y（下）へ
 *   縦向きのドア … dir=+1 で先端は -X（左）へ
 * と、軸によって符号の意味が逆になる。
 * ここを揃えずに書くと、片方の向きだけドアが自分の側へ開く。
 */
export function doorSwingAwayFrom(d: Door, fromX: number, fromY: number): 1 | -1 {
  const r = doorRect(d);
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const horizontal = Math.abs(Math.cos(d.angle)) > 0.5;
  if (horizontal) return fromY < cy ? 1 : -1;
  return fromX < cx ? -1 : 1;
}

/**
 * ドアキック。企画書 4 章の戦闘フローの起点。
 * ドアを開けるだけでなく「大きな音」と「向こうの敵の転倒」を同時に起こす。
 */
export function doDoorKick(world: World, d: Door): void {
  const p = world.player;

  d.open = true;
  d.swing = 0;
  // 必ずプレイヤーのいない側へ開く
  d.swingDir = doorSwingAwayFrom(d, p.x, p.y);
  const r = doorRect(d);
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const horizontal = Math.abs(Math.cos(d.angle)) > 0.5;
  world.markGeometryDirty();

  world.events.emitFx('doorKick', cx, cy, p.angle, 1.4);
  emitSound(world, 'doorkick', cx, cy, T.door.kickSoundRadius, p.id, true);

  // ドアの向こう側にいる敵を吹き飛ばす
  for (const e of world.enemies) {
    if (!e.alive || e.id === p.shieldId) continue;
    const d2 = dist2(cx, cy, e.x, e.y);
    if (d2 > T.door.kickHitRange * T.door.kickHitRange) continue;
    // プレイヤーと反対側にいるものだけ
    const side = horizontal ? Math.sign(e.y - cy) !== Math.sign(p.y - cy) : Math.sign(e.x - cx) !== Math.sign(p.x - cx);
    if (!side) continue;
    const a = Math.atan2(e.y - cy, e.x - cx);
    knockdown(world, e, a, T.door.kickKnockback);
    e.knockdownTimer = T.door.kickKnockdown;
  }

  startRecovery(world, T.recovery.doorKick, 'doorKick');
}

/** ドアの開閉アニメ */
export function updateDoors(world: World, dt: number): void {
  for (const d of world.doors) {
    if (!d.alive) continue;
    if (d.open && d.swing < 1) {
      d.swing = Math.min(1, d.swing + dt / T.door.swingTime);
    } else if (!d.open && d.swing > 0) {
      d.swing = Math.max(0, d.swing - dt / T.door.swingTime);
    }
  }
}

/** 投擲物の飛翔と命中 */
export function updateThrown(world: World, dt: number): void {
  for (const t of world.thrown) {
    if (!t.alive) continue;
    t.life -= dt;
    if (t.life <= 0) {
      land(world, t.x, t.y, t);
      continue;
    }

    const speed = Math.hypot(t.vx, t.vy);
    const dirX = t.vx / speed;
    const dirY = t.vy / speed;
    let remaining = speed * dt;

    while (remaining > 0 && t.alive) {
      const step = Math.min(remaining, 8);
      remaining -= step;
      t.px = t.x;
      t.py = t.y;

      // 壁
      let bestDist = step;
      let hitWall = false;
      for (const r of world.bulletBlockers) {
        const d = rayAABB(t.x, t.y, dirX, dirY, r);
        if (d < bestDist) {
          bestDist = d;
          hitWall = true;
        }
      }

      // 敵
      const ex = t.x + dirX * step;
      const ey = t.y + dirY * step;
      let hitEnemy = null;
      let hitEnemyDist = bestDist;
      for (const e of world.enemies) {
        if (!e.alive || e.id === world.player.shieldId) continue;
        const p = segmentCircle(t.x, t.y, ex, ey, e.x, e.y, e.radius + 3);
        if (p < 0) continue;
        const d = p * step;
        if (d < hitEnemyDist) {
          hitEnemyDist = d;
          hitEnemy = e;
        }
      }

      if (hitEnemy) {
        t.x += dirX * hitEnemyDist;
        t.y += dirY * hitEnemyDist;
        const a = Math.atan2(dirY, dirX);
        if (t.blade && T.throwing.lethalIfBlade) {
          // 刃が刺さった点から血が出る
          killEnemy(world, hitEnemy, 'thrown', a, t.x, t.y);
        } else {
          // 鈍器は気絶させる。ここから奪取やフィニッシュへ繋がる
          hitEnemy.stunTimer = Math.max(hitEnemy.stunTimer, T.throwing.stunTime);
          hitEnemy.state = 'stunned';
          hitEnemy.stateTime = 0;
          hitEnemy.burstLeft = 0;
          world.events.emitFx('impact', t.x, t.y, a, 1);
          emitSound(world, 'melee', t.x, t.y, 130, t.ownerId, t.fromPlayer);
        }
        land(world, t.x, t.y, t);
        break;
      }

      if (hitWall) {
        t.x += dirX * bestDist;
        t.y += dirY * bestDist;
        world.events.emitFx('impact', t.x, t.y, Math.atan2(-dirY, -dirX), 0.6);
        land(world, t.x - dirX * 6, t.y - dirY * 6, t);
        break;
      }

      t.x = ex;
      t.y = ey;
      t.angle += t.spin * dt;
    }
  }

  let w = 0;
  for (let i = 0; i < world.thrown.length; i++) {
    const t = world.thrown[i];
    if (t.alive) world.thrown[w++] = t;
  }
  world.thrown.length = w;
}

/**
 * 投擲物が落ちて拾えるようになる。
 *
 * 落ちた音は「プレイヤー由来」にしない。
 * 敵はそこへ様子を見に行くが、こちらの位置を知ったことにはならない ──
 * つまり物を投げるのは、囮として使える。壁の向こうへバットを投げて
 * 部屋の敵を引っ張り出し、空いた側を通り抜ける、という手が成立する。
 */
function land(world: World, x: number, y: number, t: { alive: boolean; weapon: { id: string; ammo: number; spareMags: number }; angle: number }): void {
  t.alive = false;
  if (!T.throwing.dropOnImpact) return;
  createPickup(world, x, y, { ...t.weapon }, t.angle, 0.15);
  emitSound(world, 'weapondrop', x, y, T.throwing.landSoundRadius, 0, false);
}

/**
 * 転倒して滑っている敵の更新。ぶつかった敵も巻き込む。
 *
 * 滑りが止まったあとは這って逃げる。
 * 這われることで「倒したがまだ死んでいない相手」が画面の中で動き続け、
 * とどめを刺すには追いかける必要が出る。血の跡がそのまま道になる。
 */
export function updateKnockdownSlide(world: World, dt: number): void {
  const p = world.player;

  for (const e of world.enemies) {
    if (!e.alive || e.knockdownTimer <= 0) continue;
    const speed = Math.hypot(e.vx, e.vy);

    if (e.pinned) {
      e.crawling = false;
      continue;
    }

    if (speed >= 20) {
      // まだ滑っている
      e.crawling = false;
      for (const o of world.enemies) {
        if (o === e || !o.alive || o.knockdownTimer > 0) continue;
        if (dist2(e.x, e.y, o.x, o.y) > (e.radius + o.radius + 2) ** 2) continue;
        const a = Math.atan2(o.y - e.y, o.x - e.x);
        knockdown(world, o, a, speed * 0.55);
      }
      if (speed > 120) {
        world.events.emitFx('impact', e.x, e.y, Math.atan2(e.vy, e.vx), 0.4);
      }
      continue;
    }

    // ---- 這う ----
    e.crawling = true;
    const away = Math.atan2(e.y - p.y, e.x - p.x);
    const s = T.enemy.crawlSpeed;
    const res = moveCircle(
      e.x,
      e.y,
      e.radius,
      Math.cos(away) * s * dt,
      Math.sin(away) * s * dt,
      world.moveBlockers,
    );
    e.x = res.x;
    e.y = res.y;
    // 進む向きを向く。倒れた絵のまま滑るより、這っているように見える
    e.angle = away;

    e.bleedTimer -= dt;
    if (e.bleedTimer <= 0) {
      e.bleedTimer = T.enemy.crawlBleedInterval;
      world.events.emitFx('bleed', e.x, e.y, away + Math.PI, 1);
    }
  }
}
