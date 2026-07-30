/**
 * 巻き込まれる側と、倒れたあとの敵。
 *
 * この 2 つは「敵を全滅させる」以外の出来事が場に残ることで成立している。
 *   - 客は撃たれれば死ぬ。撃つ前に部屋を見る理由がここにある
 *   - 倒れた敵は這って逃げる。とどめを刺すには追う必要がある
 *
 * どちらも黙って壊れる類の機能（客が壁に埋まる、這った敵が動かない）なので、
 * 挙動そのものをここで固定する。
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { World } from '../src/world/world';
import { createActor, createBullet, createEnemy, createPlayer } from '../src/entities/factory';
import { updateBullets } from '../src/systems/bullets';
import { killActor, updateActors, updatePlayer } from '../src/systems/player';
import { updateKnockdownSlide } from '../src/systems/actions';
import { knockdown } from '../src/systems/damage';
import { finishPunch, startFinish, updateFinisher } from '../src/systems/gunfu';
import { setDifficulty } from '../src/config/difficulty';
import { T } from '../src/config/tuning';
import { Input } from '../src/core/input';
import type { Actor, Enemy } from '../src/world/types';

const DT = 1 / 60;

function makeWorld(): World {
  const w = new World();
  setDifficulty('hotline');
  w.player = createPlayer(w, 0, 0, 'pistol');
  w.bounds = { x: -2000, y: -2000, w: 4000, h: 4000 };
  return w;
}

/**
 * DOM を触らない入力の代役。
 * @param move 押し続けている移動方向
 */
function stubInput(move = { x: 0, y: 0 }): Input {
  return {
    isDown: () => false,
    wasPressed: () => false,
    wasReleased: () => false,
    moveVector: () => move,
    sensitivity: 1,
  } as unknown as Input;
}

describe('巻き込まれる側', () => {
  let w: World;
  let a: Actor;

  beforeEach(() => {
    w = makeWorld();
    a = createActor(w, 200, 0, 'guest', 0, false, '', false, true);
  });

  it('銃声が上がるまでは動かない', () => {
    const x0 = a.x;
    for (let i = 0; i < 30; i++) updateActors(w, DT);
    expect(a.x).toBe(x0);
    expect(a.panic).toBe(0);
  });

  it('プレイヤーが撃つと逃げ出す', () => {
    w.playerFired = true;
    updateActors(w, DT);
    expect(a.panic).toBeGreaterThan(0);

    // プレイヤーから離れる向きへ動く
    const d0 = Math.hypot(a.x - w.player.x, a.y - w.player.y);
    for (let i = 0; i < 30; i++) updateActors(w, DT);
    const d1 = Math.hypot(a.x - w.player.x, a.y - w.player.y);
    expect(d1).toBeGreaterThan(d0);
  });

  it('敵が戦闘状態に入っただけでも逃げ出す', () => {
    const e = createEnemy(w, 400, 0, 'pistol', Math.PI);
    e.state = 'combat';
    w.enemies.push(e);
    updateActors(w, DT);
    expect(a.panic).toBeGreaterThan(0);
  });

  it('逃げ出したら話しかけられなくなる', () => {
    a.talk = true;
    w.playerFired = true;
    updateActors(w, DT);
    expect(a.talk).toBe(false);
  });

  it('流れ弾で死ぬ。死体は残るがスコアは入らない', () => {
    createBullet(w, 100, 0, 0, 900, w.player.id, true, 'pistol', 22, false);
    for (let i = 0; i < 20 && a.alive; i++) updateBullets(w, DT);
    expect(a.alive).toBe(false);
    expect(w.corpses.some((c) => c.type === 'civilian')).toBe(true);
    expect(w.score).toBe(0);
    expect(w.combo).toBe(0);
  });

  it('話すだけの相手には弾が当たらない', () => {
    // 犬や案内役まで撃てると、事故で物語が進まなくなる
    const guide = createActor(w, 600, 0, 'winston', 0, true, 'winston', false, false);
    createBullet(w, 500, 0, 0, 900, w.player.id, true, 'pistol', 22, false);
    for (let i = 0; i < 20; i++) updateBullets(w, DT);
    expect(guide.alive).toBe(true);
  });

  it('二度殺しても死体は増えない', () => {
    killActor(w, a, 0);
    killActor(w, a, 0);
    expect(w.corpses.length).toBe(1);
  });
});

