/**
 * ミッション 7「決着」
 *
 *   1 マーカスの家 … 間に合わない
 *   2 雨の水辺     … ヴィゴの部下。最後まで人を前に立たせる男
 *   3 一騎打ち     … ボス 3。刺されて負傷しても手は止まらない
 *   4 動物病院     … エピローグ。戦闘は無い
 *
 * 4 だけテーマが clinic で、影がほぼ落ちない。
 * 全編を暗い色で通してきたぶん、最後の一枚が明るいことに意味を持たせる。
 */

import type { LevelData } from '../schema';
import { CARDS } from '../../story/chapters';
import { box, hWall, vWall } from './helpers';

const F = {
  house: ['#3a3a44', '#2d2d36'] as const,
  study: ['#4a3826', '#3a2c1e'] as const,
  yard: ['#2a3038', '#20252c'] as const,
  pier: ['#2e3440', '#242932'] as const,
  water: ['#1c2a3a', '#14202c'] as const,
  shed: ['#3a4048', '#2e333a'] as const,
  clinicA: ['#cfd8d2', '#b6c2ba'] as const,
  clinicB: ['#c2d4cc', '#a8bcb2'] as const,
  clinicC: ['#d8d2c0', '#c0bba8'] as const,
};

// ---------------------------------------------------------------- 1

const a1: LevelData = {
  id: 'm7a1',
  name: 'マーカスの家',
  theme: 'docks',
  kind: 'combat',
  w: 1080,
  h: 720,
  start: { x: 160, y: 420, angle: 0 },
  startWeapon: 'pistol',
  playerState: { outfit: 'bloody' },
  card: CARDS.m7,
  introDialogue: 'm7a1_intro',
  music: 'dread',
  rooms: [
    { r: [20, 20, 280, 680], style: 'concrete', a: F.yard[0], b: F.yard[1] },
    { r: [320, 20, 340, 320], style: 'wood', a: F.study[0], b: F.study[1] },
    { r: [320, 380, 340, 320], style: 'carpet', a: F.house[0], b: F.house[1] },
    { r: [680, 20, 380, 680], style: 'wood', a: F.study[0], b: F.study[1] },
  ],
  walls: [
    ...box(1080, 720),
    ...vWall(300, 20, 700, [
      [140, 280],
      [480, 620],
    ]),
    ...vWall(660, 20, 700, [
      [120, 260],
      [460, 600],
    ]),
    ...hWall(340, 320, 660, [[440, 580]]),
  ],
  glass: [[660, 120, 20, 140]],
  furniture: [
    { r: [60, 80, 60, 60], kind: 'plant' },
    { r: [60, 580, 160, 60], kind: 'crate' },
    { r: [340, 60, 150, 60], kind: 'desk' },
    { r: [540, 200, 100, 100], kind: 'shelf' },
    { r: [340, 600, 160, 55], kind: 'sofa' },
    { r: [560, 440, 90, 90], kind: 'table' },
    { r: [720, 70, 180, 55], kind: 'sofa' },
    { r: [960, 260, 80, 200], kind: 'shelf' },
    { r: [720, 600, 160, 60], kind: 'table' },
  ],
  doors: [
    { x: 300, y: 140, dir: 'v', len: 140 },
    { x: 660, y: 460, dir: 'v', len: 140 },
    { x: 440, y: 340, dir: 'h', len: 140 },
  ],
  enemies: [
    { x: 200, y: 400, type: 'pistol', angle: 90, outfit: 'suit' },
    { x: 420, y: 220, type: 'smg', angle: 180, outfit: 'suit' },
    { x: 420, y: 500, type: 'melee', angle: 180, outfit: 'suit' },
    { x: 600, y: 660, type: 'shotgun', angle: 180, outfit: 'suit' },
    { x: 760, y: 220, type: 'pistol', angle: 180, outfit: 'suit', patrol: [[760, 220], [1000, 220]] },
    { x: 780, y: 420, type: 'heavy', angle: 180, outfit: 'suit' },
    { x: 1000, y: 640, type: 'rifle', angle: 180, outfit: 'suit' },
  ],
  pickups: [
    { x: 170, y: 250, weapon: 'carbine' },
    { x: 600, y: 380, weapon: 'shotgun' },
  ],
  coins: [
    { x: 240, y: 660, n: 2 },
    { x: 600, y: 130, n: 3 },
  ],
  actors: [{ x: 900, y: 520, angle: -90, who: 'marcus', tag: 'marcus' }],
  lights: [
    { x: 150, y: 360, r: 260, color: '#5a9ad0', intensity: 0.45 },
    { x: 480, y: 180, r: 300, color: '#ff8a2a', intensity: 0.6 },
    { x: 480, y: 540, r: 300, color: '#5a9ad0', intensity: 0.5 },
    { x: 860, y: 200, r: 320, color: '#ff8a2a', intensity: 0.55 },
    { x: 880, y: 560, r: 300, color: '#ff2a3a', intensity: 0.45 },
  ],
  exit: { x: 960, y: 640, r: 44 },
  script: {
    triggers: [
      {
        when: { at: 'enterRect', r: [820, 420, 240, 220] },
        then: [{ do: 'dialogue', id: 'm7a1_dead' }],
      },
      // 全部片付いたあとに電話が鳴る。行き先はここで決まる
      { when: { at: 'enemiesBelow', n: 0 }, then: [{ do: 'dialogue', id: 'm7a1_phone' }] },
    ],
  },
};

