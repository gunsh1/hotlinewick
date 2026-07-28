/**
 * 操作の状況判定。
 *
 * ボタンが 3 つしかなく、それぞれが状況で別の行動になるため、
 * 「意図しない行動が出る」が最大のリスクになる。
 * 優先順位をここで固定しておく。
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { World } from '../src/world/world';
import { createEnemy, createPickup, createPlayer, makeWeapon } from '../src/entities/factory';
import { resolveAction, resolveAttack, resolveInteract } from '../src/systems/interact';
import { setDifficulty } from '../src/config/difficulty';
import { T } from '../src/config/tuning';

function makeWorld(): World {
  const w = new World();
  setDifficulty('hotline');
  w.player = createPlayer(w, 0, 0);
  w.bounds = { x: -2000, y: -2000, w: 4000, h: 4000 };
  return w;
}

describe('左クリック（殴る / 振る / 撃つ）', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('素手なら殴る', () => {
    expect(resolveAttack(w).kind).toBe('strike');
  });

  it('銃を持っていて敵が遠ければ撃つ', () => {
    w.player.weapon = makeWeapon('pistol');
    expect(resolveAttack(w).kind).toBe('shoot');
  });

  it('弾切れなら EMPTY', () => {
    w.player.weapon = makeWeapon('pistol', 0, 0);
    expect(resolveAttack(w).kind).toBe('dryFire');
  });

  it('近接武器なら常に振る（密着でも）', () => {
    w.player.weapon = makeWeapon('knife');
    w.enemies.push(createEnemy(w, 15, 0, 'pistol', Math.PI));
    expect(resolveAttack(w).kind).toBe('meleeSwing');
  });

  it('銃を持って銃持ちの敵に密着すると銃口逸らし', () => {
    w.player.weapon = makeWeapon('pistol');
    w.enemies.push(createEnemy(w, 15, 0, 'pistol', Math.PI, 'pistol'));
    expect(resolveAttack(w).kind).toBe('deflect');
  });

  it('相手が銃を持っていなければ逸らさずに殴る', () => {
    w.player.weapon = makeWeapon('pistol');
    w.enemies.push(createEnemy(w, 15, 0, 'melee', Math.PI, 'bat'));
    expect(resolveAttack(w).kind).toBe('strike');
  });

  it('フィニッシュは左クリックには割り当てない（Space 側）', () => {
    const e = createEnemy(w, 15, 0, 'pistol', Math.PI, 'fists');
    e.knockdownTimer = 1;
    w.enemies.push(e);
    expect(resolveAttack(w).kind).not.toBe('finish');
  });
});

describe('右クリック（奪う / 拾う / 投げる）', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('手ぶらで足元に武器があれば拾う', () => {
    createPickup(w, 8, 0, makeWeapon('smg'), 0, 0);
    expect(resolveInteract(w).kind).toBe('pickup');
  });

  it('武器を持っていれば投げる', () => {
    w.player.weapon = makeWeapon('smg');
    expect(resolveInteract(w).kind).toBe('throw');
  });

  it('武器を持っている時は足元の武器より投擲が優先される', () => {
    // 拾い直しで持ち替えるのではなく、投げるか落とすかを選ばせる設計
    w.player.weapon = makeWeapon('smg');
    createPickup(w, 8, 0, makeWeapon('shotgun'), 0, 0);
    expect(resolveInteract(w).kind).toBe('throw');
  });

  it('怯んだ敵への奪取が最優先（窓が短く価値が高い）', () => {
    w.player.weapon = makeWeapon('smg');
    createPickup(w, 8, 0, makeWeapon('shotgun'), 0, 0);
    const e = createEnemy(w, 15, 0, 'pistol', Math.PI, 'pistol');
    e.stunTimer = 1;
    w.enemies.push(e);
    expect(resolveInteract(w).kind).toBe('disarm');
  });

  it('怯んでいない敵からは奪えない', () => {
    const e = createEnemy(w, 15, 0, 'pistol', Math.PI, 'pistol');
    w.enemies.push(e);
    expect(resolveInteract(w).kind).not.toBe('disarm');
  });

  it('手ぶらで何も無ければ何も起きない', () => {
    expect(resolveInteract(w).kind).toBe('none');
  });

  it('落ちた直後の武器はまだ拾えない', () => {
    createPickup(w, 8, 0, makeWeapon('smg'), 0, 0.3);
    expect(resolveInteract(w).kind).toBe('none');
  });
});

describe('Space（フィニッシュ / 人間盾）', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('倒れた敵に密着でフィニッシュ', () => {
    const e = createEnemy(w, 15, 0, 'pistol', Math.PI);
    e.knockdownTimer = 1;
    w.enemies.push(e);
    expect(resolveAction(w).kind).toBe('finish');
  });

  it('健在な敵に密着で人間盾', () => {
    w.enemies.push(createEnemy(w, 15, 0, 'pistol', Math.PI));
    expect(resolveAction(w).kind).toBe('grab');
  });

  it('倒れた敵が居ればフィニッシュが優先される', () => {
    const down = createEnemy(w, 14, 0, 'pistol', Math.PI);
    down.knockdownTimer = 1;
    w.enemies.push(down, createEnemy(w, 0, 15, 'melee', 0));
    expect(resolveAction(w).kind).toBe('finish');
  });

  it('掴んでいる間は解除', () => {
    const e = createEnemy(w, 15, 0, 'pistol', Math.PI);
    w.enemies.push(e);
    w.player.shieldId = e.id;
    expect(resolveAction(w).kind).toBe('release');
  });

  it('振りほどかれた直後は再度掴めない', () => {
    const e = createEnemy(w, 15, 0, 'pistol', Math.PI);
    e.regrabCooldown = 1;
    w.enemies.push(e);
    expect(resolveAction(w).kind).toBe('none');
  });

  it('誰も近くにいなければ何も起きない', () => {
    w.enemies.push(createEnemy(w, 400, 0, 'pistol', Math.PI));
    expect(resolveAction(w).kind).toBe('none');
  });
});

describe('ドアキックは歩いてぶつかると発動する', () => {
  it('専用キーを持たないので、判定距離は体に触れる程度に短い', () => {
    // ボタンで撃つ設計ではないため、遠くから誤爆しないことが重要
    expect(T.door.kickRange).toBeLessThan(T.gunfu.range);
  });
});
