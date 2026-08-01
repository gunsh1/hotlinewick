/**
 * 難易度の形。
 *
 * 手応えは遊んで確かめるしかないが、**遊ばなくても分かる壊れ方**が二つある。
 *
 *   1. 開幕から狙われていて、振り向く前に死ぬ
 *      難しいのではなく、何が起きたか分からないまま死ぬだけになる。
 *      実測で 0.52 秒だったエリアがあった
 *
 *   2. 章を追っても手応えが上がらない
 *      敵の数だけ見ていると気づかない。種別の構成が同じまま
 *      ±1 体しか動いていないと、後半の全部が同じ手触りになる
 *
 * どちらもレベルを一つ書き足すたびに静かに戻る類のものなので、
 * ここで形を固定する。
 */

import { describe, expect, it } from 'vitest';
import { World } from '../src/world/world';
import { CAMPAIGN } from '../src/levels/campaign';
import { loadLevel } from '../src/levels/loader';
import { updateActors, updateCoins, updatePlayer, updatePickups } from '../src/systems/player';
import { updateEnemies } from '../src/systems/ai/brain';
import { updateBullets } from '../src/systems/bullets';
import { updateDoors, updateKnockdownSlide, updateThrown } from '../src/systems/actions';
import { setDifficulty } from '../src/config/difficulty';
import { T } from '../src/config/tuning';
import type { Input } from '../src/core/input';
import type { LevelData } from '../src/levels/schema';
import type { EnemyType } from '../src/world/types';

const DT = 1 / 60;

/**
 * 種別ごとの脅威の重み。
 *
 * 数だけでは手応えを測れない。拳銃 4 体と、ライフル 2 体 + 重装 2 体は
 * 同じ「4 体」だが別の部屋になる。曲線はこの重みで見る。
 */
const WEIGHT: Record<EnemyType, number> = {
  melee: 0.7,
  pistol: 1.0,
  shotgun: 1.3,
  smg: 1.4,
  heavy: 1.6,
  rifle: 1.8,
};

/** 棒立ちで生き延びられないといけない最低時間 */
const FAIR_SURVIVAL = 1.2;

function stubInput(): Input {
  return {
    isDown: () => false,
    wasPressed: () => false,
    wasReleased: () => false,
    moveVector: () => ({ x: 0, y: 0 }),
  } as unknown as Input;
}

function step(w: World, input: Input): void {
  w.time += DT;
  w.events.flushSounds();
  updatePlayer(w, input, DT, w.player.x + Math.cos(w.player.angle) * 50, w.player.y + Math.sin(w.player.angle) * 50);
  updateEnemies(w, DT);
  updateBullets(w, DT);
  updateThrown(w, DT);
  updateKnockdownSlide(w, DT);
  updateDoors(w, DT);
  updatePickups(w, DT);
  updateCoins(w, DT);
  updateActors(w, DT);
  w.events.clearFx();
}

function load(data: LevelData): World {
  const w = new World();
  setDifficulty('hotline');
  loadLevel(w, data);
  return w;
}

function threat(data: LevelData): number {
  const w = load(data);
  let sum = 0;
  for (const e of w.enemies) sum += WEIGHT[e.type];
  return sum;
}

interface Area {
  mi: number;
  mission: string;
  data: LevelData;
}

const COMBAT: Area[] = [];
CAMPAIGN.forEach((m, mi) => {
  for (const a of m.areas) {
    if ((a.kind ?? 'combat') === 'combat') COMBAT.push({ mi, mission: m.name, data: a });
  }
});

describe('開幕に理不尽が無い', () => {
  for (const { mission, data } of COMBAT) {
    it(`${mission} / ${data.name} は棒立ちでも ${FAIR_SURVIVAL} 秒は生きられる`, () => {
      const w = load(data);
      const input = stubInput();
      const limit = Math.ceil(FAIR_SURVIVAL * 60) + 2;
      for (let i = 0; i < limit; i++) {
        step(w, input);
        if (!w.player.alive) break;
      }
      expect(
        w.player.alive,
        `開始 ${w.time.toFixed(2)} 秒で死ぬ。開幕からこちらを狙っている敵がいないか確認する`,
      ).toBe(true);
    });
  }

  it('生まれた敵はすぐには撃たない', () => {
    // 途中で湧く増援にも同じ猶予が要る。生成そのものに持たせてある
    const w = load(COMBAT[0].data);
    for (const e of w.enemies) expect(e.reactionTimer).toBeGreaterThanOrEqual(T.enemy.spawnGrace);
  });

  it('見つかった時の反応時間が、開幕の猶予を打ち消さない', () => {
    // 上書きにすると「最初から見えていた敵」だけが猶予なしで撃つことになる
    expect(T.enemy.spawnGrace).toBeGreaterThan(T.enemy.reactionTime);
  });
});

describe('章を追うごとに重くなる', () => {
  /** 章ごとの、最も重いエリア。ボス戦は敵が少ないので最大で見る */
  function peaks(): { name: string; peak: number }[] {
    const out: { name: string; peak: number }[] = [];
    CAMPAIGN.forEach((m, mi) => {
      const areas = COMBAT.filter((a) => a.mi === mi);
      if (areas.length === 0) return;
      out.push({ name: m.name, peak: Math.max(...areas.map((a) => threat(a.data))) });
    });
    return out;
  }

  it('章の山が前の章の山を必ず超える', () => {
    const p = peaks();
    const seq = p.map((x) => `${x.name} ${x.peak.toFixed(1)}`).join(' → ');
    for (let i = 1; i < p.length; i++) {
      expect(p[i].peak, `手応えが上がっていない: ${seq}`).toBeGreaterThan(p[i - 1].peak);
    }
  });

  it('最初の戦闘の章と最後の章で、倍近い差がある', () => {
    const p = peaks();
    expect(p[p.length - 1].peak / p[0].peak).toBeGreaterThan(1.6);
  });
});

describe('武器の種別は順に出す', () => {
  /** その種別が最初に出る章の番号 */
  function firstMission(type: EnemyType): number {
    for (const { mi, data } of COMBAT) {
      const w = load(data);
      if (w.enemies.some((e) => e.type === type)) return mi;
    }
    return Infinity;
  }

  it('初めて撃つ章には、連射武器もライフルも出さない', () => {
    // 撃つことだけを覚えさせる場面に弾幕を置くと、覚える前に死ぬ
    const m2 = COMBAT.filter((a) => a.mi === 1);
    for (const { data } of m2) {
      const w = load(data);
      const bad = w.enemies.filter((e) => e.type === 'smg' || e.type === 'rifle');
      expect(bad.map((e) => e.type), `${data.name} に ${bad.map((e) => e.type)} がいる`).toEqual([]);
    }
  });

  it('危険な種別ほど後から出る', () => {
    // 拳銃 → 散弾 → 重装 → 連射 → ライフル の順に初出が並ぶ
    expect(firstMission('pistol')).toBeLessThanOrEqual(firstMission('shotgun'));
    expect(firstMission('shotgun')).toBeLessThanOrEqual(firstMission('heavy'));
    expect(firstMission('heavy')).toBeLessThanOrEqual(firstMission('smg'));
    expect(firstMission('smg')).toBeLessThanOrEqual(firstMission('rifle'));
  });
});
