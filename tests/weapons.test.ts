/**
 * 武器の取り回し：リロード（マガジン + 予備）、拾得、奪取、投擲。
 * 企画書 4 章の「弾切れ → 投げる → 拾う」の流れが
 * 途切れないことを確認する。
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { World } from '../src/world/world';
import { createEnemy, createPickup, createPlayer, makeWeapon } from '../src/entities/factory';
import { isDry, needsReload, startReload, tryFire, updateShooter } from '../src/systems/shooting';
import { pickUp, selectSlot, updatePickups } from '../src/systems/player';
import { doDisarm, doGrab, doRelease, stagger, updateShield } from '../src/systems/gunfu';
import { doThrow, updateThrown } from '../src/systems/actions';
import { getWeapon } from '../src/config/weapons';
import { setDifficulty } from '../src/config/difficulty';
import { T } from '../src/config/tuning';

function makeWorld(): World {
  const w = new World();
  setDifficulty('hotline');
  w.player = createPlayer(w, 0, 0);
  w.bounds = { x: -2000, y: -2000, w: 4000, h: 4000 };
  return w;
}

/** リロードが完了するまで時間を進める */
function runReload(w: World): void {
  for (let i = 0; i < 200 && w.player.reloadTimer > 0; i++) {
    updateShooter(w.player, 1 / 60);
  }
}

describe('リロード（マガジン + 予備マガジン）', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
    w.player.weapon = makeWeapon('pistol');
  });

  it('撃つと弾が減る', () => {
    const before = w.player.weapon.ammo;
    tryFire(w, w.player, true);
    expect(w.player.weapon.ammo).toBe(before - 1);
    expect(w.bullets.length).toBe(1);
  });

  it('弾切れでは撃てない', () => {
    w.player.weapon.ammo = 0;
    expect(tryFire(w, w.player, true)).toBe(false);
    expect(w.bullets.length).toBe(0);
  });

  it('リロードでマガジンが満タンになり、予備が 1 本減る', () => {
    const def = getWeapon('pistol');
    w.player.weapon.ammo = 0;
    w.player.weapon.spareMags = 2;
    expect(startReload(w.player)).toBe(true);
    runReload(w);
    expect(w.player.weapon.ammo).toBe(def.magSize);
    expect(w.player.weapon.spareMags).toBe(1);
  });

  it('予備がなければリロードできない', () => {
    w.player.weapon.ammo = 0;
    w.player.weapon.spareMags = 0;
    expect(startReload(w.player)).toBe(false);
    expect(needsReload(w.player)).toBe(false);
    // 弾も予備も尽きた＝投げるしかない状態
    expect(isDry(w.player)).toBe(true);
  });

  it('満タンならリロードしない', () => {
    w.player.weapon.spareMags = 2;
    expect(startReload(w.player)).toBe(false);
  });

  it('リロード中は撃てない', () => {
    w.player.weapon.ammo = 3;
    w.player.weapon.spareMags = 1;
    startReload(w.player);
    expect(tryFire(w, w.player, true)).toBe(false);
  });

  it('ショットガンは 1 トリガーで複数の弾が出る', () => {
    w.player.weapon = makeWeapon('shotgun');
    tryFire(w, w.player, true);
    expect(w.bullets.length).toBe(getWeapon('shotgun').pellets);
  });
});

