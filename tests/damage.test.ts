/**
 * 被弾解決。このゲームのルールの核なので、判定順序を固定する。
 *   1. ライフルはスーツを無視して即死
 *   2. 正面 + 構え完了 + 未崩壊 ならスーツが吸収
 *   3. それ以外は即死
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { World } from '../src/world/world';
import { createEnemy, createPlayer } from '../src/entities/factory';
import { absorbWithSuit, canGuardAbsorb, isArmorBlocked, killEnemy } from '../src/systems/damage';
import { updateBullets } from '../src/systems/bullets';
import { tryFire } from '../src/systems/shooting';
import { T } from '../src/config/tuning';
import { setDifficulty } from '../src/config/difficulty';
import { getWeapon } from '../src/config/weapons';
import { makeWeapon } from '../src/entities/factory';

function makeWorld(): World {
  const w = new World();
  setDifficulty('hotline');
  w.player = createPlayer(w, 0, 0);
  w.bounds = { x: -2000, y: -2000, w: 4000, h: 4000 };
  return w;
}

/** プレイヤーを右向きにガードさせる */
function guardRight(w: World): void {
  w.player.angle = 0;
  w.player.guarding = true;
  w.player.guardRaise = T.suit.raiseTime + 0.1;
}

describe('canGuardAbsorb', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('正面からの攻撃は防げる', () => {
    guardRight(w);
    expect(canGuardAbsorb(w, 200, 0)).toBe(true);
  });

  it('背面からは防げない', () => {
    guardRight(w);
    expect(canGuardAbsorb(w, -200, 0)).toBe(false);
  });

  it('側面からは防げない', () => {
    guardRight(w);
    expect(canGuardAbsorb(w, 0, 200)).toBe(false);
  });

  it('構え途中では防げない', () => {
    w.player.angle = 0;
    w.player.guarding = true;
    w.player.guardRaise = T.suit.raiseTime * 0.4;
    expect(canGuardAbsorb(w, 200, 0)).toBe(false);
  });

  it('崩れている間は防げない', () => {
    guardRight(w);
    w.player.suitBroken = true;
    expect(canGuardAbsorb(w, 200, 0)).toBe(false);
  });

  it('ガードしていなければ防げない', () => {
    w.player.angle = 0;
    expect(canGuardAbsorb(w, 200, 0)).toBe(false);
  });
});

describe('スーツの耐久', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('拳銃弾を数発受けると崩れる', () => {
    guardRight(w);
    const dmg = getWeapon('pistol').suitDamage;
    const hits = Math.ceil(w.player.suitMax / dmg);
    for (let i = 0; i < hits; i++) {
      absorbWithSuit(w, dmg, 10, 0, 0);
    }
    expect(w.player.suitBroken).toBe(true);
    expect(w.player.suitIntegrity).toBe(0);
    // 崩れてもプレイヤーは生きている
    expect(w.player.alive).toBe(true);
  });

  it('ショットガンは 1 発でスーツを崩す（強力な銃には弱い）', () => {
    guardRight(w);
    absorbWithSuit(w, getWeapon('shotgun').suitDamage, 10, 0, 0);
    expect(w.player.suitBroken).toBe(true);
    expect(w.player.alive).toBe(true);
  });
});

describe('弾とプレイヤー', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  /** 敵に指定武器を持たせ、プレイヤーへ 1 発撃たせる */
  function shootAtPlayer(weaponId: string, fromX: number, fromY: number): void {
    const e = createEnemy(w, fromX, fromY, 'pistol', 0);
    e.weapon = makeWeapon(weaponId);
    e.angle = Math.atan2(w.player.y - fromY, w.player.x - fromX);
    w.enemies.push(e);
    tryFire(w, e, false);
    // 弾が届くまで進める
    for (let i = 0; i < 40 && w.player.alive && w.bullets.length > 0; i++) {
      updateBullets(w, 1 / 60);
    }
  }

  it('無防備なら拳銃 1 発で死ぬ', () => {
    shootAtPlayer('pistol', 200, 0);
    expect(w.player.alive).toBe(false);
  });

  it('正面ガードなら拳銃弾を耐える', () => {
    guardRight(w);
    const before = w.player.suitIntegrity;
    shootAtPlayer('pistol', 200, 0);
    expect(w.player.alive).toBe(true);
    expect(w.player.suitIntegrity).toBeLessThan(before);
  });

  it('背後からの弾はガードしていても死ぬ', () => {
    guardRight(w);
    shootAtPlayer('pistol', -200, 0);
    expect(w.player.alive).toBe(false);
  });

  it('ライフルはガードを貫通して死ぬ', () => {
    guardRight(w);
    shootAtPlayer('rifle', 300, 0);
    expect(w.player.alive).toBe(false);
  });

  it('壁の向こうからの弾は当たらない', () => {
    guardRight(w);
    w.walls.push({ x: 100, y: -100, w: 20, h: 200 });
    w.markGeometryDirty();
    shootAtPlayer('pistol', 300, 0);
    expect(w.player.alive).toBe(true);
  });
});

describe('重装敵の正面装甲', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('正面からの弾は弾かれる', () => {
    const e = createEnemy(w, 0, 0, 'heavy', 0);
    expect(isArmorBlocked(e, 200, 0)).toBe(true);
  });

  it('背後からは通る', () => {
    const e = createEnemy(w, 0, 0, 'heavy', 0);
    expect(isArmorBlocked(e, -200, 0)).toBe(false);
  });

  it('怯んでいる間は装甲が働かない（崩してから倒す）', () => {
    const e = createEnemy(w, 0, 0, 'heavy', 0);
    e.stunTimer = 0.5;
    expect(isArmorBlocked(e, 200, 0)).toBe(false);
  });

  it('転倒中も装甲が働かない', () => {
    const e = createEnemy(w, 0, 0, 'heavy', 0);
    e.knockdownTimer = 1;
    expect(isArmorBlocked(e, 200, 0)).toBe(false);
  });

  it('重装以外は装甲を持たない', () => {
    const e = createEnemy(w, 0, 0, 'pistol', 0);
    expect(isArmorBlocked(e, 200, 0)).toBe(false);
  });
});

describe('撃破処理', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('倒すと武器を落とし、コンボが増える', () => {
    const e = createEnemy(w, 100, 0, 'pistol', 0, 'pistol');
    w.enemies.push(e);
    killEnemy(w, e, 'bullet', 0);
    expect(e.alive).toBe(false);
    expect(w.pickups.length).toBe(1);
    expect(w.pickups[0].weapon.id).toBe('pistol');
    expect(w.combo).toBe(1);
    expect(w.kills).toBe(1);
    expect(w.corpses.length).toBe(1);
  });

  it('素手の敵は武器を落とさない', () => {
    const e = createEnemy(w, 100, 0, 'melee', 0, 'fists');
    w.enemies.push(e);
    killEnemy(w, e, 'melee', 0);
    expect(w.pickups.length).toBe(0);
  });

  it('連続で倒すとコンボが伸びる', () => {
    for (let i = 0; i < 3; i++) {
      const e = createEnemy(w, 100 + i * 10, 0, 'melee', 0, 'fists');
      w.enemies.push(e);
      killEnemy(w, e, 'melee', 0);
    }
    expect(w.combo).toBe(3);
    expect(w.maxCombo).toBe(3);
  });

  it('人間盾にしていた敵を倒すと掴みが解除される', () => {
    const e = createEnemy(w, 20, 0, 'pistol', 0);
    w.enemies.push(e);
    w.player.shieldId = e.id;
    killEnemy(w, e, 'bullet', 0);
    expect(w.player.shieldId).toBe(0);
  });
});
