/**
 * 物語まわりの整合性。
 *
 * 会話・カード・スクリプトはレベルデータから id で参照するので、
 * 綴りをひとつ間違えるだけで「話しかけても何も起きない」になる。
 * しかも例外は出ないので、遊んで初めて気づく。ここで潰しておく。
 */

import { describe, expect, it } from 'vitest';
import { CAMPAIGN } from '../src/levels/campaign';
import { DIALOGUES, CARDS } from '../src/story/chapters';
import { hasPortrait } from '../src/render/portrait';
import { DialogueRunner } from '../src/story/dialogue';
import { World } from '../src/world/world';
import { loadLevel } from '../src/levels/loader';
import { setDifficulty } from '../src/config/difficulty';
import { getWeapon } from '../src/config/weapons';
import type { LevelData } from '../src/levels/schema';

function allLevels(): { mission: string; data: LevelData }[] {
  const out: { mission: string; data: LevelData }[] = [];
  for (const m of CAMPAIGN) for (const a of m.areas) out.push({ mission: m.name, data: a });
  return out;
}

/** レベルが参照しているすべての会話 id */
function referencedDialogues(data: LevelData): string[] {
  const ids: string[] = [];
  if (data.introDialogue) ids.push(data.introDialogue);
  if (data.outroDialogue) ids.push(data.outroDialogue);
  for (const e of data.enemies) if (e.interrogate) ids.push(e.interrogate);
  for (const a of data.actors ?? []) if (a.talk) ids.push(a.tag || a.who);
  for (const t of data.script?.triggers ?? []) {
    for (const act of t.then) if (act.do === 'dialogue') ids.push(act.id);
  }
  for (const b of data.script?.timeline ?? []) {
    if (b.kind === 'dialogue') ids.push(b.id);
  }
  return ids;
}

describe('会話の参照', () => {
  for (const { mission, data } of allLevels()) {
    it(`${mission} / ${data.name} が参照する会話がすべて存在する`, () => {
      for (const id of referencedDialogues(data)) {
        expect(DIALOGUES[id], `会話 "${id}" が chapters.ts に無い`).toBeTruthy();
      }
    });
  }

  it('すべての会話の話者に顔グラがある', () => {
    for (const [id, lines] of Object.entries(DIALOGUES)) {
      for (const l of lines) {
        expect(hasPortrait(l.who), `${id}: 顔グラ "${l.who}" が portrait.ts に無い`).toBe(true);
      }
    }
  });

  it('会話に空の行が無い', () => {
    for (const [id, lines] of Object.entries(DIALOGUES)) {
      expect(lines.length, `${id} が空`).toBeGreaterThan(0);
      for (const l of lines) expect(l.text.length, `${id} に空の行がある`).toBeGreaterThan(0);
    }
  });

  it('幕間のカードが空でない', () => {
    for (const [id, lines] of Object.entries(CARDS)) {
      expect(lines.length, `${id} が空`).toBeGreaterThan(0);
    }
  });
});

describe('スクリプトの参照', () => {
  for (const { mission, data } of allLevels()) {
    it(`${mission} / ${data.name} の tag 参照が解決できる`, () => {
      const doorTags = new Set((data.doors ?? []).map((d) => d.tag).filter(Boolean));
      const enemyTags = new Set(data.enemies.map((e) => e.tag).filter(Boolean));
      const actorTags = new Set((data.actors ?? []).map((a) => a.tag).filter(Boolean));

      for (const t of data.script?.triggers ?? []) {
        if (t.when.at === 'interrogated') {
          expect(enemyTags.has(t.when.tag), `尋問対象 "${t.when.tag}" がいない`).toBe(true);
        }
        if (t.when.at === 'killed') {
          expect(enemyTags.has(t.when.tag), `撃破対象 "${t.when.tag}" がいない`).toBe(true);
        }
        for (const a of t.then) {
          if (a.do === 'openDoor') {
            expect(doorTags.has(a.tag), `扉 "${a.tag}" が無い`).toBe(true);
          }
          if (a.do === 'drop') {
            expect(getWeapon(a.weapon).id, `武器 "${a.weapon}" が無い`).toBe(a.weapon);
          }
        }
      }

      for (const b of data.script?.timeline ?? []) {
        if (b.kind === 'move' || b.kind === 'face' || b.kind === 'kill') {
          expect(actorTags.has(b.tag), `人物 "${b.tag}" が配置されていない`).toBe(true);
        }
      }
    });
  }

  it('施錠された扉は必ずスクリプトで開く', () => {
    // 開ける手段が無い施錠扉があると、そこから先へ進めなくなる
    for (const { mission, data } of allLevels()) {
      const locked = (data.doors ?? []).filter((d) => d.locked);
      for (const d of locked) {
        const opens = (data.script?.triggers ?? []).some((t) =>
          t.then.some((a) => a.do === 'openDoor' && a.tag === d.tag),
        );
        expect(opens, `${mission}/${data.name}: 施錠扉 "${d.tag}" を開ける手段が無い`).toBe(true);
      }
    }
  });

  it('尋問できる相手には tag が付いている', () => {
    for (const { data } of allLevels()) {
      for (const e of data.enemies) {
        if (!e.interrogate) continue;
        expect(e.tag, `${data.id} の尋問対象に tag が無い`).toBeTruthy();
      }
    }
  });
});

describe('会話の進行', () => {
  it('一度見た会話は二度と開かない', () => {
    const d = new DialogueRunner();
    expect(d.start('x', DIALOGUES.daisy)).toBe(true);
    d.stop();
    expect(d.start('x', DIALOGUES.daisy)).toBe(false);
  });

  it('force なら見た会話でも開く', () => {
    const d = new DialogueRunner();
    d.start('x', DIALOGUES.daisy);
    d.stop();
    expect(d.start('x', DIALOGUES.daisy, true)).toBe(true);
  });

  it('見た会話の一覧を保存・復元できる', () => {
    const a = new DialogueRunner();
    a.start('one', DIALOGUES.daisy);
    a.stop();
    const b = new DialogueRunner();
    b.loadSeen(a.savedSeen());
    expect(b.start('one', DIALOGUES.daisy)).toBe(false);
  });
});

describe('場面の種別', () => {
  it('戦わない場面では攻撃が成立しない', () => {
    // 判定は interact.ts に集約してあるので、World.kind だけで決まる
    const w = new World();
    setDifficulty('hotline');
    const walk = CAMPAIGN[0].areas.find((a) => a.kind === 'walk');
    expect(walk, 'walk の場面が存在しない').toBeTruthy();
    loadLevel(w, walk!);
    expect(w.combatEnabled).toBe(false);
  });

  it('ロビーには掟が掛かっている', () => {
    const w = new World();
    setDifficulty('hotline');
    const lobby = CAMPAIGN[2].areas.find((a) => a.kind === 'lobby');
    expect(lobby, 'lobby の場面が存在しない').toBeTruthy();
    loadLevel(w, lobby!);
    expect(w.noKilling).toBe(true);
    expect(w.ruleText.length).toBeGreaterThan(0);
  });

  it('全ミッションに少なくとも 1 エリアある', () => {
    for (const m of CAMPAIGN) {
      expect(m.areas.length, `${m.name} が空`).toBeGreaterThan(0);
      expect(m.subtitle.length).toBeGreaterThan(0);
    }
  });

  it('エリア id が重複していない', () => {
    const ids = allLevels().map((e) => e.data.id);
    expect(new Set(ids).size, `重複した id: ${ids.join(',')}`).toBe(ids.length);
  });
});
