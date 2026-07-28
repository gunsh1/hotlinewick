/** LevelData から World を組み立てる。 */

import { deg } from '../core/math';
import { shade } from '../render/pixel';
import { createEnemy, createPickup, createPlayer, makeWeapon } from '../entities/factory';
import type { World } from '../world/world';
import type { LevelData } from './schema';

export function loadLevel(world: World, data: LevelData, seed = 12345): void {
  world.reset();
  world.rng.reseed(seed);
  world.bounds = { x: 0, y: 0, w: data.w, h: data.h };

  for (const rm of data.rooms ?? []) {
    world.rooms.push({
      rect: { x: rm.r[0], y: rm.r[1], w: rm.r[2], h: rm.r[3] },
      style: rm.style,
      a: rm.a,
      // 副色を省略した場合の既定。差が小さいと縞や市松が見えなくなるので
      // はっきり落とす（参考にしている見た目は縞のコントラストが強い）
      b: rm.b ?? shade(rm.a, 0.74),
    });
  }
  for (const r of data.walls) {
    world.walls.push({ x: r[0], y: r[1], w: r[2], h: r[3] });
  }
  for (const r of data.glass) {
    world.glass.push({
      id: world.newId(),
      rect: { x: r[0], y: r[1], w: r[2], h: r[3] },
      broken: false,
      breakTimer: 0,
    });
  }
  for (const f of data.furniture) {
    world.furniture.push({
      id: world.newId(),
      rect: { x: f.r[0], y: f.r[1], w: f.r[2], h: f.r[3] },
      kind: f.kind,
    });
  }
  for (const d of data.doors) {
    world.doors.push({
      id: world.newId(),
      x: d.x,
      y: d.y,
      angle: d.dir === 'h' ? 0 : Math.PI / 2,
      length: d.len,
      open: false,
      swing: 0,
      swingDir: 1,
      alive: true,
    });
  }
  for (const l of data.lights) {
    world.lights.push({
      x: l.x,
      y: l.y,
      radius: l.r,
      color: l.color,
      intensity: l.intensity,
      flicker: l.flicker ?? 0,
    });
  }

  world.player = createPlayer(world, data.start.x, data.start.y, data.startWeapon ?? 'fists');
  world.player.angle = deg(data.start.angle);

  for (const e of data.enemies) {
    const patrol = (e.patrol ?? []).map(([x, y]) => ({ x, y }));
    world.enemies.push(createEnemy(world, e.x, e.y, e.type, deg(e.angle), e.weapon, patrol));
  }

  for (const pk of data.pickups) {
    const p = createPickup(world, pk.x, pk.y, makeWeapon(pk.weapon), 0, 0);
    p.settleTimer = 0;
  }

  world.exit = data.exit ? { x: data.exit.x, y: data.exit.y, r: data.exit.r } : null;
  world.markGeometryDirty();
}

/** World の現在の静的配置を LevelData に書き戻す（エディタの保存用） */
export function serializeLevel(world: World, base: LevelData): LevelData {
  return {
    ...base,
    w: world.bounds.w,
    h: world.bounds.h,
    rooms: world.rooms.map((rm) => ({
      r: [rm.rect.x, rm.rect.y, rm.rect.w, rm.rect.h] as [number, number, number, number],
      style: rm.style,
      a: rm.a,
      b: rm.b,
    })),
    walls: world.walls.map((r) => [r.x, r.y, r.w, r.h] as [number, number, number, number]),
    glass: world.glass.map(
      (g) => [g.rect.x, g.rect.y, g.rect.w, g.rect.h] as [number, number, number, number],
    ),
    furniture: world.furniture.map((f) => ({
      r: [f.rect.x, f.rect.y, f.rect.w, f.rect.h] as [number, number, number, number],
      kind: f.kind,
    })),
    doors: world.doors.map((d) => ({
      x: d.x,
      y: d.y,
      dir: Math.abs(Math.cos(d.angle)) > 0.5 ? ('h' as const) : ('v' as const),
      len: d.length,
    })),
    enemies: world.enemies.map((e) => ({
      x: Math.round(e.x),
      y: Math.round(e.y),
      type: e.type,
      angle: Math.round((e.homeAngle * 180) / Math.PI),
      weapon: e.weapon.id,
      patrol: e.patrol.length
        ? (e.patrol.map((p) => [Math.round(p.x), Math.round(p.y)]) as [number, number][])
        : undefined,
    })),
    pickups: world.pickups.map((p) => ({
      x: Math.round(p.x),
      y: Math.round(p.y),
      weapon: p.weapon.id,
    })),
    lights: world.lights.map((l) => ({
      x: Math.round(l.x),
      y: Math.round(l.y),
      r: Math.round(l.radius),
      color: l.color,
      intensity: l.intensity,
      flicker: l.flicker || undefined,
    })),
  };
}
