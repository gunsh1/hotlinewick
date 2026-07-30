/**
 * 敵が壁を認識するか。
 *
 * それまでの敵は「目標の方へ進み、塞がっていたら左右にずらす」だけで、
 * **部屋を回り込むことができなかった**。隣の部屋で銃声が鳴っても壁に
 * 張り付いたままになり、こちらは壁一枚を挟んで立っているだけで安全だった。
 *
 * ここで見るのは「本当に辿り着けるか」の一点。
 * 経路探索の内部（距離場・格子の目）ではなく、
 * **時間を進めた結果として敵がこちらへ来るか**を検査する。
 * 実装を替えても、この検査は同じ意味で通るべきもの。
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { World } from '../src/world/world';
import { createEnemy, createPlayer } from '../src/entities/factory';
import { updateEnemies } from '../src/systems/ai/brain';
import { navigate, resetNav } from '../src/systems/ai/navgrid';
import { setDifficulty } from '../src/config/difficulty';
import type { Enemy, Rect } from '../src/world/types';

const DT = 1 / 60;

/**
 * 縦の壁で二部屋に分け、上端だけ開けた世界。
 * 敵は右の部屋、プレイヤーは左の部屋にいる。
 * 直進すると壁に当たるので、上の隙間まで回り込むしかない。
 */
function twoRooms(gap: 'top' | 'none'): World {
  const w = new World();
  setDifficulty('hotline');
  w.bounds = { x: 0, y: 0, w: 800, h: 600 };

  const walls: Rect[] = [
    { x: 0, y: 0, w: 800, h: 20 },
    { x: 0, y: 580, w: 800, h: 20 },
    { x: 0, y: 0, w: 20, h: 600 },
    { x: 780, y: 0, w: 20, h: 600 },
  ];
  if (gap === 'top') {
    // 仕切り。y 20..120 だけ空ける
    walls.push({ x: 390, y: 120, w: 20, h: 460 });
  } else {
    walls.push({ x: 390, y: 20, w: 20, h: 560 });
  }
  w.walls = walls;
  w.markGeometryDirty();

  w.player = createPlayer(w, 150, 480, 'pistol');
  return w;
}

function addChaser(w: World, x: number, y: number): Enemy {
  const e = createEnemy(w, x, y, 'melee', Math.PI, 'bat');
  // 既にこちらの位置を知っている状態から始める。
  // 見つける過程はここの検査対象ではない
  e.state = 'combat';
  e.hasTarget = true;
  e.lastKnownX = w.player.x;
  e.lastKnownY = w.player.y;
  e.lastKnownAge = 0;
  e.reactionTimer = 0;
  w.enemies.push(e);
  return e;
}

beforeEach(() => resetNav());

describe('壁を回り込む', () => {
  it('直進できない相手のところへ、隙間を通って辿り着く', () => {
    const w = twoRooms('top');
    const e = addChaser(w, 650, 480);
    const start = Math.hypot(e.x - w.player.x, e.y - w.player.y);

    // 10 秒ぶん進める。見るのは「最も近づいた距離」。
    // 辿り着いた後どうするか（殴る・諦めて帰る）はここの検査対象ではないので、
    // 最後の位置で測ると、到着後の行動を変えるたびにこの検査が壊れる
    let closest = start;
    let crossed = false;
    for (let i = 0; i < 600; i++) {
      updateEnemies(w, DT);
      closest = Math.min(closest, Math.hypot(e.x - w.player.x, e.y - w.player.y));
      if (e.x < 390) crossed = true;
    }

    expect(
      closest,
      `壁を回り込めていない（${Math.round(start)} → ${Math.round(closest)}）`,
    ).toBeLessThan(120);
    // 仕切りの左側まで来ている
    expect(crossed).toBe(true);
  });

  it('壁に張り付いて止まらない', () => {
    const w = twoRooms('top');
    const e = addChaser(w, 650, 480);
    for (let i = 0; i < 120; i++) updateEnemies(w, DT);
    // 2 秒あれば隙間へ向かって上へ動き出している
    expect(e.y).toBeLessThan(430);
  });

  it('完全に隔てられていれば諦める（無限に壁を押さない）', () => {
    const w = twoRooms('none');
    const e = addChaser(w, 650, 480);
    for (let i = 0; i < 300; i++) updateEnemies(w, DT);
    // 壁を越えることは無い
    expect(e.x).toBeGreaterThan(400);
  });
});

describe('navigate()', () => {
  it('見通せるなら、そのまま目標の方向を返す', () => {
    const w = twoRooms('top');
    const a = navigate(w, 100, 480, 300, 480, 11);
    expect(a).not.toBeNull();
    // ほぼ真右
    expect(Math.abs(a!)).toBeLessThan(0.2);
  });

  it('壁の向こうなら、迂回する方向を返す', () => {
    const w = twoRooms('top');
    // 右の部屋の下から、左の部屋の下へ。上の隙間へ向かうはず
    const a = navigate(w, 650, 480, 150, 480, 11);
    expect(a).not.toBeNull();
    // 上向き成分がある（y が減る方向）
    expect(Math.sin(a!)).toBeLessThan(0);
  });

  it('道が無ければ null を返す', () => {
    const w = twoRooms('none');
    expect(navigate(w, 650, 480, 150, 480, 11)).toBeNull();
  });

  it('ドアが開くと経路が変わる', () => {
    const w = twoRooms('none');
    expect(navigate(w, 650, 480, 150, 480, 11)).toBeNull();

    // 仕切りに穴を空けて、地形が変わったことを伝える
    w.walls = w.walls.filter((r) => !(r.x === 390 && r.h === 560));
    w.walls.push({ x: 390, y: 20, w: 20, h: 200 });
    w.walls.push({ x: 390, y: 340, w: 20, h: 240 });
    w.markGeometryDirty();

    expect(navigate(w, 650, 480, 150, 480, 11)).not.toBeNull();
  });
});
