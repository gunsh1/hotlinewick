/**
 * ミッション 6「復讐」
 *
 *   1 倉庫        … 素手・スーツなし・低速から始まる。奪って盛り返す
 *   2 ヨセフの部屋 … ボス 2
 *
 * 1 が企画書 19 章の「計画が崩れ、その場のすべてを使って切り抜ける」に
 * 一番近い場面になる。持ち物が何も無い状態を、あえて一度だけ作る。
 */

import type { LevelData } from '../schema';
import { box, hWall, vWall } from './helpers';

const F = {
  floorA: ['#2e3440', '#242932'] as const,
  floorB: ['#3a4048', '#2e333a'] as const,
  office: ['#4a4230', '#3a3426'] as const,
  room: ['#5a2038', '#43182a'] as const,
  hall: ['#333a44', '#282e36'] as const,
};

// ---------------------------------------------------------------- 1 倉庫

const a1: LevelData = {
  id: 'm6a1',
  name: '倉庫',
  theme: 'docks',
  kind: 'combat',
  w: 1240,
  h: 780,
  start: { x: 100, y: 390, angle: 0 },
  // 何も持っていない。ここだけ素手で始まる
  startWeapon: 'fists',
  playerState: { wounded: true, noSuit: true, outfit: 'bloody' },
  introDialogue: 'm6a1_intro',
  // 追う側の音。上物を持たず、低音だけが休まず刻む
  music: 'hunt',
  rooms: [
    { r: [20, 20, 260, 740], style: 'grate', a: F.floorA[0], b: F.floorA[1] },
    { r: [300, 20, 480, 360], style: 'concrete', a: F.floorB[0], b: F.floorB[1] },
    { r: [300, 400, 480, 360], style: 'grate', a: F.floorA[0], b: F.floorA[1] },
    { r: [800, 20, 420, 740], style: 'concrete', a: F.hall[0], b: F.hall[1] },
  ],
  walls: [
    ...box(1240, 780),
    ...vWall(280, 20, 760, [
      [140, 280],
      [520, 660],
    ]),
    ...vWall(780, 20, 760, [
      [120, 260],
      [540, 680],
    ]),
    ...hWall(380, 300, 780, [[460, 600]]),
  ],
  glass: [[780, 120, 20, 140]],
  furniture: [
    { r: [60, 90, 160, 60], kind: 'crate' },
    { r: [60, 620, 160, 60], kind: 'crate' },
    { r: [340, 80, 140, 90], kind: 'crate' },
    { r: [600, 200, 140, 90], kind: 'crate' },
    { r: [340, 620, 140, 90], kind: 'crate' },
    { r: [620, 460, 120, 80], kind: 'crate' },
    { r: [840, 80, 180, 60], kind: 'shelf' },
    { r: [1060, 300, 100, 180], kind: 'shelf' },
    { r: [840, 640, 160, 60], kind: 'crate' },
  ],
  doors: [
    { x: 280, y: 140, dir: 'v', len: 140 },
    { x: 780, y: 540, dir: 'v', len: 140 },
    { x: 460, y: 380, dir: 'h', len: 140 },
  ],
  enemies: [
    // 最初の 1 体は近接。素手でも崩せる相手を必ず先に置く。
    // 背を向けさせる。素手で丸腰の場面で正面から突っ込ませると、
    // 選ぶ余地の無いまま殴り殺されて終わる（実測 1.1 秒）。
    // 背中を見せていれば、忍び寄るか置いて逃げるかを自分で決められる
    { x: 230, y: 390, type: 'melee', angle: 0, outfit: 'suit', weapon: 'bat' },
    { x: 420, y: 300, type: 'pistol', angle: 180, outfit: 'suit' },
    { x: 680, y: 120, type: 'smg', angle: 180, outfit: 'suit' },
    { x: 420, y: 520, type: 'shotgun', angle: 180, outfit: 'suit' },
    { x: 700, y: 700, type: 'melee', angle: 180, outfit: 'suit' },
    { x: 900, y: 240, type: 'pistol', angle: 180, outfit: 'suit', patrol: [[900, 240], [1140, 240]] },
    { x: 900, y: 460, type: 'heavy', angle: 180, outfit: 'suit' },
    { x: 1140, y: 620, type: 'rifle', angle: 180, outfit: 'suit' },
  ],
  pickups: [{ x: 200, y: 250, weapon: 'knife' }],
  coins: [
    { x: 200, y: 500, n: 2 },
    { x: 560, y: 300, n: 3 },
    { x: 1160, y: 120, n: 4 },
  ],
  lights: [
    { x: 150, y: 380, r: 260, color: '#ff8a2a', intensity: 0.5, flicker: 0.8 },
    { x: 520, y: 180, r: 320, color: '#5a9ad0', intensity: 0.55 },
    { x: 520, y: 580, r: 320, color: '#ff8a2a', intensity: 0.45 },
    { x: 960, y: 200, r: 320, color: '#5a9ad0', intensity: 0.55 },
    { x: 1000, y: 600, r: 300, color: '#ff8a2a', intensity: 0.5, flicker: 0.5 },
  ],
  exit: { x: 1160, y: 700, r: 44 },
  script: {
    triggers: [
      {
        // マーカスの援護。素手のまま追い詰められた頃に入る
        when: { at: 'time', t: 26 },
        then: [
          { do: 'snipe', from: [620, -260], count: 2, delay: 0.8 },
          { do: 'dialogue', id: 'm6a1_marcus' },
        ],
      },
      {
        when: { at: 'enemiesBelow', n: 4 },
        then: [{ do: 'snipe', from: [-260, 390], count: 1 }],
      },
      // 床の銃を拾い直す。重さが手に戻る場面
      { when: { at: 'enterRect', r: [320, 400, 200, 180] }, then: [{ do: 'dialogue', id: 'm6a1_gun' }] },
    ],
  },
};

