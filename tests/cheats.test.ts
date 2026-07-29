/**
 * チート。
 *
 * どれも「ゲーム側の一箇所を迂回する」形で入れてある。
 * その一箇所がずれると、チートは静かに効かなくなる ──
 * 無敵のつもりで死ぬのは、バグとして一番気づきにくい形なので、
 * 効いていることそのものをここで固定する。
 *
 * 併せて、**既定では全部切れている**ことも見る。
 * どこかで入れっぱなしにするとテストが全部通ってしまい、
 * 本来落ちるべき検査が意味を失う。
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { World } from '../src/world/world';
import { createEnemy, createPlayer } from '../src/entities/factory';
import { killPlayer } from '../src/systems/damage';
import { tryFire } from '../src/systems/shooting';
import { updateEnemies } from '../src/systems/ai/brain';
import { canSeePlayer } from '../src/systems/ai/senses';
import { setDifficulty } from '../src/config/difficulty';
import { CHEATS } from '../src/dev/cheats';

function makeWorld(): World {
  const w = new World();
  setDifficulty('hotline');
  w.player = createPlayer(w, 0, 0, 'pistol');
  w.bounds = { x: -2000, y: -2000, w: 4000, h: 4000 };
  return w;
}

describe('チート', () => {
  let w: World;

  beforeEach(() => {
    CHEATS.reset();
    w = makeWorld();
  });
  // 入れっぱなしにすると他のテストが全部通ってしまう
  afterEach(() => CHEATS.reset());

  it('既定ではすべて切れている', () => {
    expect(CHEATS.any).toBe(false);
    expect(CHEATS.timeScale).toBe(1);
    expect(CHEATS.labels).toEqual([]);
  });

  it('無敵にすると死なない', () => {
    killPlayer(w, 0);
    expect(w.player.alive).toBe(false);

    const w2 = makeWorld();
    CHEATS.god = true;
    killPlayer(w2, 0);
    expect(w2.player.alive).toBe(true);
    // 当たったことは分かるようにしてある
    expect(w2.events.fx.some((f) => f.kind === 'suitHit')).toBe(true);
  });

  it('弾無限にすると減らない', () => {
    const p = w.player;
    const before = p.weapon.ammo;
    CHEATS.infiniteAmmo = true;
    tryFire(w, p, true);
    expect(p.weapon.ammo).toBe(before);
    // 弾は出ている
    expect(w.bullets.length).toBeGreaterThan(0);
  });

  it('弾無限は敵には効かない', () => {
    CHEATS.infiniteAmmo = true;
    const e = createEnemy(w, 100, 0, 'pistol', 0, 'pistol');
    const before = e.weapon.ammo;
    tryFire(w, e, false);
    expect(e.weapon.ammo).toBe(before - 1);
  });

  it('AI を止めると敵が一切動かない', () => {
    const e = createEnemy(w, 100, 0, 'pistol', Math.PI);
    e.patrol = [
      { x: 100, y: 0 },
      { x: 300, y: 0 },
    ];
    e.state = 'patrol';
    w.enemies.push(e);

    CHEATS.freezeAi = true;
    const x0 = e.x;
    for (let i = 0; i < 60; i++) updateEnemies(w, 1 / 60);
    expect(e.x).toBe(x0);
    expect(w.bullets.length).toBe(0);
  });

  it('透明にすると見つからない', () => {
    const e = createEnemy(w, 60, 0, 'pistol', Math.PI);
    w.enemies.push(e);
    expect(canSeePlayer(w, e)).toBe(true);

    CHEATS.ghost = true;
    expect(canSeePlayer(w, e)).toBe(false);
  });

  it('ひとつでも入っていれば印が出る', () => {
    expect(CHEATS.any).toBe(false);
    CHEATS.god = true;
    expect(CHEATS.any).toBe(true);
    expect(CHEATS.labels).toContain('GOD');

    CHEATS.reset();
    CHEATS.timeScale = 0.5;
    expect(CHEATS.any).toBe(true);
  });
});
