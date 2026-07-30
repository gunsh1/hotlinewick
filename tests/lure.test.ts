/**
 * 見つかってから撃たれるまでの間、と、忘れられること。
 *
 * この 2 つは同じことの表と裏になっている。
 *
 *   - 見えた瞬間に撃たれるなら、部屋を覗く意味が無い。
 *     覗いた時点で死んでいるので、覗かずに突っ込むのと変わらない
 *   - 忘れてくれないなら、音で引きつけて通り抜けることができない。
 *     一度騒いだ部屋は永久に固まり、やり直す以外の答えが消える
 *
 * どちらも「静かに進む」という遊び方が成立するかどうかを決めている。
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { World } from '../src/world/world';
import { createEnemy, createPlayer, createThrown } from '../src/entities/factory';
import { updateEnemies } from '../src/systems/ai/brain';
import { updateThrown } from '../src/systems/actions';
import { resetNav } from '../src/systems/ai/navgrid';
import { setDifficulty } from '../src/config/difficulty';
import { T } from '../src/config/tuning';
import type { Enemy } from '../src/world/types';

const DT = 1 / 60;

function room(): World {
  const w = new World();
  setDifficulty('hotline');
  w.bounds = { x: 0, y: 0, w: 900, h: 600 };
  w.markGeometryDirty();
  w.player = createPlayer(w, 200, 300, 'pistol');
  return w;
}

/** 1 フレーム進める。音は前フレームの分が配信される */
function step(w: World, dt = DT): void {
  w.events.flushSounds();
  updateEnemies(w, dt);
  updateThrown(w, dt);
  w.time += dt;
  w.events.clearFx();
}

beforeEach(() => resetNav());

describe('見つけてから撃つまでに間がある', () => {
  /** プレイヤーの方を向いて立っている拳銃持ち */
  function watcher(w: World): Enemy {
    const e = createEnemy(w, 500, 300, 'pistol', Math.PI, 'pistol');
    w.enemies.push(e);
    return e;
  }

  it('初めて見つけた時は反応時間ぶん撃たない', () => {
    const w = room();
    const e = watcher(w);
    step(w);
    expect(e.seesPlayer).toBe(true);
    expect(e.reactionTimer).toBeGreaterThan(0);
    expect(w.bullets.length).toBe(0);
  });

  it('反応時間を過ぎれば撃つ', () => {
    const w = room();
    watcher(w);
    for (let i = 0; i < 60 && w.bullets.length === 0; i++) step(w);
    expect(w.bullets.length).toBeGreaterThan(0);
  });

  it('見失った相手を捉え直した時も、必ず間を置く', () => {
    // ここが本題。交戦中の敵は物陰から出た瞬間に 0 フレームで撃ってくる。
    // 「見えた」と「撃った」が同じフレームだと避ける余地がどこにも無い
    const w = room();
    const e = watcher(w);

    // まず撃たせて、交戦状態を確立する
    for (let i = 0; i < 60 && w.bullets.length === 0; i++) step(w);
    w.bullets.length = 0;

    // 物陰に入る（視界の外へ）。状態は combat のまま
    w.player.x = -5000;
    for (let i = 0; i < 30; i++) step(w);
    expect(e.seesPlayer).toBe(false);
    expect(e.state).toBe('combat');

    // 物陰から出た。この 1 フレームでは撃たれない
    w.player.x = 200;
    step(w);
    expect(e.seesPlayer).toBe(true);
    expect(e.reactionTimer).toBeGreaterThan(0);
    expect(w.bullets.length).toBe(0);
  });

  it('捉え直しの猶予は 0.1 秒ほど。長すぎない', () => {
    // 猶予が長いと、遮蔽から出入りするだけで安全になってしまう
    expect(T.enemy.reacquireTime).toBeGreaterThanOrEqual(0.08);
    expect(T.enemy.reacquireTime).toBeLessThanOrEqual(0.2);
  });
});