// ---------------------------------------------------------------- 2 ヨセフ

const a2: LevelData = {
  id: 'm6a2',
  name: 'ヨセフの部屋',
  theme: 'docks',
  kind: 'combat',
  w: 1020,
  h: 680,
  start: { x: 90, y: 340, angle: 0 },
  startWeapon: 'pistol',
  playerState: { wounded: true, outfit: 'bloody' },
  outroDialogue: 'm6a2_done',
  music: 'hunt',
  rooms: [
    { r: [20, 20, 260, 640], style: 'grate', a: F.floorA[0], b: F.floorA[1] },
    { r: [300, 20, 320, 300], style: 'wood', a: F.office[0], b: F.office[1] },
    { r: [300, 360, 320, 300], style: 'concrete', a: F.hall[0], b: F.hall[1] },
    { r: [640, 20, 360, 640], style: 'carpet', a: F.room[0], b: F.room[1] },
  ],
  walls: [
    ...box(1020, 680),
    ...vWall(280, 20, 660, [
      [120, 260],
      [440, 580],
    ]),
    ...vWall(620, 20, 660, [[260, 400]]),
    ...hWall(320, 300, 620, [[420, 540]]),
  ],
  glass: [
    [620, 100, 20, 120],
    [620, 460, 20, 140],
  ],
  furniture: [
    { r: [60, 100, 140, 60], kind: 'crate' },
    { r: [60, 540, 140, 60], kind: 'crate' },
    { r: [330, 60, 130, 60], kind: 'desk' },
    { r: [500, 200, 90, 90], kind: 'crate' },
    { r: [330, 440, 150, 60], kind: 'shelf' },
    { r: [500, 580, 100, 60], kind: 'crate' },
    { r: [680, 70, 200, 55], kind: 'sofa' },
    { r: [900, 260, 80, 160], kind: 'shelf' },
    { r: [680, 560, 180, 60], kind: 'table' },
  ],
  doors: [
    { x: 280, y: 120, dir: 'v', len: 140 },
    { x: 620, y: 260, dir: 'v', len: 140 },
    { x: 420, y: 320, dir: 'h', len: 120 },
  ],
  enemies: [
    { x: 200, y: 200, type: 'rifle', angle: 90, outfit: 'suit' },
    { x: 200, y: 480, type: 'smg', angle: 90, outfit: 'suit' },
    { x: 460, y: 200, type: 'smg', angle: 180, outfit: 'suit' },
    { x: 460, y: 530, type: 'shotgun', angle: 180, outfit: 'suit' },
    { x: 720, y: 200, type: 'heavy', angle: 180, outfit: 'suit' },
    { x: 940, y: 130, type: 'rifle', angle: 180, outfit: 'suit' },
    { x: 720, y: 440, type: 'smg', angle: 180, outfit: 'suit' },
    // ヨセフ。銃では倒せない。護衛を崩してから近づくしかない
    {
      x: 940,
      y: 520,
      type: 'pistol',
      angle: 180,
      outfit: 'suit',
      weapon: 'pistol',
      boss: 'iosef',
      tag: 'iosef',
    },
  ],
  pickups: [
    { x: 160, y: 340, weapon: 'smg' },
    { x: 560, y: 380, weapon: 'shotgun' },
    { x: 860, y: 340, weapon: 'revolver' },
  ],
  coins: [
    { x: 250, y: 620, n: 3 },
    { x: 560, y: 120, n: 3 },
    { x: 980, y: 620, n: 5 },
  ],
  lights: [
    { x: 150, y: 340, r: 260, color: '#5a9ad0', intensity: 0.5 },
    { x: 460, y: 160, r: 300, color: '#ff8a2a', intensity: 0.6 },
    { x: 460, y: 500, r: 300, color: '#5a9ad0', intensity: 0.5 },
    { x: 820, y: 180, r: 340, color: '#ff8a2a', intensity: 0.7 },
    { x: 820, y: 520, r: 320, color: '#ff2a3a', intensity: 0.6 },
  ],
  exit: { x: 940, y: 620, r: 44 },
  script: {
    triggers: [
      {
        when: { at: 'enterRect', r: [660, 300, 340, 360] },
        then: [{ do: 'dialogue', id: 'm6a2_iosef' }],
      },
    ],
  },
};

export const RECKONING: LevelData[] = [a1, a2];