describe('倒れた敵は這って逃げる', () => {
  let w: World;
  let e: Enemy;

  beforeEach(() => {
    w = makeWorld();
    e = createEnemy(w, 60, 0, 'pistol', Math.PI);
    w.enemies.push(e);
  });

  it('滑りが止まると這い始める', () => {
    knockdown(w, e, 0, 400);
    // 滑っている間は這っていない
    updateKnockdownSlide(w, DT);
    expect(e.crawling).toBe(false);

    e.vx = 0;
    e.vy = 0;
    updateKnockdownSlide(w, DT);
    expect(e.crawling).toBe(true);
  });

  it('プレイヤーから離れる方向へ進み、血の跡を残す', () => {
    knockdown(w, e, 0, 0);
    const x0 = e.x;
    for (let i = 0; i < 60; i++) updateKnockdownSlide(w, DT);
    expect(e.x).toBeGreaterThan(x0);
    expect(w.events.fx.some((f) => f.kind === 'bleed')).toBe(true);
  });

  it('倒れていない敵は這わない', () => {
    const x0 = e.x;
    for (let i = 0; i < 30; i++) updateKnockdownSlide(w, DT);
    expect(e.x).toBe(x0);
    expect(e.crawling).toBe(false);
  });
});

/**
 * とどめは手にしているものでまるごと変わる。
 *
 *   素手 … 馬乗りになって連打で殴る。時間が掛かる
 *   刃物 … 刺して一発
 *   鈍器 … 叩いて一発
 *   銃   … 弾を 1 発使って一発
 *
 * 素手だけが長いことに意味がある。ここが「武器を持っているかどうか」の
 * 値段になっていて、それが崩れると武器を拾う理由が一つ減る。
 */
