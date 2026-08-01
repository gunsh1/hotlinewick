/**
 * ミッション 5「教会」
 *
 *   1 ロビー … マーカスと会う。金貨を使う最後の機会
 *   2 身廊   … ステンドグラスの色光。遮蔽の少ない広間
 *   3 資産庫 … 燃やす。ヴィゴが何者でもなくなる場所
 *   4 路上   … 車に轢かれ、捕らわれる（操作を奪う）
 *
 * 3 の火は演出だけではなく、次のミッションの前提になる。
 * ここで全部燃やしたからヴィゴは自ら出てくる。
 */

import type { LevelData } from '../schema';
import { continentalLobby } from './continental_lobby';
import { box, hWall, vWall } from './helpers';

const F = {
  nave: ['#5a5548', '#464236'] as const, // 身廊の石
  aisle: ['#4a4a58', '#3a3a45'] as const, // 側廊
  apse: ['#6a5a30', '#523f22'] as const, // 内陣の金
  crypt: ['#3a3630', '#2c2a25'] as const, // 地下
  vault: ['#4a4030', '#3a3226'] as const, // 資産庫
  street: ['#2e3440', '#242932'] as const,
};

const a1 = continentalLobby({
  id: 'm5a1',
  name: 'コンチネンタル ロビー',
  introDialogue: 'marcus_lobby',
  actors: [
    { x: 300, y: 380, angle: 90, who: 'marcus', talk: true, tag: 'marcus_lobby' },
    { x: 790, y: 470, angle: 180, who: 'charon', talk: true, tag: 'charon' },
    { x: 700, y: 470, angle: 180, who: 'winston', talk: true, tag: 'winston_again' },
  ],
});

// ---------------------------------------------------------------- 2 身廊

const a2: LevelData = {
  id: 'm5a2',
  name: '身廊',
  theme: 'church',
  kind: 'combat',
  w: 1200,
  h: 820,
  start: { x: 100, y: 410, angle: 0 },
  startWeapon: 'pistol',
  playerState: { outfit: 'suit' },
  introDialogue: 'm5a2_intro',
  // 聖歌。撃ち合いが始まっても曲は変わらず、そこだけ音が浮く
  music: 'choir',
  rooms: [
    { r: [20, 20, 240, 780], style: 'stone', a: F.aisle[0], b: F.aisle[1] },
    { r: [280, 20, 560, 780], style: 'stone', a: F.nave[0], b: F.nave[1] },
    { r: [860, 20, 320, 380], style: 'marble', a: F.apse[0], b: F.apse[1] },
    { r: [860, 420, 320, 380], style: 'stone', a: F.aisle[0], b: F.aisle[1] },
  ],
  walls: [
    ...box(1200, 820),
    ...vWall(260, 20, 800, [
      [140, 280],
      [560, 700],
    ]),
    ...vWall(840, 20, 800, [
      [160, 300],
      [540, 680],
    ]),
    ...hWall(400, 860, 1180, [[980, 1100]]),
  ],
  // 側面のステンドグラス。撃てば割れるので、抜け道にもなる
  glass: [
    [260, 340, 20, 140],
    [840, 340, 20, 140],
  ],
  furniture: [
    { r: [60, 100, 60, 160], kind: 'shelf' },
    { r: [60, 600, 160, 50], kind: 'pew' },
    { r: [320, 120, 200, 40], kind: 'pew' },
    { r: [600, 120, 200, 40], kind: 'pew' },
    { r: [320, 240, 200, 40], kind: 'pew' },
    { r: [600, 240, 200, 40], kind: 'pew' },
    { r: [320, 560, 200, 40], kind: 'pew' },
    { r: [600, 560, 200, 40], kind: 'pew' },
    { r: [320, 680, 200, 40], kind: 'pew' },
    { r: [600, 680, 200, 40], kind: 'pew' },
    { r: [940, 120, 160, 70], kind: 'altar' },
    { r: [940, 600, 160, 60], kind: 'shelf' },
  ],
  doors: [
    { x: 260, y: 140, dir: 'v', len: 140 },
    { x: 840, y: 540, dir: 'v', len: 140 },
    { x: 980, y: 400, dir: 'h', len: 120 },
  ],
  enemies: [
    // 側廊の見張り。開幕にこちらを向けない。
    // 入って来る扉を正面から狙って立たせると、振り向く前に撃たれて終わる ──
    // 難しいのではなく、何が起きたか分からないまま死ぬだけになる。
    // 背を向けて立たせ、巡回で降りてくる形にすれば、
    // 「近づいてくる脅威」として見えるので、同じ敵が同じ場所にいても意味が変わる
    { x: 180, y: 120, type: 'pistol', angle: -90, outfit: 'coat', patrol: [[180, 120], [180, 300]] },
    { x: 400, y: 420, type: 'melee', angle: 180, outfit: 'coat' },
    { x: 700, y: 420, type: 'shotgun', angle: 180, outfit: 'coat' },
    { x: 560, y: 180, type: 'smg', angle: 90, outfit: 'coat' },
    { x: 560, y: 480, type: 'pistol', angle: -90, outfit: 'coat' },
    { x: 960, y: 300, type: 'rifle', angle: 180, outfit: 'coat' },
    { x: 1120, y: 280, type: 'smg', angle: 180, outfit: 'coat' },
    { x: 1020, y: 720, type: 'heavy', angle: 180, outfit: 'coat' },
  ],
  pickups: [
    { x: 180, y: 700, weapon: 'axe' },
    { x: 560, y: 420, weapon: 'shotgun' },
    { x: 900, y: 480, weapon: 'carbine' },
  ],
  coins: [
    { x: 180, y: 380, n: 2 },
    { x: 560, y: 330, n: 2 },
    { x: 1120, y: 480, n: 4 },
  ],
  lights: [
    // ステンドグラスから落ちてくる色。位置は窓の内側
    { x: 300, y: 400, r: 300, color: '#ff2a3a', intensity: 0.7 },
    { x: 820, y: 400, r: 300, color: '#4a86ff', intensity: 0.7 },
    { x: 560, y: 140, r: 340, color: '#ffc84a', intensity: 0.65 },
    { x: 560, y: 700, r: 320, color: '#4a86ff', intensity: 0.55 },
    { x: 1000, y: 180, r: 320, color: '#ffc84a', intensity: 0.85 },
    { x: 1020, y: 640, r: 300, color: '#ff2a3a', intensity: 0.5 },
  ],
  exit: { x: 1120, y: 720, r: 44 },
  script: {
    triggers: [
      { when: { at: 'enterRect', r: [900, 60, 260, 200] }, then: [{ do: 'dialogue', id: 'm5a2_priest' }] },
    ],
  },
};

