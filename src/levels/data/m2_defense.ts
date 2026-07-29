/**
 * ミッション 2「返り討ち」
 *
 * 初めて撃てる場面。教える順序を兼ねている。
 *   1 玄関ホール … 移動・射撃・音の伝播
 *   2 居間と階段 … ドアキックと近接、拾い直し
 *   3 ガレージ   … 重装敵とスーツ
 *
 * 舞台は自宅そのまま。ミッション 1 で歩いた場所が
 * そのまま戦場になるのが、この物語の入り方になる。
 */

import type { LevelData } from '../schema';
import { CARDS } from '../../story/chapters';
import { box, hWall, vWall } from './helpers';

const F = {
  porch: ['#3f4249', '#32343a'] as const,
  hall: ['#4a3a2c', '#3a2d22'] as const,
  living: ['#6a3038', '#50232a'] as const,
  dining: ['#495562', '#39434e'] as const,
  stair: ['#5a5448', '#464137'] as const,
  bedroom: ['#3a4560', '#2d364c'] as const,
  garage: ['#3a3d44', '#2e3036'] as const,
  workshop: ['#4a4230', '#3a3426'] as const,
};

const LIGHT_WARM = '#ffa040';
const LIGHT_COOL = '#6ea8ff';

// ---------------------------------------------------------------- 1

const a1: LevelData = {
  id: 'm2a1',
  name: '玄関ホール',
  theme: 'house',
  kind: 'combat',
  w: 1100,
  h: 760,
  start: { x: 100, y: 660, angle: -45 },
  startWeapon: 'pistol',
  playerState: { outfit: 'suit' },
  card: CARDS.m2,
  introDialogue: 'm2a1_intro',
  // 自宅と同じテーマだが、ここからは撃ち合いになる。
  // 打楽器の無い曲のままだと、戦っていることが耳に伝わらない
  music: 'drive',
  rooms: [
    { r: [20, 20, 280, 720], style: 'concrete', a: F.porch[0], b: F.porch[1] },
    { r: [320, 20, 380, 360], style: 'wood', a: F.hall[0], b: F.hall[1] },
    { r: [320, 400, 380, 340], style: 'rug', a: F.living[0], b: F.living[1] },
    { r: [720, 20, 360, 720], style: 'tile', a: F.dining[0], b: F.dining[1] },
  ],
  walls: [
    ...box(1100, 760),
    ...vWall(300, 20, 740, [[320, 440]]),
    ...vWall(700, 20, 740, [
      [120, 240],
      [520, 640],
    ]),
    ...hWall(380, 320, 700, [[480, 580]]),
  ],
  glass: [],
  furniture: [
    { r: [60, 80, 60, 110], kind: 'shelf' },
    { r: [190, 560, 60, 60], kind: 'plant' },
    { r: [340, 60, 150, 50], kind: 'sofa' },
    { r: [600, 200, 60, 90], kind: 'tv' },
    { r: [350, 620, 130, 60], kind: 'table' },
    { r: [760, 90, 200, 45], kind: 'counter' },
    { r: [780, 420, 140, 70], kind: 'table' },
    { r: [980, 620, 60, 60], kind: 'plant' },
  ],
  doors: [
    { x: 300, y: 320, dir: 'v', len: 120 },
    { x: 700, y: 120, dir: 'v', len: 120 },
    { x: 700, y: 520, dir: 'v', len: 120 },
  ],
  enemies: [
    { x: 420, y: 200, type: 'pistol', angle: 180, outfit: 'suit', patrol: [[420, 200], [420, 320]] },
    // 壁 1 枚を挟んで音が届く距離。一発で 2 体が動くことを最初に体験させる
    { x: 560, y: 500, type: 'melee', angle: 180, outfit: 'suit' },
    { x: 620, y: 660, type: 'pistol', angle: 180, outfit: 'suit' },
    { x: 840, y: 240, type: 'smg', angle: 90, outfit: 'suit', patrol: [[840, 240], [1000, 240], [1000, 380]] },
    { x: 900, y: 600, type: 'pistol', angle: -90, outfit: 'suit' },
  ],
  pickups: [
    { x: 240, y: 200, weapon: 'bat' },
    { x: 520, y: 640, weapon: 'pistol' },
  ],
  coins: [
    { x: 460, y: 120, n: 1 },
    { x: 880, y: 700, n: 2 },
  ],
  lights: [
    { x: 150, y: 400, r: 260, color: LIGHT_COOL, intensity: 0.55 },
    { x: 500, y: 180, r: 340, color: LIGHT_WARM, intensity: 0.8 },
    { x: 500, y: 580, r: 320, color: '#ff6a4a', intensity: 0.7 },
    { x: 880, y: 200, r: 340, color: LIGHT_WARM, intensity: 0.6 },
    { x: 900, y: 620, r: 300, color: LIGHT_COOL, intensity: 0.5 },
  ],
  exit: { x: 1000, y: 690, r: 44 },
  script: {
    triggers: [
      // 五年ぶりの一発。撃った瞬間にだけ出す
      { when: { at: 'playerFired' }, then: [{ do: 'dialogue', id: 'm2a1_first' }] },
    ],
  },
};

