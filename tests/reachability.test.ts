/**
 * 到達可能性の検査。
 *
 * 「どの部屋にもドアか開口部がある」は目視では保証できない。
 * 壁の矩形をひとつ書き間違えるだけで部屋が密閉されるが、
 * 床は描かれるので見た目では気づけず、遊んで初めて詰みが分かる。
 *
 * ここで開始位置から歩ける範囲を実際に塗りつぶし、
 * 部屋・敵・武器・脱出地点がすべてその中にあることを確かめる。
 * ガラスは撃たないと割れないので、ここでは通行不可として扱う
 * （ガラスしか出入口が無い部屋は「開口部がある」とは言えない）。
 * 施錠された扉は通行可として扱う。スクリプトが必ず開けるため。
 *
 * cutscene は操作を受け付けないので、この検査からは外す。
 */

import { describe, expect, it } from 'vitest';
import { World } from '../src/world/world';
import { CAMPAIGN } from '../src/levels/campaign';
import { loadLevel } from '../src/levels/loader';
import { computeReachability, reachableFractionIn } from '../src/world/reachability';
import { setDifficulty } from '../src/config/difficulty';
import { getWeapon, isGun } from '../src/config/weapons';
import type { LevelData } from '../src/levels/schema';

function allLevels(): { mission: string; data: LevelData }[] {
  const out: { mission: string; data: LevelData }[] = [];
  for (const m of CAMPAIGN) for (const a of m.areas) out.push({ mission: m.name, data: a });
  return out.filter((e) => (e.data.kind ?? 'combat') !== 'cutscene');
}

/** 離散化の端で 1〜数セルの隙間が残ることはあるので、その分だけ許容する */
const ISOLATED_TOLERANCE = 6;

describe('全ステージの到達可能性', () => {
  for (const { mission, data } of allLevels()) {
    describe(`${mission} / ${data.name}`, () => {
      const w = new World();
      setDifficulty('hotline');
      loadLevel(w, data);
      const reach = computeReachability(w);

      it('開始位置から歩ける', () => {
        expect(reach.isReached(w.player.x, w.player.y), '開始位置が壁の中にある').toBe(true);
      });

      it('すべての部屋にドアか開口部がある', () => {
        for (const rm of w.rooms) {
          const f = reachableFractionIn(reach, rm.rect);
          if (f.walkable === 0) continue; // 完全に家具や壁で埋まった飾りの区画
          const ratio = f.reached / f.walkable;
          expect(
            ratio,
            `部屋 (${rm.rect.x},${rm.rect.y} ${rm.rect.w}x${rm.rect.h}) へ到達できない` +
              `（歩ける ${f.walkable} セル中 ${f.reached} セルのみ到達可能）`,
          ).toBeGreaterThan(0.5);
        }
      });

      it('すべての敵へ到達できる', () => {
        for (const e of w.enemies) {
          expect(reach.isReached(e.x, e.y), `${e.type} (${e.x},${e.y}) へ到達できない`).toBe(true);
        }
      });

      it('すべての武器へ到達できる', () => {
        for (const p of w.pickups) {
          expect(
            reach.isReached(p.x, p.y),
            `${p.weapon.id} (${Math.round(p.x)},${Math.round(p.y)}) へ到達できない`,
          ).toBe(true);
        }
      });

      it('すべての金貨へ到達できる', () => {
        for (const c of w.coins) {
          expect(reach.isReached(c.x, c.y), `金貨 (${c.x},${c.y}) へ到達できない`).toBe(true);
        }
      });

      it('話しかける相手へ到達できる', () => {
        for (const a of w.actors) {
          if (!a.talk) continue;
          expect(reach.isReached(a.x, a.y), `${a.who} (${a.x},${a.y}) へ到達できない`).toBe(true);
        }
      });

      it('巻き込まれる側も家具の中に埋まっていない', () => {
        // 埋まっていると、逃げ出した瞬間に壁の中で震え続ける。
        // 撃つ前に「そこに誰がいるか」を読ませたいので、必ず床の上に置く
        for (const a of w.actors) {
          if (!a.civilian) continue;
          expect(
            reach.isReached(a.x, a.y),
            `客 ${a.who} (${a.x},${a.y}) が床の上にいない`,
          ).toBe(true);
        }
      });

      it('脱出地点へ到達できる', () => {
        expect(w.exit).not.toBeNull();
        if (w.exit) {
          expect(reach.isReached(w.exit.x, w.exit.y), '脱出地点へ到達できない').toBe(true);
        }
      });

      it('孤立した空間が無い', () => {
        const iso = reach.isolatedComponents().filter((c) => c.cells > ISOLATED_TOLERANCE);
        const desc = iso.map((c) => `(${c.x},${c.y}) ${c.cells}セル`).join(', ');
        expect(iso.length, `辿り着けない空間がある: ${desc}`).toBe(0);
      });
    });
  }
});

/**
 * 初期武器。
 *
 * 「必ず銃を持って始まる」は戦闘の場面にだけ課す。
 * 歩くだけの場面と、武器を奪われた場面は例外で、
 * どちらもレベル側で意図を明示している（kind と playerState）。
 */
describe('初期武器', () => {
  for (const { mission, data } of allLevels()) {
    const kind = data.kind ?? 'combat';
    const stripped = data.playerState?.noSuit === true;

    if (kind === 'combat' && !stripped) {
      it(`${mission} / ${data.name} は銃を持って始まる`, () => {
        expect(data.startWeapon, '初期武器が指定されていない').toBeTruthy();
        const def = getWeapon(data.startWeapon);
        expect(isGun(def), `${data.startWeapon} は銃ではない`).toBe(true);
        expect(def.magSize, `${data.startWeapon} は弾を持たない`).toBeGreaterThan(0);
      });

      it(`${mission} / ${data.name} は弾を装填した状態で始まる`, () => {
        const w = new World();
        setDifficulty('hotline');
        loadLevel(w, data);
        expect(w.player.weapon.ammo, '初期武器の弾が空になっている').toBeGreaterThan(0);
      });
    }

    if (stripped) {
      it(`${mission} / ${data.name} は素手から始まり、拾える武器が用意されている`, () => {
        const w = new World();
        setDifficulty('hotline');
        loadLevel(w, data);
        // 落ちている武器か、武器を持った敵が必ずいる。
        // どちらも無いと素手で詰む
        const hasPickup = w.pickups.length > 0;
        const armedEnemy = w.enemies.some((e) => getWeapon(e.weapon.id).category !== 'fists');
        expect(hasPickup || armedEnemy, '素手のまま何も奪えない').toBe(true);
      });
    }
  }
});