describe('武器の拾得', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('素手で拾うと持ち替わり、床には何も残らない', () => {
    const pk = createPickup(w, 5, 0, makeWeapon('smg'), 0, 0);
    pickUp(w, pk.id);
    expect(w.player.weapon.id).toBe('smg');
    expect(w.pickups.length).toBe(0);
  });

  it('片手が空いていれば、元の武器は腰へ回って床には落ちない', () => {
    w.player.weapon = makeWeapon('pistol');
    const pk = createPickup(w, 5, 0, makeWeapon('shotgun'), 0, 0);
    pickUp(w, pk.id);
    expect(w.player.weapon.id).toBe('shotgun');
    expect(w.player.stowed.id).toBe('pistol');
    expect(w.pickups.length).toBe(0);
  });

  it('両手が塞がっていれば、手に持っている方だけを落とす', () => {
    // 腰の一丁は勝手に失われない。意図せず武器を無くすのが一番困る
    w.player.weapon = makeWeapon('pistol');
    w.player.stowed = makeWeapon('smg');
    const pk = createPickup(w, 5, 0, makeWeapon('shotgun'), 0, 0);
    pickUp(w, pk.id);
    expect(w.player.weapon.id).toBe('shotgun');
    expect(w.player.stowed.id).toBe('smg');
    expect(w.pickups.length).toBe(1);
    expect(w.pickups[0].weapon.id).toBe('pistol');
  });

  it('腰の一丁と同じ武器を拾うと、そちらの予備が増える', () => {
    w.player.weapon = makeWeapon('shotgun');
    w.player.stowed = makeWeapon('pistol', 9, 0);
    const pk = createPickup(w, 5, 0, makeWeapon('pistol'), 0, 0);
    pickUp(w, pk.id);
    expect(w.player.weapon.id).toBe('shotgun');
    expect(w.player.stowed.spareMags).toBeGreaterThan(0);
    expect(w.pickups.length).toBe(0);
  });

  it('1 / 2 で持ち替えると手と腰が入れ替わる', () => {
    w.player.weapon = makeWeapon('pistol');
    w.player.stowed = makeWeapon('shotgun');
    w.player.slot = 0;
    selectSlot(w, 1);
    expect(w.player.weapon.id).toBe('shotgun');
    expect(w.player.stowed.id).toBe('pistol');
    // 同じ枠をもう一度押しても何も起きない
    selectSlot(w, 1);
    expect(w.player.weapon.id).toBe('shotgun');
  });

  it('同じ武器を拾うと弾が合流する（テンポを止めずに補給する）', () => {
    w.player.weapon = makeWeapon('pistol', 2, 0);
    const pk = createPickup(w, 5, 0, makeWeapon('pistol'), 0, 0);
    pickUp(w, pk.id);
    expect(w.player.weapon.id).toBe('pistol');
    // 手持ちの残弾はそのまま、予備だけが増える
    expect(w.player.weapon.ammo).toBe(2);
    expect(w.player.weapon.spareMags).toBeGreaterThan(0);
    expect(w.pickups.length).toBe(0);
  });

  it('落ちた直後の武器はすぐには拾えない', () => {
    const pk = createPickup(w, 5, 0, makeWeapon('smg'), 0, 0.3);
    expect(pk.settleTimer).toBeGreaterThan(0);
    for (let i = 0; i < 30; i++) updatePickups(w, 1 / 60);
    expect(pk.settleTimer).toBe(0);
  });
});

describe('武器奪取', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('怯んだ敵から武器を奪うと、敵は素手になる', () => {
    const e = createEnemy(w, 20, 0, 'shotgun', Math.PI, 'shotgun');
    w.enemies.push(e);
    e.stunTimer = 1;

    doDisarm(w, e);

    expect(w.player.weapon.id).toBe('shotgun');
    expect(e.weapon.id).toBe('fists');
  });

  it('奪った武器には予備マガジンが付いてくる', () => {
    const e = createEnemy(w, 20, 0, 'pistol', Math.PI, 'pistol');
    w.enemies.push(e);
    e.stunTimer = 1;
    const enemySpare = e.weapon.spareMags;

    doDisarm(w, e);

    expect(w.player.weapon.spareMags).toBe(enemySpare + T.gunfu.disarmSpareMags);
  });

  it('奪取時に手持ちの武器は床へ落ちる', () => {
    w.player.weapon = makeWeapon('knife');
    const e = createEnemy(w, 20, 0, 'smg', Math.PI, 'smg');
    w.enemies.push(e);
    e.stunTimer = 1;

    doDisarm(w, e);

    expect(w.pickups.some((p) => p.weapon.id === 'knife')).toBe(true);
  });

  it('素手の敵からは奪えない', () => {
    const e = createEnemy(w, 20, 0, 'melee', Math.PI, 'fists');
    w.enemies.push(e);
    e.stunTimer = 1;
    doDisarm(w, e);
    expect(w.player.weapon.id).toBe('fists');
  });
});