describe('とどめ', () => {
  let w: World;
  let e: Enemy;

  beforeEach(() => {
    w = makeWorld();
    e = createEnemy(w, 20, 0, 'pistol', Math.PI);
    w.enemies.push(e);
    knockdown(w, e, 0, 0);
  });

  /** 素手にする */
  function bareHanded(): void {
    w.player.weapon = { id: 'fists', ammo: 0, spareMags: 0 };
  }

  /** 受付まで待って 1 回殴る */
  function punch(): void {
    updateFinisher(w, T.finisher.windup + 0.001);
    finishPunch(w);
  }

  it('始めた瞬間には死なない', () => {
    startFinish(w, e);
    expect(e.alive).toBe(true);
    expect(w.player.finishId).toBe(e.id);
  });

  describe('素手は連打', () => {
    beforeEach(bareHanded);

    it('時間が経つだけでは死なない。押さえ込んでいるだけ', () => {
      startFinish(w, e);
      expect(w.player.finishMash).toBe(true);
      // 連打の猶予いっぱいまで、殴らずに待つ
      for (let i = 0; i < 60; i++) updateFinisher(w, DT);
      expect(e.alive).toBe(true);
    });

    it('規定回数を殴りきると死ぬ', () => {
      startFinish(w, e);
      for (let i = 0; i < T.finisher.hits; i++) punch();
      expect(e.alive).toBe(false);
      expect(w.player.finishId).toBe(0);
    });

    it('途中の一打では血だけが出る', () => {
      startFinish(w, e);
      punch();
      expect(w.events.fx.some((f) => f.kind === 'pummel')).toBe(true);
      expect(e.alive).toBe(true);
    });

    it('受付間隔より速い連打は数えない', () => {
      // 押しっぱなしや連打器で一瞬で終わると、間を置いた意味が消える
      startFinish(w, e);
      updateFinisher(w, T.finisher.windup + 0.001);
      for (let i = 0; i < 20; i++) finishPunch(w);
      expect(w.player.finishHits).toBe(T.finisher.hits - 1);
      expect(e.alive).toBe(true);
    });

    it('手が止まると振りほどかれる', () => {
      // 押さえ込んだまま無限に固まれてしまうと、無防備な数秒という代償が消える
      startFinish(w, e);
      punch();
      updateFinisher(w, T.finisher.mashGrace + 0.01);
      expect(w.player.finishId).toBe(0);
      expect(e.alive).toBe(true);
      // 逃げられる状態に戻っている
      expect(e.pinned).toBe(false);
      expect(e.knockdownTimer).toBeGreaterThan(0);
    });

    it('左クリックの連打で殺せる', () => {
      // updatePlayer を通した経路。ここが実際に指で触る道
      startFinish(w, e);
      const mashing = stubInput();
      (mashing as unknown as { wasPressed: (a: string) => boolean }).wasPressed = (a) =>
        a === 'attack';
      for (let i = 0; i < 90 && e.alive; i++) updatePlayer(w, mashing, DT, 0, 0);
      expect(e.alive).toBe(false);
    });

    it('とどめの最中は、移動を入れ続けても一歩も動かない', () => {
      // 「その場から動けない」がこの数秒の危うさの正体なので、
      // 速度を 0 にしているだけでは足りない。座標そのものが動かないことを見る
      startFinish(w, e);
      const before = { x: w.player.x, y: w.player.y };
      const input = stubInput({ x: -1, y: 0 });
      for (let i = 0; i < 30; i++) updatePlayer(w, input, DT, -999, 0);
      expect(w.player.x).toBe(before.x);
      expect(w.player.y).toBe(before.y);
      // まだ終わっていない
      expect(w.player.finishId).toBe(e.id);
    });

    it('とどめの最中に押されても位置が戻る', () => {
      // 弾のノックバックや味方の押し合いで動かされないこと
      startFinish(w, e);
      const before = { x: w.player.x, y: w.player.y };
      w.player.x += 40;
      w.player.y -= 25;
      updatePlayer(w, stubInput(), DT, 0, 0);
      expect(w.player.x).toBe(before.x);
      expect(w.player.y).toBe(before.y);
    });

    it('押さえ込んでいる相手も動かない', () => {
      startFinish(w, e);
      const ex = e.x;
      const ey = e.y;
      const input = stubInput();
      for (let i = 0; i < 30; i++) {
        updatePlayer(w, input, DT, 0, 0);
        updateKnockdownSlide(w, DT);
      }
      expect(e.x).toBe(ex);
      expect(e.y).toBe(ey);
      expect(e.crawling).toBe(false);
    });
  });

  describe('武器なら一発', () => {
    it('ナイフは刺して一発', () => {
      w.player.weapon = { id: 'knife', ammo: 0, spareMags: 0 };
      startFinish(w, e);
      expect(w.player.finishStyle).toBe('stab');
      expect(w.player.finishMash).toBe(false);
      updateFinisher(w, T.finisher.strikeWindup + 0.001);
      expect(e.alive).toBe(false);
    });

    it('鈍器も一発', () => {
      w.player.weapon = { id: 'bat', ammo: 0, spareMags: 0 };
      startFinish(w, e);
      expect(w.player.finishStyle).toBe('bash');
      updateFinisher(w, T.finisher.strikeWindup + 0.001);
      expect(e.alive).toBe(false);
    });

    it('銃は弾を 1 発使って撃ち殺す', () => {
      w.player.weapon = { id: 'pistol', ammo: 5, spareMags: 0 };
      startFinish(w, e);
      expect(w.player.finishStyle).toBe('execute');
      updateFinisher(w, T.finisher.strikeWindup + 0.001);
      expect(e.alive).toBe(false);
      expect(w.player.weapon.ammo).toBe(4);
      // 銃声なので他の部屋を呼ぶ。速く済ませた代償
      expect(w.playerFired).toBe(true);
    });

    it('弾切れの銃は連打になる', () => {
      // 銃床で殴るしかない。素手と同じ値段を払う
      w.player.weapon = { id: 'pistol', ammo: 0, spareMags: 0 };
      startFinish(w, e);
      expect(w.player.finishStyle).toBe('pummel');
      expect(w.player.finishMash).toBe(true);
      updateFinisher(w, T.finisher.strikeWindup + 0.001);
      expect(e.alive).toBe(true);
    });

    it('溜めきる前には死なない', () => {
      w.player.weapon = { id: 'knife', ammo: 0, spareMags: 0 };
      startFinish(w, e);
      updateFinisher(w, T.finisher.strikeWindup * 0.5);
      expect(e.alive).toBe(true);
    });
  });

  it('相手が先に消えたら黙って中断する', () => {
    startFinish(w, e);
    e.alive = false;
    updateFinisher(w, DT);
    expect(w.player.finishId).toBe(0);
  });
});
