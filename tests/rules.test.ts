/**
 * コンチネンタルの掟と、そこから派生する場面ごとのルール。
 *
 *   館内では撃てない → 破ると失敗
 *   パーキンスが破る → スクリプトが解禁する
 *   音の大きい場所  → 銃声が届かない
 *   負傷            → 遅い / スーツが出せない
 *
 * どれも「普段と違う」ことが要なので、普段の挙動と一緒に固定する。
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { World } from '../src/world/world';
import { createEnemy, createPlayer } from '../src/entities/factory';
import { loadLevel } from '../src/levels/loader';
import { killEnemy } from '../src/systems/damage';
import { tryFire } from '../src/systems/shooting';
import { ScriptRunner, type ScriptHost } from '../src/story/runner';
import { setDifficulty } from '../src/config/difficulty';
import { CAMPAIGN } from '../src/levels/campaign';
import { T } from '../src/config/tuning';

function makeWorld(): World {
  const w = new World();
  setDifficulty('hotline');
  w.player = createPlayer(w, 0, 0, 'pistol');
  w.bounds = { x: -2000, y: -2000, w: 4000, h: 4000 };
  return w;
}

/** 何もしない ScriptHost。ルールの検査には画面が要らない */
function nullHost(): ScriptHost {
  return {
    startDialogue: () => undefined,
    dialogueActive: () => false,
    startCard: () => undefined,
    cardActive: () => false,
    setCameraTarget: () => undefined,
    setFade: () => undefined,
    shake: () => undefined,
    playSound: () => undefined,
    endScene: () => undefined,
  };
}

describe('コンチネンタルの掟', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
    w.noKilling = true;
    w.ruleText = 'テスト';
  });

  it('撃った時点で破ったことになる', () => {
    tryFire(w, w.player, true);
    expect(w.ruleBroken).toBe(true);
  });

  it('殺した時点でも破ったことになる', () => {
    const e = createEnemy(w, 200, 0, 'pistol', Math.PI, 'pistol');
    w.enemies.push(e);
    killEnemy(w, e, 'melee', 0);
    expect(w.ruleBroken).toBe(true);
  });

  it('敵の発砲では破れない（相手が破っただけ）', () => {
    const e = createEnemy(w, 200, 0, 'pistol', Math.PI, 'pistol');
    w.enemies.push(e);
    tryFire(w, e, false);
    expect(w.ruleBroken).toBe(false);
  });

  it('掟が無ければ何をしても破れない', () => {
    w.noKilling = false;
    tryFire(w, w.player, true);
    expect(w.ruleBroken).toBe(false);
  });

  it('スクリプトの unlockRule で解禁される', () => {
    const r = new ScriptRunner(nullHost());
    r.load({ triggers: [{ when: { at: 'start' }, then: [{ do: 'unlockRule' }] }] });
    r.update(w, 1 / 60);
    expect(w.noKilling).toBe(false);
    w.player.fireCooldown = 0;
    tryFire(w, w.player, true);
    expect(w.ruleBroken).toBe(false);
  });
});

describe('音を潰した場所', () => {
  it('soundMul がレベルから読み込まれる', () => {
    const w = new World();
    setDifficulty('hotline');
    const floor = CAMPAIGN[2].areas.find((a) => a.rules?.soundMul);
    expect(floor, 'soundMul を持つエリアが無い').toBeTruthy();
    loadLevel(w, floor!);
    expect(w.soundMul).toBeLessThan(1);
  });

  it('発砲音の半径が soundMul の分だけ縮む', () => {
    const w = makeWorld();
    w.soundMul = 0.3;
    tryFire(w, w.player, true);
    w.events.flushSounds();
    const s = w.events.sounds.find((e) => e.kind === 'gunshot');
    expect(s, '銃声が出ていない').toBeTruthy();
    // 難易度倍率が掛かるので、素の値との比だけを見る
    const w2 = makeWorld();
    tryFire(w2, w2.player, true);
    w2.events.flushSounds();
    const s2 = w2.events.sounds.find((e) => e.kind === 'gunshot');
    expect(s!.radius).toBeLessThan(s2!.radius * 0.5);
  });
});

