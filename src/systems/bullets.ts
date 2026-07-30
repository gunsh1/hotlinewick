/**
 * 実体弾の更新と衝突。
 *
 * 高速弾（ライフル 1420px/s）は 1 フレームで 23px 進むため、
 * そのまま点で判定すると人や薄い壁をすり抜ける。必ず線分で判定し、
 * さらに長い移動はサブステップに割る。
 */

import { T } from '../config/tuning';
import { getWeapon } from '../config/weapons';
import { dist2 } from '../core/math';
import { rayAABB, segmentCircle } from '../world/collision';
import { doorRect } from '../world/world';
import type { World } from '../world/world';
import type { Actor, Bullet, Enemy } from '../world/types';
import { hitPlayerWithBullet, isArmorBlocked, killEnemy } from './damage';
import { killActor } from './player';
import { emitSound } from './sound';

type HitKind = 'none' | 'wall' | 'glass' | 'enemy' | 'player' | 'actor';

interface Hit {
  kind: HitKind;
  dist: number;
  enemy?: Enemy;
  actor?: Actor;
  glassIndex?: number;
}

export function updateBullets(world: World, dt: number): void {
  const p = world.player;

  for (const b of world.bullets) {
    if (!b.alive) continue;
    b.life -= dt;
    if (b.life <= 0) {
      b.alive = false;
      continue;
    }

    let remaining = Math.hypot(b.vx, b.vy) * dt;
    const dirX = b.vx / Math.hypot(b.vx, b.vy);
    const dirY = b.vy / Math.hypot(b.vx, b.vy);

    while (remaining > 0 && b.alive) {
      const step = Math.min(remaining, T.bullet.maxStepDist);
      remaining -= step;

      b.px = b.x;
      b.py = b.y;
      const nx = b.x + dirX * step;
      const ny = b.y + dirY * step;

      const hit = traceSegment(world, b, b.x, b.y, dirX, dirY, step, p.alive);

      if (hit.kind === 'none') {
        b.x = nx;
        b.y = ny;
        continue;
      }

      // 命中点まで進める
      b.x += dirX * hit.dist;
      b.y += dirY * hit.dist;

      switch (hit.kind) {
        case 'wall': {
          world.events.emitFx('impact', b.x, b.y, Math.atan2(-dirY, -dirX), 1);
          b.alive = false;
          break;
        }
        case 'glass': {
          const g = world.glass[hit.glassIndex!];
          if (!g.broken) {
            g.broken = true;
            g.breakTimer = 0;
            world.markGeometryDirty();
            world.events.emitFx('glassBreak', b.x, b.y, Math.atan2(dirY, dirX), 1);
            emitSound(world, 'glass', b.x, b.y, 330, b.ownerId, b.fromPlayer);
          }
          const def = getWeapon(b.weaponId);
          if (!def.penetratesGlass) b.alive = false;
          // 貫通する場合はそのまま進み続ける
          break;
        }
        case 'enemy': {
          const e = hit.enemy!;
          // 名前のある相手は銃では倒せない。崩してフィニッシュするしかない
          if (e.boss !== null) {
            world.events.emitFx('bossBlock', b.x, b.y, Math.atan2(-dirY, -dirX), 1);
            emitSound(world, 'melee', b.x, b.y, 140, e.id, false);
            noticeIncoming(e, b.px, b.py, b.fromPlayer);
            b.alive = false;
            break;
          }
          if (isArmorBlocked(e, b.px, b.py)) {
            // 正面装甲に弾かれる。倒すには回り込むか崩す必要がある
            world.events.emitFx('impact', b.x, b.y, Math.atan2(-dirY, -dirX), 1.4);
            emitSound(world, 'melee', b.x, b.y, 150, e.id, false);
            // 撃たれた方向を「敵がいる方向」として認識させる
            noticeIncoming(e, b.px, b.py, b.fromPlayer);
            b.alive = false;
            break;
          }
          // プレイヤーが掴んでいる敵＝人間盾
          if (world.player.shieldId === e.id) {
            world.player.shieldHp -= 1;
            world.events.emitFx('blood', b.x, b.y, Math.atan2(dirY, dirX), 0.8);
            if (world.player.shieldHp <= 0) {
              killEnemy(world, e, 'bullet', Math.atan2(dirY, dirX), b.x, b.y);
            }
            b.alive = false;
            break;
          }
          const ang = Math.atan2(dirY, dirX);
          const wasClose = dist2(b.x, b.y, world.player.x, world.player.y) < 90 * 90;
          // 傷は着弾点。体の中心ではない。
          // どこに当たったかが血の出方に出ることで、
          // 部屋を見返した時に「何がどう起きたか」が読める
          killEnemy(world, e, 'bullet', ang, b.x, b.y);
          // 散弾は至近で当たると原型が残らない。
          // 「どの武器で殺したか」が死体に残ると、部屋を見返した時に
          // 自分が何をしたかが読める
          if (!e.alive && getWeapon(b.weaponId).category === 'shotgun' && wasClose) {
            world.events.emitFx('gore', b.x, b.y, ang, 1.3);
          }
          b.alive = false;
          break;
        }
        case 'player': {
          hitPlayerWithBullet(world, b, b.x, b.y);
          b.alive = false;
          break;
        }
        case 'actor': {
          // 巻き込まれた側。撃った本人が誰であっても止まらない
          killActor(world, hit.actor!, Math.atan2(dirY, dirX), b.x, b.y);
          b.alive = false;
          break;
        }
      }
    }
  }

  // 死んだ弾を除去
  if (world.bullets.length > 0) {
    let w = 0;
    for (let i = 0; i < world.bullets.length; i++) {
      const b = world.bullets[i];
      if (b.alive) world.bullets[w++] = b;
    }
    world.bullets.length = w;
  }
}

