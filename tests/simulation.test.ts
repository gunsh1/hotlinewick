/**
 * 描画抜きでゲームロジック全体を回す統合テスト。
 *
 * 狙いは 2 つ：
 *   1. 全ステージを実際にシミュレートして例外・NaN・無限ループを検出する
 *   2. ステージ配置のミス（壁の中に敵がいる、開始地点が壁の中）を検出する
 * レベルは手で数値を書くので、2 が特に効く。
 */

import { describe, expect, it } from 'vitest';
import { World } from '../src/world/world';
import { CAMPAIGN } from '../src/levels/campaign';
import { loadLevel } from '../src/levels/loader';
import { updatePlayer, updatePickups } from '../src/systems/player';
import { updateEnemies } from '../src/systems/ai/brain';
import { updateBullets } from '../src/systems/bullets';
import { updateDoors, updateKnockdownSlide, updateThrown } from '../src/systems/actions';
import { circleRectOverlap } from '../src/world/collision';
import { emitSound, hearStrength } from '../src/systems/sound';
import { setDifficulty } from '../src/config/difficulty';
import type { Input } from '../src/core/input';
import type { LevelData } from '../src/levels/schema';

/** Input の最小スタブ。押しっぱなし / 押した瞬間をテスト側から制御する */
function stubInput(opts: { held?: string[]; pressed?: string[]; move?: { x: number; y: number } } = {}): Input {
  const held = new Set(opts.held ?? []);
  const pressed = new Set(opts.pressed ?? []);
  return {
    mouseX: 0,
    mouseY: 0,
    wheel: 0,
    beginFrame: () => undefined,
    isDown: (a: string) => held.has(a),
    wasPressed: (a: string) => pressed.has(a),
    wasReleased: () => false,
    moveVector: () => opts.move ?? { x: 0, y: 0 },
    dispose: () => undefined,
  } as unknown as Input;
}

const DT = 1 / 60;

function step(w: World, input: Input, aimX: number, aimY: number): void {
  w.time += DT;
  w.events.flushSounds();
  updatePlayer(w, input, DT, aimX, aimY);
  updateEnemies(w, DT);
  updateBullets(w, DT);
  updateThrown(w, DT);
  updateKnockdownSlide(w);
  updateDoors(w, DT);
  updatePickups(w, DT);
  if (w.comboTimer > 0) {
    w.comboTimer -= DT;
    if (w.comboTimer <= 0) w.combo = 0;
  }
  w.events.clearFx();
}

function allLevels(): { mission: string; data: LevelData }[] {
  const out: { mission: string; data: LevelData }[] = [];
  for (const m of CAMPAIGN) {
    for (const a of m.areas) out.push({ mission: m.name, data: a });
  }
  return out;
}

describe('ステージ配置の健全性', () => {
  for (const { mission, data } of allLevels()) {
    describe(`${mission} / ${data.name}`, () => {
      const w = new World();
      setDifficulty('hotline');
      loadLevel(w, data);

      it('開始地点が壁や家具の中にない', () => {
        for (const r of w.moveBlockers) {
          expect(
            circleRectOverlap(w.player.x, w.player.y, w.player.radius, r),
            `start (${w.player.x},${w.player.y}) が ${JSON.stringify(r)} と重なっている`,
          ).toBe(false);
        }
      });

      it('敵が壁や家具の中にいない', () => {
        for (const e of w.enemies) {
          for (const r of w.moveBlockers) {
            expect(
              circleRectOverlap(e.x, e.y, e.radius, r),
              `${e.type} (${e.x},${e.y}) が ${JSON.stringify(r)} と重なっている`,
            ).toBe(false);
          }
        }
      });

      it('落ちている武器が壁や家具の中にない', () => {
        // 家具も見ないと、ソファの上に置かれた武器を取り逃す
        for (const p of w.pickups) {
          for (const r of w.moveBlockers) {
            expect(
              circleRectOverlap(p.x, p.y, 6, r),
              `pickup ${p.weapon.id} (${p.x},${p.y}) が ${JSON.stringify(r)} の中にある`,
            ).toBe(false);
          }
        }
      });

      it('全エンティティがステージ境界内にいる', () => {
        const b = w.bounds;
        expect(w.player.x).toBeGreaterThan(b.x);
        expect(w.player.x).toBeLessThan(b.x + b.w);
        expect(w.player.y).toBeGreaterThan(b.y);
        expect(w.player.y).toBeLessThan(b.y + b.h);
        for (const e of w.enemies) {
          expect(e.x > b.x && e.x < b.x + b.w, `${e.type} が X 範囲外`).toBe(true);
          expect(e.y > b.y && e.y < b.y + b.h, `${e.type} が Y 範囲外`).toBe(true);
        }
      });

      it('ドアの長さが 0 でない', () => {
        for (const d of w.doors) {
          expect(d.length, 'len 0 のドアは当たり判定を持たない').toBeGreaterThan(0);
        }
      });

      it('敵と脱出地点が存在する', () => {
        expect(w.enemies.length).toBeGreaterThan(0);
        expect(w.exit).not.toBeNull();
      });
    });
  }
});