describe('しばらくすると忘れる', () => {
  it('見失って探しても見つからなければ、こちらを忘れる', () => {
    const w = room();
    const e = createEnemy(w, 500, 300, 'pistol', Math.PI, 'pistol');
    w.enemies.push(e);
    step(w);
    expect(e.hasTarget).toBe(true);

    w.player.x = -5000;
    // 見失う時間 + 探す時間ぶん
    const frames = Math.ceil((T.enemy.loseSightTime + T.enemy.searchTime + 1) * 60);
    for (let i = 0; i < frames; i++) step(w);

    expect(e.hasTarget).toBe(false);
    expect(e.state).not.toBe('combat');
  });

  it('引っ張り出された敵は持ち場へ帰る', () => {
    const w = room();
    const e = createEnemy(w, 700, 300, 'pistol', 0, 'pistol');
    w.enemies.push(e);
    const home = { x: e.homeX, y: e.homeY };

    // 音で呼び出したことにする
    e.state = 'investigate';
    e.investigateX = 400;
    e.investigateY = 300;
    w.player.x = -5000;

    // 調査 → 探索 → 帰還。20 秒あれば戻り切る
    for (let i = 0; i < 1200; i++) step(w);

    expect(Math.hypot(e.x - home.x, e.y - home.y)).toBeLessThan(T.enemy.returnDist + 6);
    expect(e.state).toBe('idle');
  });

  it('巡回する敵は巡回に戻る（持ち場へは帰らない）', () => {
    const w = room();
    const e = createEnemy(w, 700, 300, 'pistol', 0, 'pistol', [
      { x: 700, y: 300 },
      { x: 700, y: 500 },
    ]);
    w.enemies.push(e);
    e.state = 'search';
    w.player.x = -5000;
    for (let i = 0; i < Math.ceil((T.enemy.searchTime + 0.5) * 60); i++) step(w);
    expect(e.state).toBe('patrol');
  });
});

describe('物を投げて引きつける', () => {
  /**
   * (x, y) にバットを落とす。
   * 寿命を切って着地させるので、飛翔経路ではなく
   * 「落ちた音が何を起こすか」だけを見る形になる。
   */
  function dropBat(w: World, x: number, y: number): void {
    const t = createThrown(w, x, y, 0, { id: 'bat', ammo: 0, spareMags: 0 }, 1, true);
    t.life = 0.0001;
  }

  it('落ちた音の方へ様子を見に行く', () => {
    const w = room();
    // 敵は部屋の右で外を向いている。落ちた場所は視界の外
    const e = createEnemy(w, 700, 380, 'pistol', 0, 'pistol');
    w.enemies.push(e);
    w.player.x = -5000;
    expect(e.state).toBe('idle');

    dropBat(w, 620, 500);
    for (let i = 0; i < 120; i++) step(w);

    expect(e.state === 'investigate' || e.state === 'search').toBe(true);
    // 音の方（下）へ動いている
    expect(e.y).toBeGreaterThan(410);
  });

  it('囮では自分の位置を知られない', () => {
    // 銃声と違い、投げた物の音は「敵対者がそこにいる」情報にはならない。
    // ここが分かれていないと、囮を使うたびに居場所を教えることになる
    const w = room();
    const e = createEnemy(w, 700, 380, 'pistol', 0, 'pistol');
    w.enemies.push(e);
    w.player.x = -5000;

    dropBat(w, 620, 500);
    for (let i = 0; i < 120; i++) step(w);

    expect(e.hasTarget).toBe(false);
  });

  it('遠くに落ちた音は届かない', () => {
    // 囮が階全体を動かしてしまうと、静かに進むという遊びが消える
    const w = room();
    const e = createEnemy(w, 700, 380, 'pistol', 0, 'pistol');
    w.enemies.push(e);
    w.player.x = -5000;

    dropBat(w, 60, 100);
    for (let i = 0; i < 120; i++) step(w);

    expect(e.state).toBe('idle');
  });
});
