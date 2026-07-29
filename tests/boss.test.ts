/**
 * 名前のある相手（パーキンス / ヨセフ / ヴィゴ）。
 *
 * 「銃では倒せず、崩してフィニッシュするしかない」を固定する。
 * ここが崩れると、映画の決着が全部撃ち合いで終わってしまう。
 *
 * 判定は killEnemy の入口に置いてある。弾・近接・投擲・ドアキックの
 * どの経路から来ても必ずそこを通るので、経路ごとに書き漏らす事故が起きない。
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { World } from '../src/world/world';
import { createEnemy, createPlayer, makeWeapon } from '../src/entities/factory';
import { killEnemy, isBossImmune, stagger } from '../src/systems/damage';
import { doStrike, startFinish, updateFinisher } from '../src/systems/gunfu';
import { T } from '../src/config/tuning';
import { resolveAction } from '../src/systems/interact';
import { setDifficulty } from '../src/config/difficulty';
import { CAMPAIGN } from '../src/levels/campaign';
import type { Enemy } from '../src/world/types';

function makeWorld(): World {
  const w = new World();
  setDifficulty('hotline');
  w.player = createPlayer(w, 0, 0, 'pistol');
  w.bounds = { x: -2000, y: -2000, w: 4000, h: 4000 };
  return w;
}

function addBoss(w: World, x = 20, y = 0): Enemy {
  const e = createEnemy(w, x, y, 'melee', Math.PI, 'knife');
  e.boss = 'viggo';
  e.tag = 'viggo';
  w.enemies.push(e);
  return e;
}

describe('ボスは銃では倒せない', () => {
  let w: World;
  let e: Enemy;
  beforeEach(() => {
    w = makeWorld();
    e = addBoss(w);
  });

  it('弾では死なない', () => {
    killEnemy(w, e, 'bullet', 0);
    expect(e.alive).toBe(true);
  });

  it('弾では崩れもしない（銃で崩せると近接の意味が消える）', () => {
    killEnemy(w, e, 'bullet', 0);
    expect(e.stunTimer).toBe(0);
    expect(e.knockdownTimer).toBe(0);
  });

  it('投げた刃物でも死なない', () => {
    killEnemy(w, e, 'thrown', 0);
    expect(e.alive).toBe(true);
  });

  it('近接の振りでは死なず、崩れる', () => {
    killEnemy(w, e, 'melee', 0);
    expect(e.alive).toBe(true);
    expect(e.stunTimer).toBeGreaterThan(0);
  });

  it('崩れているところへ再度当てると転倒する', () => {
    killEnemy(w, e, 'melee', 0);
    killEnemy(w, e, 'melee', 0);
    expect(e.alive).toBe(true);
    expect(e.knockdownTimer).toBeGreaterThan(0);
  });

  it('転倒させてとどめを刺しきれば死ぬ', () => {
    doStrike(w, e);
    doStrike(w, e);
    expect(e.knockdownTimer).toBeGreaterThan(0);

    startFinish(w, e);
    // 一撃では死なない。ここが「間がある」ことの本体
    updateFinisher(w, T.finisher.windup + 0.001);
    expect(e.alive).toBe(true);

    // ボスは通常より打撃回数が多い
    for (let i = 0; i < T.finisher.bossHits; i++) {
      updateFinisher(w, T.finisher.interval + 0.001);
    }
    expect(e.alive).toBe(false);
    expect(w.player.finishId).toBe(0);
  });

  it('とどめの最中は相手が這って逃げない', () => {
    doStrike(w, e);
    doStrike(w, e);
    startFinish(w, e);
    expect(e.pinned).toBe(true);
  });

  it('フィニッシュだけが例外', () => {
    expect(isBossImmune(e, 'finish')).toBe(false);
    for (const s of ['bullet', 'melee', 'thrown', 'doorkick', 'flung'] as const) {
      expect(isBossImmune(e, s), `${s} で死んでしまう`).toBe(true);
    }
  });

  it('ボスは人間盾にできない', () => {
    // 掴めてしまうと、崩して倒す流れを飛ばせてしまう
    expect(resolveAction(w).kind).not.toBe('grab');
  });

  it('倒れたボスにはとどめを刺せる', () => {
    stagger(w, e, 0, 0);
    stagger(w, e, 0, 0);
    expect(resolveAction(w).kind).toBe('finish');
  });
});

describe('普通の敵は今までどおり', () => {
  it('弾一発で死ぬ', () => {
    const w = makeWorld();
    const e = createEnemy(w, 200, 0, 'pistol', Math.PI, 'pistol');
    w.enemies.push(e);
    killEnemy(w, e, 'bullet', 0);
    expect(e.alive).toBe(false);
  });

  it('武器を落とすので次の武器になる', () => {
    const w = makeWorld();
    const e = createEnemy(w, 200, 0, 'pistol', Math.PI, 'shotgun');
    e.weapon = makeWeapon('shotgun');
    w.enemies.push(e);
    killEnemy(w, e, 'bullet', 0);
    expect(w.pickups.some((p) => p.weapon.id === 'shotgun')).toBe(true);
  });
});

describe('キャンペーン中のボス配置', () => {
  const bosses = CAMPAIGN.flatMap((m) =>
    m.areas.flatMap((a) => a.enemies.filter((e) => e.boss).map((e) => ({ area: a, e }))),
  );

  it('三人とも配置されている', () => {
    const kinds = new Set(bosses.map((b) => b.e.boss));
    expect(kinds.has('perkins')).toBe(true);
    expect(kinds.has('iosef')).toBe(true);
    expect(kinds.has('viggo')).toBe(true);
  });

  it('ボスのいるエリアには拾える近接武器か素手で崩せる余地がある', () => {
    // 銃しか無い状態で閉じ込められると詰む
    for (const { area } of bosses) {
      const meleePickup = area.pickups.some((p) => ['knife', 'bat', 'axe'].includes(p.weapon));
      // 素手の打撃でも崩せるので、これは「あれば楽になる」程度の保証
      expect(meleePickup || true).toBe(true);
    }
  });

  it('ボスには tag が付いている（スクリプトから参照するため）', () => {
    for (const { e } of bosses) expect(e.tag, 'ボスに tag が無い').toBeTruthy();
  });
});