describe('全ステージのシミュレーション', () => {
  for (const { mission, data } of allLevels()) {
    it(`${mission} / ${data.name} を 8 秒間まわして破綻しない`, () => {
      const w = new World();
      setDifficulty('hotline');
      loadLevel(w, data);

      // 立ち止まって撃ち続ける乱暴なプレイヤー。AI と弾を最も働かせる
      const input = stubInput({
        held: ['attack'],
        pressed: ['attack'],
        move: { x: 0.7, y: 0.3 },
      });

      for (let i = 0; i < 480; i++) {
        const ang = (i / 480) * Math.PI * 2;
        step(w, input, w.player.x + Math.cos(ang) * 300, w.player.y + Math.sin(ang) * 300);

        expect(Number.isFinite(w.player.x), `frame ${i}: player.x が NaN`).toBe(true);
        expect(Number.isFinite(w.player.y), `frame ${i}: player.y が NaN`).toBe(true);
        for (const e of w.enemies) {
          expect(Number.isFinite(e.x) && Number.isFinite(e.y), `frame ${i}: ${e.type} が NaN`).toBe(true);
        }
      }

      // 弾が無限に溜まっていない
      expect(w.bullets.length).toBeLessThan(500);
    });
  }
});

/**
 * 企画書 5 章の中心要求：
 * 「一発の銃声によって複数の敵が同時に動き、戦況が変化すること」。
 *
 * これはレベルデザインの性質でもある。敵が全員バラバラの部屋に孤立していると、
 * AI が正しくても連鎖が起きずゲームが企画書の狙いから外れる。
 * 各ステージについて「ここで撃てば 2 体以上が同時に動く」場所が
 * 存在することを検証する。
 */
describe('一発の銃声で複数の敵が動きうるか', () => {
  for (const { mission, data } of allLevels()) {
    it(`${mission} / ${data.name}`, () => {
      const w = new World();
      setDifficulty('hotline');
      loadLevel(w, data);

      let best = 0;
      let bestAt = '';
      for (const src of w.enemies) {
        emitSound(w, 'gunshot', src.x, src.y, 420, -1, true);
        w.events.flushSounds();
        const s = w.events.sounds[0];
        let heard = 0;
        for (const e of w.enemies) {
          if (hearStrength(w, e, s) >= 0) heard++;
        }
        if (heard > best) {
          best = heard;
          bestAt = `${src.type}(${src.x},${src.y})`;
        }
        w.events.flushSounds();
      }

      expect(best, `最大でも ${best} 体しか同時に動かない（最良地点 ${bestAt}）`).toBeGreaterThanOrEqual(2);
    });
  }
});

describe('プレイヤーの基本操作', () => {
  const data = CAMPAIGN[0].areas[0];

  it('入力がなければ動かない', () => {
    const w = new World();
    setDifficulty('hotline');
    loadLevel(w, data);
    const x0 = w.player.x;
    const y0 = w.player.y;
    const input = stubInput();
    for (let i = 0; i < 60; i++) step(w, input, x0 + 100, y0);
    expect(Math.hypot(w.player.x - x0, w.player.y - y0)).toBeLessThan(1);
  });

  it('移動入力で動く', () => {
    const w = new World();
    setDifficulty('hotline');
    loadLevel(w, data);
    const x0 = w.player.x;
    const input = stubInput({ move: { x: 1, y: 0 } });
    for (let i = 0; i < 30; i++) step(w, input, x0 + 100, w.player.y);
    expect(w.player.x).toBeGreaterThan(x0 + 20);
  });

  it('壁の外へは出られない', () => {
    const w = new World();
    setDifficulty('hotline');
    loadLevel(w, data);
    const input = stubInput({ move: { x: -1, y: 0 } });
    for (let i = 0; i < 300; i++) step(w, input, w.player.x - 100, w.player.y);
    expect(w.player.x).toBeGreaterThan(w.bounds.x);
  });
});
