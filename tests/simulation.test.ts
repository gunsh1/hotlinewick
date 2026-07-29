/**
 * 描画抜きでゲームロジック全体を回す統合テスト。
 *
 * 狙いは 2 つ：
 *   1. 全ステージを実際にシミュレートして例外・NaN・無限ループを検出する
 *   2. ステージ配置のミス（壁の中に敵がいる、開始地点が壁の中）を検出する
 * レベルは手で数値を書くので、2 が特に効く。
 *
 * 物語が入って場面の種別が増えたので、検査も種別ごとに分ける。
 *   combat  … 全部を検査する
 *   walk / lobby … 敵はいない。配置と到達だけ検査する
 *   cutscene … 台本が動かすだけなので、シミュレーションからは外す
 */

import { describe, expect, it } from 'vitest';
import { World } from '../src/world/world';
import { CAMPAIGN } from '../src/levels/campaign';
import { loadLevel } from '../src/levels/loader';
import { updateActors, updateCoins, updatePlayer, updatePickups } from '../src/systems/player';
import { updateEnemies } from '../src/systems/ai/brain';
import { updateBullets } from '../src/systems/bullets';
import { updateDoors, updateKnockdownSlide, updateThrown } from '../src/systems/actions';
import { circleRectOverlap } from '../src/world/collision';
import { emitSound, hearStrength } from '../src/systems/sound';
import { setDifficulty } from '../src/config/difficulty';
import type { Input } from '../src/core/input';
import type { LevelData, SceneKind } from '../src/levels/schema';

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
  updateKnockdownSlide(w, DT);
  updateDoors(w, DT);
  updatePickups(w, DT);
  updateCoins(w, DT);
  updateActors(w, DT);
  if (w.comboTimer > 0) {
    w.comboTimer -= DT;
    if (w.comboTimer <= 0) w.combo = 0;
  }
  w.events.clearFx();
}

interface Entry {
  mission: string;
  data: LevelData;
  kind: SceneKind;
}

function allLevels(): Entry[] {
  const out: Entry[] = [];
  for (const m of CAMPAIGN) {
    for (const a of m.areas) out.push({ mission: m.name, data: a, kind: a.kind ?? 'combat' });
  }
  return out;
}

const PLAYABLE = allLevels().filter((e) => e.kind !== 'cutscene');
const COMBAT = allLevels().filter((e) => e.kind === 'combat');

describe('ステージ配置の健全性', () => {
  for (const { mission, data, kind } of allLevels()) {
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

      it('金貨が壁や家具の中にない', () => {
        for (const c of w.coins) {
          for (const r of w.moveBlockers) {
            expect(
              circleRectOverlap(c.x, c.y, 6, r),
              `coin (${c.x},${c.y}) が ${JSON.stringify(r)} の中にある`,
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

      it('部屋の指定漏れが無い', () => {
        // どの部屋にも属さない場所はテーマ既定の床になる（renderer 側で
        // 先に全面を塗ってある）。ドアの開口部＝壁の厚みぶんの帯は
        // 必ずそうなるので、点で見ると必ず引っかかる。
        //
        // 捕まえたいのは「部屋の矩形を丸ごと書き忘れた」場合なので、
        // 面積の割合で見る。開口部の帯は全体の数パーセントにしかならない。
        if (!data.rooms || data.rooms.length === 0) return;
        let total = 0;
        let uncovered = 0;
        for (let y = 30; y < data.h - 30; y += 20) {
          for (let x = 30; x < data.w - 30; x += 20) {
            total++;
            const ok = data.rooms.some(
              (rm) =>
                x >= rm.r[0] && x <= rm.r[0] + rm.r[2] && y >= rm.r[1] && y <= rm.r[1] + rm.r[3],
            );
            if (!ok) uncovered++;
          }
        }
        const ratio = uncovered / Math.max(1, total);
        expect(ratio, `床が部屋に属さない割合が高すぎる (${Math.round(ratio * 100)}%)`).toBeLessThan(
          0.12,
        );
      });

      if (kind === 'combat') {
        it('敵と脱出地点が存在する', () => {
          expect(w.enemies.length).toBeGreaterThan(0);
          expect(w.exit).not.toBeNull();
        });

        it('初期武器が銃である', () => {
          // 例外は「奪われた場面」だけ。そこは playerState で明示する
          if (data.playerState?.noSuit) return;
          expect(data.startWeapon, `${data.id} の初期武器`).not.toBe('fists');
        });
      }

      if (kind === 'walk' || kind === 'lobby') {
        it('戦わない場面には敵がいない', () => {
          expect(w.enemies.length).toBe(0);
        });
        it('戦わない場面には出口がある', () => {
          expect(w.exit).not.toBeNull();
        });
      }
    });
  }
});

describe('全ステージのシミュレーション', () => {
  for (const { mission, data } of PLAYABLE) {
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
 * 各戦闘ステージについて「ここで撃てば 2 体以上が同時に動く」場所が
 * 存在することを検証する。
 */
describe('一発の銃声で複数の敵が動きうるか', () => {
  for (const { mission, data } of COMBAT) {
    it(`${mission} / ${data.name}`, () => {
      const w = new World();
      setDifficulty('hotline');
      loadLevel(w, data);

      let best = 0;
      let bestAt = '';
      for (const src of w.enemies) {
        emitSound(w, 'gunshot', src.x, src.y, 420 * w.soundMul, -1, true);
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

      // 音を潰してある場所（ダンスフロア）は逆に「届かないこと」が仕様。
      // ここを一律の基準で検査すると、その設計を壊す方向へ直してしまう
      const muffled = (data.rules?.soundMul ?? 1) < 0.6;
      if (muffled) {
        expect(best, `音を潰した場所なのに ${best} 体に届いている`).toBeLessThanOrEqual(1);
      } else {
        expect(
          best,
          `最大でも ${best} 体しか同時に動かない（最良地点 ${bestAt}）`,
        ).toBeGreaterThanOrEqual(2);
      }
    });
  }
});

describe('プレイヤーの基本操作', () => {
  // 戦闘の場面で確かめる。walk では攻撃が封じられているため
  const data = COMBAT[0].data;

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