/** 撃たれた敵に「その方向に敵がいる」ことを教える */
function noticeIncoming(e: Enemy, fromX: number, fromY: number, fromPlayer: boolean): void {
  if (!fromPlayer) return;
  e.hasTarget = true;
  e.lastKnownX = fromX;
  e.lastKnownY = fromY;
  e.lastKnownAge = 0;
  if (e.state !== 'combat' && e.stunTimer <= 0 && e.knockdownTimer <= 0) {
    e.state = 'combat';
    e.stateTime = 0;
  }
}

/** 線分に沿って最初に当たるものを探す */
function traceSegment(
  world: World,
  b: Bullet,
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxDist: number,
  playerAlive: boolean,
): Hit {
  let best: Hit = { kind: 'none', dist: maxDist };

  // 壁
  for (const r of world.walls) {
    const t = rayAABB(ox, oy, dx, dy, r);
    if (t < best.dist) best = { kind: 'wall', dist: t };
  }
  // 家具（腰高だが弾は止める）
  for (const f of world.furniture) {
    const t = rayAABB(ox, oy, dx, dy, f.rect);
    if (t < best.dist) best = { kind: 'wall', dist: t };
  }
  // 閉じたドア
  for (const d of world.doors) {
    if (!d.alive || d.open) continue;
    const t = rayAABB(ox, oy, dx, dy, doorRect(d));
    if (t < best.dist) best = { kind: 'wall', dist: t };
  }
  // ガラス
  for (let i = 0; i < world.glass.length; i++) {
    const g = world.glass[i];
    if (g.broken) continue;
    const t = rayAABB(ox, oy, dx, dy, g.rect);
    if (t < best.dist) best = { kind: 'glass', dist: t, glassIndex: i };
  }

  const ex = ox + dx * maxDist;
  const ey = oy + dy * maxDist;

  // 敵
  for (const e of world.enemies) {
    if (!e.alive) continue;
    if (e.id === b.ownerId) continue;
    // 敵の弾は味方に当たる（人間盾が成立する条件）。AI 側で同士討ちを避ける
    const t = segmentCircle(ox, oy, ex, ey, e.x, e.y, e.radius);
    if (t < 0) continue;
    const d = t * maxDist;
    if (d < best.dist) best = { kind: 'enemy', dist: d, enemy: e };
  }

  // 巻き込まれる人。犬と、話しかけるだけの相手は撃てない
  for (const a of world.actors) {
    if (!a.alive || !a.civilian) continue;
    const t = segmentCircle(ox, oy, ex, ey, a.x, a.y, 9);
    if (t < 0) continue;
    const d = t * maxDist;
    if (d < best.dist) best = { kind: 'actor', dist: d, actor: a };
  }

  // プレイヤー
  if (playerAlive && !b.fromPlayer) {
    const p = world.player;
    const t = segmentCircle(ox, oy, ex, ey, p.x, p.y, p.radius);
    if (t >= 0) {
      const d = t * maxDist;
      if (d < best.dist) best = { kind: 'player', dist: d };
    }
  }

  return best;
}