describe('崩しの段階', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('打撃 → 怯み、怯み中に再度打撃 → 転倒', () => {
    const e = createEnemy(w, 20, 0, 'pistol', Math.PI);
    w.enemies.push(e);

    stagger(w, e, 0, 100);
    expect(e.stunTimer).toBeGreaterThan(0);
    expect(e.knockdownTimer).toBe(0);

    stagger(w, e, 0, 100);
    expect(e.knockdownTimer).toBeGreaterThan(0);
  });
});

describe('投擲', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('投げると手が空き、飛翔体が生まれる', () => {
    w.player.weapon = makeWeapon('knife');
    doThrow(w);
    expect(w.player.weapon.id).toBe('fists');
    expect(w.thrown.length).toBe(1);
  });

  it('刃物は当たった敵を倒す', () => {
    w.player.weapon = makeWeapon('knife');
    w.player.angle = 0;
    const e = createEnemy(w, 200, 0, 'pistol', Math.PI);
    w.enemies.push(e);

    doThrow(w);
    for (let i = 0; i < 60 && e.alive; i++) updateThrown(w, 1 / 60);

    expect(e.alive).toBe(false);
  });

  it('鈍器は敵を気絶させる（そこから奪取やフィニッシュへ繋がる）', () => {
    w.player.weapon = makeWeapon('bat');
    w.player.angle = 0;
    const e = createEnemy(w, 200, 0, 'pistol', Math.PI);
    w.enemies.push(e);

    doThrow(w);
    for (let i = 0; i < 60 && e.stunTimer === 0; i++) updateThrown(w, 1 / 60);

    expect(e.alive).toBe(true);
    expect(e.stunTimer).toBeGreaterThan(0);
  });

  it('投げた武器は床に落ちて拾えるようになる', () => {
    w.player.weapon = makeWeapon('bat');
    w.player.angle = 0;
    w.walls.push({ x: 300, y: -100, w: 20, h: 200 });
    w.markGeometryDirty();

    doThrow(w);
    for (let i = 0; i < 120 && w.thrown.length > 0; i++) updateThrown(w, 1 / 60);

    expect(w.pickups.some((p) => p.weapon.id === 'bat')).toBe(true);
  });

  it('素手では投げられない', () => {
    doThrow(w);
    expect(w.thrown.length).toBe(0);
  });
});

describe('人間盾', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('掴むと敵がプレイヤーの正面に固定される', () => {
    const e = createEnemy(w, 20, 0, 'pistol', Math.PI);
    w.enemies.push(e);
    w.player.angle = 0;

    doGrab(w, e);
    updateShield(w, 1 / 60);

    expect(w.player.shieldId).toBe(e.id);
    expect(e.state).toBe('grabbed');
    expect(e.x).toBeGreaterThan(w.player.x);
    expect(Math.abs(e.y - w.player.y)).toBeLessThan(1);
  });

  it('数秒で振りほどかれる', () => {
    const e = createEnemy(w, 20, 0, 'pistol', Math.PI);
    w.enemies.push(e);
    doGrab(w, e);

    for (let i = 0; i < 60 * 10 && w.player.shieldId !== 0; i++) {
      updateShield(w, 1 / 60);
    }

    expect(w.player.shieldId).toBe(0);
    expect(e.alive).toBe(true);
    expect(e.regrabCooldown).toBeGreaterThan(0);
  });

  it('投げ飛ばすと転倒状態で滑っていく', () => {
    const e = createEnemy(w, 20, 0, 'pistol', Math.PI);
    w.enemies.push(e);
    w.player.angle = 0;
    doGrab(w, e);

    doRelease(w, true);

    expect(w.player.shieldId).toBe(0);
    expect(e.knockdownTimer).toBeGreaterThan(0);
    expect(e.vx).toBeGreaterThan(0);
  });
});