// ---------------------------------------------------------------- 2

const a2: LevelData = {
  id: 'm7a2',
  name: '雨の水辺',
  theme: 'docks',
  kind: 'combat',
  w: 1300,
  h: 760,
  start: { x: 100, y: 380, angle: 0 },
  startWeapon: 'pistol',
  playerState: { outfit: 'bloody' },
  introDialogue: 'm7a2_intro',
  music: 'cold',
  rooms: [
    { r: [20, 20, 280, 720], style: 'grate', a: F.pier[0], b: F.pier[1] },
    { r: [320, 20, 460, 340], style: 'concrete', a: F.shed[0], b: F.shed[1] },
    { r: [320, 400, 460, 340], style: 'water', a: F.water[0], b: F.water[1] },
    { r: [800, 20, 480, 720], style: 'grate', a: F.pier[0], b: F.pier[1] },
  ],
  walls: [
    ...box(1300, 760),
    ...vWall(300, 20, 740, [
      [140, 280],
      [500, 640],
    ]),
    ...vWall(780, 20, 740, [
      [120, 260],
      [520, 660],
    ]),
    ...hWall(360, 320, 780, [[480, 620]]),
  ],
  glass: [],
  furniture: [
    { r: [60, 90, 160, 60], kind: 'crate' },
    { r: [60, 600, 160, 60], kind: 'crate' },
    { r: [340, 80, 140, 80], kind: 'crate' },
    { r: [620, 200, 130, 90], kind: 'crate' },
    { r: [340, 640, 140, 70], kind: 'crate' },
    { r: [620, 480, 130, 80], kind: 'crate' },
    { r: [840, 100, 180, 60], kind: 'crate' },
    { r: [1120, 280, 120, 180], kind: 'shelf' },
    { r: [840, 620, 180, 60], kind: 'crate' },
  ],
  doors: [
    { x: 300, y: 140, dir: 'v', len: 140 },
    { x: 780, y: 520, dir: 'v', len: 140 },
    { x: 480, y: 360, dir: 'h', len: 140 },
  ],
  enemies: [
    { x: 200, y: 380, type: 'melee', angle: 0, outfit: 'suit' },
    { x: 420, y: 260, type: 'pistol', angle: 180, outfit: 'suit' },
    { x: 700, y: 100, type: 'rifle', angle: 180, outfit: 'suit' },
    { x: 420, y: 540, type: 'smg', angle: 180, outfit: 'suit' },
    { x: 700, y: 680, type: 'shotgun', angle: 180, outfit: 'suit' },
    { x: 900, y: 300, type: 'heavy', angle: 180, outfit: 'suit' },
    { x: 1060, y: 180, type: 'pistol', angle: 180, outfit: 'suit', patrol: [[1060, 180], [1240, 180]] },
    { x: 1060, y: 540, type: 'smg', angle: 180, outfit: 'suit' },
    { x: 1240, y: 700, type: 'melee', angle: 180, outfit: 'suit' },
  ],
  pickups: [
    { x: 170, y: 260, weapon: 'sawnoff' },
    { x: 560, y: 380, weapon: 'carbine' },
    { x: 900, y: 700, weapon: 'revolver' },
  ],
  coins: [
    { x: 240, y: 700, n: 3 },
    { x: 560, y: 140, n: 3 },
    { x: 1240, y: 120, n: 4 },
  ],
  lights: [
    { x: 150, y: 380, r: 260, color: '#ff8a2a', intensity: 0.45, flicker: 0.9 },
    { x: 520, y: 180, r: 300, color: '#5a9ad0', intensity: 0.5 },
    { x: 520, y: 580, r: 300, color: '#5a9ad0', intensity: 0.45 },
    { x: 980, y: 200, r: 320, color: '#ff8a2a', intensity: 0.5 },
    { x: 1020, y: 600, r: 300, color: '#5a9ad0', intensity: 0.45 },
  ],
  exit: { x: 1230, y: 690, r: 44 },
};

// ---------------------------------------------------------------- 3

/**
 * ヴィゴとの一騎打ち。
 * 護衛は少なく、遮蔽も少ない。銃は効かないので、
 * 最初から最後まで距離を詰めるだけの場面になる。
 */
