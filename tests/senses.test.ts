/**
 * 敵の知覚と音の伝播。
 * 企画書 5 章の「一発の銃声で複数の敵が同時に動く」が
 * 成立しているかをここで担保する。
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { World } from '../src/world/world';
import { createEnemy, createPlayer } from '../src/entities/factory';
import { canSeePlayer, processSounds } from '../src/systems/ai/senses';
import { emitSound, hearStrength } from '../src/systems/sound';
import { T } from '../src/config/tuning';
import { setDifficulty } from '../src/config/difficulty';

function makeWorld(): World {
  const w = new World();
  setDifficulty('hotline');
  w.player = createPlayer(w, 0, 0);
  return w;
}

describe('canSeePlayer', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('正面の近い相手は見える', () => {
    w.player.x = 200;
    w.player.y = 0;
    const e = createEnemy(w, 0, 0, 'pistol', 0);
    w.enemies.push(e);
    expect(canSeePlayer(w, e)).toBe(true);
  });

  it('背後は見えない', () => {
    w.player.x = -200;
    w.player.y = 0;
    const e = createEnemy(w, 0, 0, 'pistol', 0);
    w.enemies.push(e);
    expect(canSeePlayer(w, e)).toBe(false);
  });

  it('視界距離を超えると見えない', () => {
    w.player.x = T.enemy.viewDistance + 100;
    w.player.y = 0;
    const e = createEnemy(w, 0, 0, 'pistol', 0);
    w.enemies.push(e);
    expect(canSeePlayer(w, e)).toBe(false);
  });

  it('壁を挟むと見えない', () => {
    w.player.x = 200;
    w.player.y = 0;
    w.walls.push({ x: 90, y: -50, w: 20, h: 100 });
    w.markGeometryDirty();
    const e = createEnemy(w, 0, 0, 'pistol', 0);
    w.enemies.push(e);
    expect(canSeePlayer(w, e)).toBe(false);
  });

  it('ガラス越しは見える（企画書：向こうが見える）', () => {
    w.player.x = 200;
    w.player.y = 0;
    w.glass.push({ id: 1, rect: { x: 90, y: -50, w: 20, h: 100 }, broken: false, breakTimer: 0 });
    w.markGeometryDirty();
    const e = createEnemy(w, 0, 0, 'pistol', 0);
    w.enemies.push(e);
    expect(canSeePlayer(w, e)).toBe(true);
  });

  it('家具は視界を遮らない（腰高の想定）', () => {
    w.player.x = 200;
    w.player.y = 0;
    w.furniture.push({ id: 1, rect: { x: 90, y: -50, w: 20, h: 100 }, kind: 'table' });
    w.markGeometryDirty();
    const e = createEnemy(w, 0, 0, 'pistol', 0);
    w.enemies.push(e);
    expect(canSeePlayer(w, e)).toBe(true);
  });

  it('背後でも至近距離なら気づく', () => {
    w.player.x = -(T.enemy.proximityAwareness - 5);
    w.player.y = 0;
    const e = createEnemy(w, 0, 0, 'pistol', 0);
    w.enemies.push(e);
    expect(canSeePlayer(w, e)).toBe(true);
  });

  it('死んだプレイヤーは見えない', () => {
    w.player.x = 100;
    w.player.alive = false;
    const e = createEnemy(w, 0, 0, 'pistol', 0);
    w.enemies.push(e);
    expect(canSeePlayer(w, e)).toBe(false);
  });
});

describe('音の伝播', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('半径内なら聞こえる', () => {
    const e = createEnemy(w, 100, 0, 'pistol', 0);
    emitSound(w, 'gunshot', 0, 0, 400, 999, true);
    w.events.flushSounds();
    expect(hearStrength(w, e, w.events.sounds[0])).toBeGreaterThan(0);
  });

  it('半径外なら聞こえない', () => {
    const e = createEnemy(w, 500, 0, 'pistol', 0);
    emitSound(w, 'gunshot', 0, 0, 400, 999, true);
    w.events.flushSounds();
    expect(hearStrength(w, e, w.events.sounds[0])).toBe(-1);
  });

  it('壁を挟むと実効半径が減衰する', () => {
    // 減衰後の半径 400 * 0.55 = 220 より外にいる敵には届かない
    const e = createEnemy(w, 300, 0, 'pistol', 0);
    w.walls.push({ x: 140, y: -100, w: 20, h: 200 });
    w.markGeometryDirty();
    emitSound(w, 'gunshot', 0, 0, 400, 999, true);
    w.events.flushSounds();
    expect(hearStrength(w, e, w.events.sounds[0])).toBe(-1);
  });

  it('壁があっても十分近ければ届く（貫通遮蔽ではなく減衰）', () => {
    const e = createEnemy(w, 180, 0, 'pistol', 0);
    w.walls.push({ x: 90, y: -100, w: 20, h: 200 });
    w.markGeometryDirty();
    emitSound(w, 'gunshot', 0, 0, 400, 999, true);
    w.events.flushSounds();
    expect(hearStrength(w, e, w.events.sounds[0])).toBeGreaterThan(0);
  });

  it('自分の出した音には反応しない', () => {
    const e = createEnemy(w, 50, 0, 'pistol', 0);
    w.enemies.push(e);
    emitSound(w, 'gunshot', 0, 0, 400, e.id, false);
    w.events.flushSounds();
    processSounds(w, e);
    expect(e.state).toBe('idle');
  });

  it('銃声を聞いた敵は調査状態へ移る', () => {
    const e = createEnemy(w, 150, 0, 'pistol', Math.PI);
    w.enemies.push(e);
    emitSound(w, 'gunshot', 0, 0, 400, 999, true);
    w.events.flushSounds();
    processSounds(w, e);
    expect(e.state).toBe('investigate');
    expect(e.investigateX).toBe(0);
  });

  it('一発の銃声で複数の敵が同時に動く（企画書 5 章の核）', () => {
    const a = createEnemy(w, 150, 0, 'pistol', Math.PI);
    const b = createEnemy(w, -150, 0, 'smg', 0);
    const c = createEnemy(w, 0, 200, 'melee', 0);
    // 半径外に 1 体
    const far = createEnemy(w, 1200, 0, 'pistol', 0);
    w.enemies.push(a, b, c, far);

    emitSound(w, 'gunshot', 0, 0, 420, 999, true);
    w.events.flushSounds();
    for (const e of w.enemies) processSounds(w, e);

    expect(a.state).toBe('investigate');
    expect(b.state).toBe('investigate');
    expect(c.state).toBe('investigate');
    expect(far.state).toBe('idle');
  });

  it('転倒中の敵は音を処理しない', () => {
    const e = createEnemy(w, 100, 0, 'pistol', 0);
    e.knockdownTimer = 1;
    w.enemies.push(e);
    emitSound(w, 'gunshot', 0, 0, 400, 999, true);
    w.events.flushSounds();
    processSounds(w, e);
    expect(e.state).not.toBe('investigate');
  });

  it('サイレンサーは伝播半径が小さい', () => {
    const e = createEnemy(w, 200, 0, 'pistol', 0);
    emitSound(w, 'silenced', 0, 0, 95, 999, true);
    w.events.flushSounds();
    expect(hearStrength(w, e, w.events.sounds[0])).toBe(-1);
  });
});

describe('イベントキューの遅延配信', () => {
  it('emit した音は flush するまで見えない', () => {
    const w = makeWorld();
    emitSound(w, 'gunshot', 0, 0, 400, 1, true);
    // 同フレーム中は配信されない（更新順序への依存を避けるため）
    expect(w.events.sounds.length).toBe(0);
    w.events.flushSounds();
    expect(w.events.sounds.length).toBe(1);
    // 次の flush で消える
    w.events.flushSounds();
    expect(w.events.sounds.length).toBe(0);
  });
});
