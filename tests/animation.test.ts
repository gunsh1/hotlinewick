/**
 * アニメーションを駆動している値。
 *
 * 絵そのものは目で見るしかないが、**絵を選ぶための値**は論理側にある。
 * ここが壊れると「止まっているのに足が動く」「撃っても腕が引けない」
 * といった、実行しないと分からない壊れ方をする。
 *
 * 歩きの位相を時間ではなく距離で回しているのが要点で、
 * それを固定しておかないと、後で誰かが「単純だから」と時間に戻す。
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { World } from '../src/world/world';
import { createEnemy, createPlayer } from '../src/entities/factory';
import { tryFire, updateShooter } from '../src/systems/shooting';
import { setDifficulty } from '../src/config/difficulty';
import { VARIANT_FRAMES, type CharVariant } from '../src/render/spritegen';

const DT = 1 / 60;

function makeWorld(): World {
  const w = new World();
  setDifficulty('hotline');
  w.player = createPlayer(w, 0, 0, 'pistol');
  w.bounds = { x: -2000, y: -2000, w: 4000, h: 4000 };
  return w;
}

describe('歩行の位相', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('止まっている間は進まない', () => {
    const p = w.player;
    p.vx = 0;
    p.vy = 0;
    for (let i = 0; i < 60; i++) updateShooter(p, DT);
    expect(p.animT).toBe(0);
  });

  it('動いた距離ぶんだけ進む', () => {
    const p = w.player;
    p.vx = 240;
    p.vy = 0;
    for (let i = 0; i < 60; i++) updateShooter(p, DT);
    // 1 秒で 240px 進んだぶん
    expect(p.animT).toBeGreaterThan(230);
    expect(p.animT).toBeLessThan(250);
  });

  it('速く動くほど速く回る', () => {
    const slow = createEnemy(w, 0, 0, 'pistol');
    const fast = createEnemy(w, 0, 0, 'pistol');
    slow.vx = 60;
    fast.vx = 240;
    for (let i = 0; i < 60; i++) {
      updateShooter(slow, DT);
      updateShooter(fast, DT);
    }
    expect(fast.animT).toBeGreaterThan(slow.animT * 3);
  });
});

describe('射撃の反動', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('撃つと反動が立ち、少しで消える', () => {
    const p = w.player;
    expect(p.recoil).toBe(0);
    expect(tryFire(w, p, true)).toBe(true);
    expect(p.recoil).toBeGreaterThan(0);

    for (let i = 0; i < 20; i++) updateShooter(p, DT);
    expect(p.recoil).toBe(0);
  });

  it('反動の大きい武器ほど長く残る', () => {
    const light = createEnemy(w, 0, 0, 'pistol', 0, 'pistol');
    const heavy = createEnemy(w, 0, 0, 'shotgun', 0, 'shotgun');
    tryFire(w, light, false);
    tryFire(w, heavy, false);
    expect(heavy.recoil).toBeGreaterThan(light.recoil);
  });

  it('敵も同じ経路を通る', () => {
    const e = createEnemy(w, 0, 0, 'pistol', 0, 'pistol');
    tryFire(w, e, false);
    expect(e.recoil).toBeGreaterThan(0);
  });
});

describe('コマ数の定義', () => {
  it('すべての姿勢が 1 コマ以上を持つ', () => {
    const all: CharVariant[] = [
      'idle',
      'walk',
      'shoot',
      'melee',
      'reload',
      'guard',
      'down',
      'crawl',
      'corpse',
    ];
    for (const v of all) {
      expect(VARIANT_FRAMES[v], `${v} のコマ数が無い`).toBeGreaterThan(0);
    }
  });

  it('歩きは 4 コマ。中間コマを挟まないと左右が入れ替わる瞬間に飛ぶ', () => {
    expect(VARIANT_FRAMES.walk).toBe(4);
  });
});