// ---------------------------------------------------------------- 3 資産庫

const a3: LevelData = {
  id: 'm5a3',
  name: '資産庫',
  theme: 'church',
  kind: 'combat',
  w: 1100,
  h: 700,
  start: { x: 160, y: 340, angle: 0 },
  startWeapon: 'carbine',
  playerState: { outfit: 'suit' },
  music: 'dread',
  rooms: [
    { r: [20, 20, 280, 660], style: 'stone', a: F.crypt[0], b: F.crypt[1] },
    { r: [320, 20, 380, 300], style: 'concrete', a: F.vault[0], b: F.vault[1] },
    { r: [320, 360, 380, 320], style: 'concrete', a: F.vault[0], b: F.vault[1] },
    { r: [720, 20, 360, 660], style: 'marble', a: F.apse[0], b: F.apse[1] },
  ],
  walls: [
    ...box(1100, 700),
    ...vWall(300, 20, 680, [
      [140, 260],
      [460, 580],
    ]),
    ...vWall(700, 20, 680, [
      [120, 240],
      [440, 560],
    ]),
    ...hWall(320, 320, 700, [[440, 560]]),
  ],
  glass: [[700, 120, 20, 120]],
  furniture: [
    { r: [50, 60, 70, 160], kind: 'shelf' },
    { r: [60, 540, 160, 60], kind: 'crate' },
    { r: [340, 60, 130, 110], kind: 'safe' },
    { r: [540, 60, 130, 110], kind: 'safe' },
    { r: [340, 400, 150, 60], kind: 'shelf' },
    { r: [540, 400, 130, 60], kind: 'crate' },
    { r: [340, 590, 320, 60], kind: 'shelf' },
    { r: [760, 60, 130, 110], kind: 'safe' },
    { r: [940, 300, 100, 200], kind: 'shelf' },
  ],
  doors: [
    { x: 300, y: 140, dir: 'v', len: 120 },
    { x: 700, y: 440, dir: 'v', len: 120 },
    { x: 440, y: 320, dir: 'h', len: 120 },
  ],
  enemies: [
    { x: 200, y: 300, type: 'smg', angle: 90, outfit: 'coat' },
    { x: 500, y: 240, type: 'shotgun', angle: 180, outfit: 'coat' },
    { x: 380, y: 300, type: 'melee', angle: 180, outfit: 'coat' },
    { x: 500, y: 520, type: 'shotgun', angle: 180, outfit: 'coat' },
    { x: 620, y: 520, type: 'heavy', angle: 180, outfit: 'coat' },
    { x: 800, y: 300, type: 'rifle', angle: 180, outfit: 'coat' },
    { x: 1000, y: 620, type: 'smg', angle: 180, outfit: 'coat' },
    { x: 800, y: 620, type: 'smg', angle: 180, outfit: 'coat' },
  ],
  pickups: [
    { x: 160, y: 420, weapon: 'axe' },
    { x: 620, y: 200, weapon: 'sawnoff' },
    { x: 900, y: 200, weapon: 'rifle' },
  ],
  coins: [
    { x: 200, y: 640, n: 4 },
    { x: 620, y: 480, n: 4 },
    { x: 1000, y: 120, n: 5 },
  ],
  lights: [
    { x: 150, y: 340, r: 280, color: '#ffc84a', intensity: 0.5, flicker: 0.7 },
    { x: 500, y: 180, r: 320, color: '#ff7a2a', intensity: 0.7 },
    { x: 500, y: 520, r: 320, color: '#ffc84a', intensity: 0.6 },
    { x: 880, y: 180, r: 320, color: '#ffc84a', intensity: 0.8 },
    { x: 900, y: 560, r: 300, color: '#ff7a2a', intensity: 0.6 },
  ],
  exit: { x: 1010, y: 620, r: 44 },
  script: {
    triggers: [
      {
        // 全部燃やす。ここが「ヴィゴが何者でもなくなる」場面
        when: { at: 'enemiesBelow', n: 0 },
        then: [
          { do: 'dialogue', id: 'm5a3_burn' },
          { do: 'shake', power: 8 },
          { do: 'dialogue', id: 'm5a3_viggo_call' },
        ],
      },
    ],
  },
};