// ---------------------------------------------------------------- 2

const a2: LevelData = {
  id: 'm2a2',
  name: '居間と階段',
  theme: 'house',
  kind: 'combat',
  w: 1200,
  h: 820,
  start: { x: 90, y: 740, angle: -90 },
  startWeapon: 'pistol',
  playerState: { outfit: 'suit' },
  introDialogue: 'm2a2_intro',
  music: 'drive',
  rooms: [
    { r: [20, 20, 240, 780], style: 'wood', a: F.hall[0], b: F.hall[1] },
    { r: [280, 20, 340, 380], style: 'rug', a: F.living[0], b: F.living[1] },
    { r: [280, 420, 340, 380], style: 'stone', a: F.stair[0], b: F.stair[1] },
    { r: [640, 20, 540, 380], style: 'carpet', a: F.bedroom[0], b: F.bedroom[1] },
    { r: [640, 420, 540, 380], style: 'tile', a: F.dining[0], b: F.dining[1] },
  ],
  walls: [
    ...box(1200, 820),
    ...vWall(260, 20, 800, [
      [140, 260],
      [560, 680],
    ]),
    ...vWall(620, 20, 800, [
      [200, 320],
      [600, 720],
    ]),
    ...hWall(400, 280, 620, [[440, 560]]),
    ...hWall(400, 640, 1180, [[880, 1000]]),
  ],
  // 開口部そのものをガラスで塞ぐ。向こうは見えるが通れない
  glass: [[620, 200, 20, 120]],
  furniture: [
    { r: [60, 320, 50, 160], kind: 'shelf' },
    { r: [300, 60, 170, 55], kind: 'sofa' },
    { r: [500, 300, 100, 60], kind: 'table' },
    { r: [320, 640, 120, 60], kind: 'crate' },
    { r: [700, 70, 130, 160], kind: 'bed' },
    { r: [1020, 80, 120, 60], kind: 'desk' },
    { r: [700, 620, 200, 45], kind: 'counter' },
    { r: [1040, 560, 100, 60], kind: 'table' },
  ],
  doors: [
    { x: 260, y: 140, dir: 'v', len: 120 },
    { x: 260, y: 560, dir: 'v', len: 120 },
    { x: 620, y: 600, dir: 'v', len: 120 },
    { x: 880, y: 400, dir: 'h', len: 120 },
  ],
  enemies: [
    { x: 380, y: 200, type: 'melee', angle: 90, outfit: 'suit' },
    { x: 540, y: 120, type: 'pistol', angle: 180, outfit: 'suit', patrol: [[540, 120], [340, 250]] },
    { x: 400, y: 520, type: 'shotgun', angle: 0, outfit: 'suit' },
    { x: 760, y: 320, type: 'smg', angle: 180, outfit: 'suit' },
    { x: 1080, y: 250, type: 'pistol', angle: 180, outfit: 'suit', patrol: [[1080, 250], [1080, 100]] },
    { x: 820, y: 730, type: 'melee', angle: -90, outfit: 'suit' },
    { x: 1080, y: 700, type: 'pistol', angle: 180, outfit: 'suit' },
  ],
  pickups: [
    { x: 160, y: 200, weapon: 'knife' },
    { x: 480, y: 740, weapon: 'shotgun' },
    { x: 960, y: 320, weapon: 'pistol' },
  ],
  coins: [
    { x: 560, y: 480, n: 2 },
    { x: 1120, y: 460, n: 3 },
  ],
  lights: [
    { x: 140, y: 420, r: 280, color: LIGHT_COOL, intensity: 0.5 },
    { x: 440, y: 180, r: 320, color: LIGHT_WARM, intensity: 0.8 },
    { x: 440, y: 620, r: 300, color: '#ff6a4a', intensity: 0.6 },
    { x: 880, y: 200, r: 360, color: LIGHT_COOL, intensity: 0.65 },
    { x: 900, y: 640, r: 340, color: LIGHT_WARM, intensity: 0.6 },
  ],
  exit: { x: 1120, y: 760, r: 44 },
  script: {
    triggers: [
      { when: { at: 'enterRect', r: [660, 40, 200, 220] }, then: [{ do: 'dialogue', id: 'm2a2_bedroom' }] },
    ],
  },
};