describe('負傷とスーツの剥奪', () => {
  it('レベルの playerState が反映される', () => {
    const w = new World();
    setDifficulty('hotline');
    const wounded = CAMPAIGN.flatMap((m) => m.areas).find((a) => a.playerState?.wounded);
    expect(wounded, '負傷の場面が無い').toBeTruthy();
    loadLevel(w, wounded!);
    expect(w.player.wounded).toBe(true);
  });

  it('スーツを持たない場面では耐久が 0 から始まる', () => {
    const w = new World();
    setDifficulty('hotline');
    const stripped = CAMPAIGN.flatMap((m) => m.areas).find((a) => a.playerState?.noSuit);
    expect(stripped, 'スーツを奪われる場面が無い').toBeTruthy();
    loadLevel(w, stripped!);
    expect(w.player.noSuit).toBe(true);
    expect(w.player.suitIntegrity).toBe(0);
  });

  it('負傷の減速は理不尽にならない範囲に留める', () => {
    // 走れないが歩ける、くらい。ここを下げすぎると避けられなくなる
    expect(T.player.woundedSpeedMul).toBeGreaterThan(0.5);
    expect(T.player.woundedSpeedMul).toBeLessThan(1);
  });
});

describe('スクリプトのトリガ', () => {
  it('enterRect は矩形に入った時だけ発火する', () => {
    const w = makeWorld();
    let opened = false;
    const host = nullHost();
    const r = new ScriptRunner(host);
    w.doors.push({
      id: 1,
      x: 100,
      y: 0,
      angle: Math.PI / 2,
      length: 100,
      open: false,
      swing: 0,
      swingDir: 1,
      alive: true,
      tag: 'gate',
      locked: true,
    });
    r.load({
      triggers: [{ when: { at: 'enterRect', r: [500, 500, 100, 100] }, then: [{ do: 'openDoor', tag: 'gate' }] }],
    });

    w.player.x = 0;
    w.player.y = 0;
    r.update(w, 1 / 60);
    opened = w.doors[0].open;
    expect(opened).toBe(false);

    w.player.x = 550;
    w.player.y = 550;
    r.update(w, 1 / 60);
    expect(w.doors[0].open).toBe(true);
    expect(w.doors[0].locked).toBe(false);
  });

  it('trigger は既定で一度しか発火しない', () => {
    const w = makeWorld();
    const r = new ScriptRunner(nullHost());
    r.load({ triggers: [{ when: { at: 'start' }, then: [{ do: 'drop', weapon: 'pistol', x: 0, y: 0 }] }] });
    r.update(w, 1 / 60);
    r.update(w, 1 / 60);
    r.update(w, 1 / 60);
    expect(w.pickups.length).toBe(1);
  });

  it('援護射撃は敵に向けて実体弾を撃つ', () => {
    const w = makeWorld();
    w.enemies.push(createEnemy(w, 300, 0, 'pistol', Math.PI, 'pistol'));
    const r = new ScriptRunner(nullHost());
    r.load({ triggers: [{ when: { at: 'start' }, then: [{ do: 'snipe', from: [0, -600], count: 1 }] }] });
    r.update(w, 1 / 60);
    expect(w.bullets.length).toBe(1);
    expect(w.bullets[0].fromPlayer, '味方の弾なのでプレイヤーには当たらない').toBe(true);
  });

  it('援護射撃はボスを狙わない（銃が効かないので無駄になる）', () => {
    const w = makeWorld();
    const boss = createEnemy(w, 100, 0, 'melee', Math.PI, 'knife');
    boss.boss = 'viggo';
    w.enemies.push(boss);
    const r = new ScriptRunner(nullHost());
    r.load({ triggers: [{ when: { at: 'start' }, then: [{ do: 'snipe', from: [0, -600], count: 1 }] }] });
    r.update(w, 1 / 60);
    expect(w.bullets.length).toBe(0);
  });
});