const a3: LevelData = {
  id: 'm7a3',
  name: '一騎打ち',
  theme: 'docks',
  kind: 'combat',
  w: 900,
  h: 640,
  start: { x: 100, y: 320, angle: 0 },
  startWeapon: 'pistol',
  playerState: { outfit: 'bloody' },
  music: 'hunt',
  rooms: [
    { r: [20, 20, 240, 600], style: 'grate', a: F.pier[0], b: F.pier[1] },
    { r: [280, 20, 600, 600], style: 'water', a: F.water[0], b: F.water[1] },
  ],
  walls: [...box(900, 640), ...vWall(260, 20, 620, [[200, 440]])],
  glass: [],
  furniture: [
    { r: [60, 80, 140, 60], kind: 'crate' },
    { r: [60, 500, 140, 60], kind: 'crate' },
    { r: [400, 100, 120, 70], kind: 'crate' },
    { r: [400, 480, 120, 70], kind: 'crate' },
    { r: [700, 280, 120, 80], kind: 'crate' },
  ],
  doors: [],
  enemies: [
    { x: 380, y: 320, type: 'melee', angle: 180, outfit: 'suit' },
    { x: 560, y: 160, type: 'pistol', angle: 180, outfit: 'suit' },
    { x: 560, y: 480, type: 'smg', angle: 180, outfit: 'suit' },
    {
      x: 800,
      y: 420,
      type: 'melee',
      angle: 180,
      outfit: 'suit',
      weapon: 'knife',
      boss: 'viggo',
      tag: 'viggo',
    },
  ],
  pickups: [{ x: 300, y: 560, weapon: 'knife' }],
  coins: [{ x: 300, y: 90, n: 5 }],
  lights: [
    { x: 150, y: 320, r: 240, color: '#ff8a2a', intensity: 0.45, flicker: 1.0 },
    { x: 480, y: 320, r: 340, color: '#5a9ad0', intensity: 0.5 },
    { x: 800, y: 320, r: 300, color: '#ff2a3a', intensity: 0.45 },
  ],
  exit: { x: 820, y: 560, r: 46 },
  script: {
    triggers: [
      { when: { at: 'enterRect', r: [600, 180, 280, 280] }, then: [{ do: 'dialogue', id: 'm7a3_viggo' }] },
      {
        when: { at: 'killed', tag: 'viggo' },
        then: [
          { do: 'dialogue', id: 'm7a3_stabbed' },
          { do: 'shake', power: 10 },
          { do: 'dialogue', id: 'm7a3_end' },
        ],
      },
    ],
  },
};

// ---------------------------------------------------------------- 4

const a4: LevelData = {
  id: 'm7a4',
  name: '動物病院',
  theme: 'clinic',
  kind: 'walk',
  w: 900,
  h: 600,
  start: { x: 90, y: 500, angle: -45 },
  startWeapon: 'fists',
  playerState: { wounded: true, outfit: 'bloody' },
  card: CARDS.m7_end,
  introDialogue: 'm7a4_clinic',
  music: 'quiet',
  rooms: [
    { r: [20, 20, 300, 560], style: 'tile', a: F.clinicA[0], b: F.clinicA[1] },
    { r: [340, 20, 260, 560], style: 'tile', a: F.clinicB[0], b: F.clinicB[1] },
    { r: [620, 20, 260, 560], style: 'wood', a: F.clinicC[0], b: F.clinicC[1] },
  ],
  walls: [
    ...box(900, 600),
    ...vWall(320, 20, 580, [[260, 380]]),
    ...vWall(600, 20, 580, [[200, 320]]),
  ],
  glass: [],
  furniture: [
    { r: [60, 80, 180, 70], kind: 'gurney' },
    { r: [60, 420, 180, 60], kind: 'counter' },
    { r: [250, 200, 60, 50], kind: 'shelf' },
    { r: [360, 60, 200, 60], kind: 'gurney' },
    { r: [360, 460, 200, 60], kind: 'counter' },
    { r: [640, 60, 170, 50], kind: 'locker' },
    { r: [640, 440, 170, 50], kind: 'locker' },
  ],
  doors: [
    { x: 320, y: 260, dir: 'v', len: 120 },
    { x: 600, y: 200, dir: 'v', len: 120 },
  ],
  enemies: [],
  pickups: [],
  coins: [],
  actors: [
    { x: 760, y: 280, angle: 180, who: 'daisy', talk: true, tag: 'm7a4_dog' },
    // 見なかったことにしてくれる獣医。この物語で唯一、誰も殺さない人物
    { x: 200, y: 200, angle: 90, who: 'vet', talk: true, tag: 'm7a4_vet' },
  ],
  lights: [
    { x: 170, y: 300, r: 320, color: '#eef6f0', intensity: 0.9 },
    { x: 470, y: 300, r: 320, color: '#eef6f0', intensity: 0.9 },
    { x: 750, y: 300, r: 300, color: '#fff0d0', intensity: 0.85 },
  ],
  exit: { x: 780, y: 520, r: 46 },
};

export const RAIN: LevelData[] = [a1, a2, a3, a4];