// ---------------------------------------------------------------- 3

const a3: LevelData = {
  id: 'm2a3',
  name: 'ガレージ',
  theme: 'house',
  kind: 'combat',
  w: 1220,
  h: 780,
  start: { x: 90, y: 390, angle: 0 },
  startWeapon: 'pistol',
  playerState: { outfit: 'suit' },
  outroDialogue: 'm2a3_outro',
  music: 'drive',
  rooms: [
    { r: [20, 20, 260, 740], style: 'concrete', a: F.workshop[0], b: F.workshop[1] },
    { r: [300, 20, 560, 740], style: 'concrete', a: F.garage[0], b: F.garage[1] },
    { r: [880, 20, 320, 360], style: 'tile', a: F.dining[0], b: F.dining[1] },
    { r: [880, 400, 320, 360], style: 'wood', a: F.hall[0], b: F.hall[1] },
  ],
  walls: [
    ...box(1220, 780),
    ...vWall(280, 20, 760, [
      [180, 300],
      [500, 620],
    ]),
    ...vWall(860, 20, 760, [
      [120, 240],
      [520, 640],
    ]),
    ...hWall(380, 880, 1200, [[1020, 1140]]),
  ],
  glass: [[860, 120, 20, 120]],
  furniture: [
    { r: [50, 60, 70, 200], kind: 'shelf' },
    { r: [60, 620, 120, 80], kind: 'crate' },
    { r: [360, 120, 240, 120], kind: 'car' },
    { r: [640, 470, 240, 120], kind: 'car' },
    { r: [340, 600, 110, 70], kind: 'crate' },
    { r: [700, 90, 60, 60], kind: 'crate' },
    { r: [920, 90, 200, 45], kind: 'counter' },
    { r: [1040, 560, 110, 70], kind: 'table' },
  ],
  doors: [
    { x: 280, y: 180, dir: 'v', len: 120 },
    { x: 860, y: 520, dir: 'v', len: 120 },
    { x: 1020, y: 380, dir: 'h', len: 120 },
  ],
  enemies: [
    { x: 400, y: 330, type: 'pistol', angle: 180, outfit: 'suit' },
    { x: 620, y: 660, type: 'melee', angle: 180, outfit: 'suit' },
    // 重装。正面からは弾かれるので、近づくか回り込むしかない
    { x: 700, y: 300, type: 'heavy', angle: 180, outfit: 'suit' },
    { x: 780, y: 690, type: 'smg', angle: 180, outfit: 'suit' },
    { x: 960, y: 250, type: 'pistol', angle: 180, outfit: 'suit', patrol: [[960, 250], [1140, 250]] },
    { x: 960, y: 690, type: 'shotgun', angle: 180, outfit: 'suit' },
    { x: 1120, y: 480, type: 'pistol', angle: 180, outfit: 'suit' },
  ],
  pickups: [
    { x: 200, y: 400, weapon: 'bat' },
    { x: 480, y: 340, weapon: 'smg' },
    { x: 700, y: 620, weapon: 'pistol' },
  ],
  coins: [
    { x: 200, y: 120, n: 3 },
    { x: 620, y: 250, n: 2 },
    { x: 1150, y: 700, n: 3 },
  ],
  lights: [
    { x: 150, y: 380, r: 300, color: LIGHT_WARM, intensity: 0.55 },
    { x: 480, y: 200, r: 360, color: '#c8d8f0', intensity: 0.65, flicker: 0.6 },
    { x: 560, y: 600, r: 340, color: LIGHT_COOL, intensity: 0.6 },
    { x: 1020, y: 200, r: 320, color: LIGHT_WARM, intensity: 0.7 },
    { x: 1040, y: 600, r: 300, color: '#ff6a4a', intensity: 0.6 },
  ],
  exit: { x: 1140, y: 700, r: 44 },
  script: {
    triggers: [
      { when: { at: 'enterRect', r: [320, 260, 260, 200] }, then: [{ do: 'dialogue', id: 'm2a3_garage' }] },
    ],
  },
};

export const DEFENSE: LevelData[] = [a1, a2, a3];