// ---------------------------------------------------------------- 4 路上

const a4: LevelData = {
  id: 'm5a4',
  name: '路上',
  theme: 'docks',
  kind: 'cutscene',
  w: 900,
  h: 520,
  start: { x: 180, y: 260, angle: 0 },
  startWeapon: 'fists',
  playerState: { outfit: 'bloody' },
  music: 'dread',
  rooms: [{ r: [20, 20, 860, 480], style: 'concrete', a: F.street[0], b: F.street[1] }],
  walls: [...box(900, 520)],
  glass: [],
  furniture: [
    { r: [60, 60, 120, 60], kind: 'crate' },
    { r: [740, 380, 120, 60], kind: 'crate' },
  ],
  doors: [],
  enemies: [],
  pickups: [],
  actors: [
    { x: 980, y: 260, angle: 180, who: 'thug', tag: 'car' },
    { x: 700, y: 120, angle: 180, who: 'viggo', tag: 'viggo' },
    { x: 760, y: 400, angle: 180, who: 'thug', tag: 'goon' },
  ],
  lights: [
    { x: 200, y: 120, r: 260, color: '#ff8a2a', intensity: 0.55 },
    { x: 700, y: 380, r: 300, color: '#5a9ad0', intensity: 0.5 },
  ],
  script: {
    timeline: [
      { kind: 'fade', to: 0, t: 0.7 },
      { kind: 'camera', x: 400, y: 260, t: 0.1 },
      { kind: 'wait', t: 0.8 },
      // 車が突っ込んでくる
      { kind: 'move', tag: 'car', x: 220, y: 260, t: 0.5 },
      { kind: 'wait', t: 0.5 },
      { kind: 'shake', power: 24 },
      { kind: 'fx', fx: 'impact', x: 200, y: 260, power: 2 },
      { kind: 'fx', fx: 'blood', x: 195, y: 262, power: 1.2 },
      { kind: 'camera', x: 260, y: 260, t: 0.4 },
      { kind: 'wait', t: 1.2 },
      { kind: 'move', tag: 'viggo', x: 340, y: 250, t: 1.6 },
      { kind: 'move', tag: 'goon', x: 380, y: 340, t: 1.6 },
      { kind: 'wait', t: 1.7 },
      { kind: 'dialogue', id: 'm5a4_caught' },
      { kind: 'fade', to: 1, t: 1.4 },
      { kind: 'wait', t: 1.6 },
      { kind: 'end' },
    ],
  },
};

export const CHURCH: LevelData[] = [a1, a2, a3, a4];
