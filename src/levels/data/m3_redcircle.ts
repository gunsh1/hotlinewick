/**
 * ミッション 3「赤い円」
 *
 *   1 ロビー        … ウィンストンがヨセフの居場所を告げる。掟を教わる
 *   2 クラブ入口    … 用心棒を尋問する。殺すと居場所が分からなくなる
 *   3 浴場          … 湯気で視界が利かない。相手も同じ
 *   4 ダンスフロア  … 音楽が大きく、銃声が誰にも届かない
 *   5 VIP           … ヨセフは逃げる。追えない
 *
 * 4 の「銃声が届かない」は rules.soundMul で作る。
 * 音は敵にとっての情報そのものなので、これだけで戦い方が変わる。
 */

import type { LevelData } from '../schema';
import { CARDS } from '../../story/chapters';
import { continentalLobby } from './continental_lobby';
import { box, hWall, vWall } from './helpers';

const F = {
  entry: ['#5a1f2e', '#431622'] as const, // 入口の赤
  cloak: ['#2e2440', '#221a30'] as const, // クローク
  corridor: ['#3a2050', '#2c183c'] as const,
  tileRed: ['#8a2030', '#681824'] as const, // 浴場の赤タイル
  tileBlue: ['#1f5a6e', '#174655'] as const, // 浴場の青タイル
  pool: ['#2f7f96', '#236070'] as const, // 湯
  floor: ['#3450b8', '#28398c'] as const, // ダンスフロア
  vip: ['#7a1f6a', '#5c1750'] as const,
  bar: ['#2a7f8c', '#1f606b'] as const,
};

const a1 = continentalLobby({
  id: 'm3a1',
  name: 'コンチネンタル ロビー',
  card: CARDS.m3,
  introDialogue: 'winston',
  actors: [
    { x: 700, y: 470, angle: 180, who: 'winston', talk: true, tag: 'winston' },
    { x: 790, y: 470, angle: 180, who: 'charon', talk: true, tag: 'charon' },
  ],
});

// ---------------------------------------------------------------- 2 入口

const a2: LevelData = {
  id: 'm3a2',
  name: 'レッド・サークル 入口',
  theme: 'club',
  kind: 'combat',
  w: 1080,
  h: 700,
  start: { x: 90, y: 610, angle: -45 },
  startWeapon: 'pistol',
  playerState: { outfit: 'suit' },
  card: CARDS.m3_club,
  introDialogue: 'm3a2_intro',
  // 上の階の曲が壁越しに漏れている。ダンスフロアとは別の曲にする
  music: 'drive',
  rooms: [
    { r: [20, 20, 280, 660], style: 'stripesH', a: F.entry[0], b: F.entry[1] },
    { r: [340, 20, 300, 300], style: 'checker', a: F.cloak[0], b: F.cloak[1] },
    { r: [340, 360, 300, 320], style: 'stripesV', a: F.corridor[0], b: F.corridor[1] },
    { r: [680, 20, 380, 660], style: 'carpet', a: F.bar[0], b: F.bar[1] },
  ],
  walls: [
    ...box(1080, 700),
    ...vWall(300, 20, 680, [
      [140, 260],
      [460, 580],
    ]),
    ...vWall(640, 20, 680, [
      [140, 260],
      [420, 540],
    ]),
    ...hWall(320, 340, 640, [[440, 560]]),
  ],
  glass: [[640, 140, 20, 120]],
  furniture: [
    { r: [60, 90, 60, 140], kind: 'shelf' },
    { r: [200, 330, 70, 70], kind: 'plant' },
    { r: [370, 60, 230, 45], kind: 'counter' },
    { r: [370, 200, 100, 60], kind: 'crate' },
    { r: [380, 590, 120, 60], kind: 'sofa' },
    { r: [720, 60, 240, 45], kind: 'bar' },
    { r: [720, 260, 130, 60], kind: 'table' },
    { r: [900, 420, 120, 60], kind: 'table' },
  ],
  doors: [
    { x: 300, y: 140, dir: 'v', len: 120 },
    { x: 300, y: 460, dir: 'v', len: 120 },
    // 尋問しないと開かない扉。殺してしまうと詰むわけではなく、
    // クリアはできるが「静かに進む道」が閉じる
    { x: 640, y: 420, dir: 'v', len: 120, tag: 'inner', locked: true },
  ],
  enemies: [
    // 用心棒。尋問できる相手
    {
      x: 500,
      y: 470,
      type: 'melee',
      angle: 180,
      outfit: 'suit',
      weapon: 'bat',
      tag: 'bouncer',
      interrogate: 'redcircle_bouncer',
    },
    { x: 430, y: 150, type: 'pistol', angle: 90, outfit: 'suit', patrol: [[430, 150], [580, 150]] },
    { x: 200, y: 150, type: 'pistol', angle: 90, outfit: 'suit' },
    { x: 200, y: 500, type: 'smg', angle: 90, outfit: 'suit', patrol: [[200, 500], [200, 250]] },
    { x: 380, y: 520, type: 'melee', angle: 180, outfit: 'suit' },
    { x: 590, y: 380, type: 'pistol', angle: 180, outfit: 'suit' },
  ],
  pickups: [
    { x: 160, y: 420, weapon: 'knife' },
    { x: 560, y: 260, weapon: 'silenced' },
  ],
  // バーの客。撃ち合いが始まると悲鳴を上げて逃げ出す。
  // 敵と同じ黒スーツでは誤射するので、色で必ず分かるようにしてある
  actors: [
    { x: 760, y: 160, angle: 180, who: 'guest', talk: true, tag: 'm3a2_guest', civilian: true },
    { x: 860, y: 220, angle: 180, who: 'guest2', civilian: true },
    { x: 950, y: 500, angle: 180, who: 'guest3', civilian: true },
  ],
  coins: [
    { x: 250, y: 250, n: 2 },
    { x: 560, y: 640, n: 2 },
    { x: 1000, y: 120, n: 3 },
    { x: 1000, y: 300, n: 3 },
  ],
  lights: [
    { x: 160, y: 350, r: 300, color: '#ff1f4a', intensity: 0.85, flicker: 0.4 },
    { x: 490, y: 170, r: 300, color: '#9a4aff', intensity: 0.7 },
    { x: 490, y: 520, r: 300, color: '#ff1f4a', intensity: 0.65 },
    { x: 800, y: 180, r: 340, color: '#3ad0ff', intensity: 0.7 },
    { x: 880, y: 560, r: 320, color: '#9a4aff', intensity: 0.6 },
  ],
  exit: { x: 990, y: 630, r: 44 },
  script: {
    triggers: [
      {
        when: { at: 'interrogated', tag: 'bouncer' },
        then: [{ do: 'openDoor', tag: 'inner' }],
      },
      {
        // 尋問せずに全員倒した場合も進めるようにしておく。
        // 詰ませるための仕掛けではないので、道は必ず残す。
        // 扉の向こうに敵は置いていないので、この条件は必ず満たせる
        when: { at: 'enemiesBelow', n: 0 },
        then: [{ do: 'openDoor', tag: 'inner' }],
      },
    ],
  },
};

// ---------------------------------------------------------------- 3 浴場

const a3: LevelData = {
  id: 'm3a3',
  name: '浴場',
  theme: 'bathhouse',
  kind: 'combat',
  w: 1180,
  h: 780,
  start: { x: 150, y: 380, angle: 0 },
  startWeapon: 'pistol',
  playerState: { outfit: 'suit' },
  introDialogue: 'm3a3_intro',
  music: 'drive',
  rooms: [
    { r: [20, 20, 260, 740], style: 'tile', a: F.tileBlue[0], b: F.tileBlue[1] },
    { r: [300, 20, 440, 360], style: 'water', a: F.pool[0], b: F.pool[1] },
    { r: [300, 400, 440, 360], style: 'tile', a: F.tileRed[0], b: F.tileRed[1] },
    { r: [760, 20, 400, 740], style: 'checker', a: F.tileBlue[0], b: F.tileBlue[1] },
  ],
  walls: [
    ...box(1180, 780),
    ...vWall(280, 20, 760, [
      [140, 260],
      [520, 640],
    ]),
    ...vWall(740, 20, 760, [
      [120, 240],
      [560, 680],
    ]),
    ...hWall(380, 300, 740, [[480, 600]]),
  ],
  // 開口部の片方をガラスで塞ぐ。向こうが見えるので、
  // 割れていない間は「見えているのに行けない」状態になる
  glass: [
    [740, 120, 20, 120],
    [280, 140, 20, 120],
  ],
  furniture: [
    { r: [60, 100, 160, 60], kind: 'locker' },
    { r: [60, 560, 160, 60], kind: 'locker' },
    { r: [360, 70, 200, 120], kind: 'bath' },
    { r: [600, 240, 110, 110], kind: 'bath' },
    { r: [360, 480, 180, 110], kind: 'bath' },
    { r: [600, 640, 110, 80], kind: 'bath' },
    { r: [830, 90, 200, 55], kind: 'counter' },
    { r: [830, 400, 140, 130], kind: 'bath' },
    { r: [1040, 620, 90, 90], kind: 'crate' },
  ],
  doors: [
    { x: 280, y: 140, dir: 'v', len: 120 },
    { x: 740, y: 560, dir: 'v', len: 120 },
  ],
  enemies: [
    { x: 200, y: 340, type: 'melee', angle: 0, outfit: 'bare' },
    { x: 420, y: 300, type: 'pistol', angle: 180, outfit: 'bare' },
    { x: 660, y: 130, type: 'shotgun', angle: 180, outfit: 'bare' },
    { x: 420, y: 680, type: 'melee', angle: 0, outfit: 'bare' },
    { x: 660, y: 470, type: 'smg', angle: 180, outfit: 'bare', patrol: [[660, 470], [400, 630]] },
    { x: 900, y: 240, type: 'pistol', angle: 180, outfit: 'bare', patrol: [[900, 240], [1080, 240]] },
    { x: 1080, y: 480, type: 'pistol', angle: 180, outfit: 'bare' },
    { x: 880, y: 690, type: 'melee', angle: 180, outfit: 'bare' },
  ],
  pickups: [
    { x: 160, y: 340, weapon: 'knife' },
    { x: 560, y: 400, weapon: 'shotgun' },
    { x: 980, y: 200, weapon: 'smg' },
  ],
  coins: [
    { x: 200, y: 700, n: 2 },
    { x: 700, y: 430, n: 3 },
    { x: 1100, y: 120, n: 2 },
  ],
  lights: [
    { x: 150, y: 380, r: 300, color: '#3ad0ff', intensity: 0.7 },
    { x: 520, y: 180, r: 340, color: '#ff2a4a', intensity: 0.8 },
    { x: 520, y: 600, r: 320, color: '#3ad0ff', intensity: 0.7 },
    { x: 900, y: 200, r: 320, color: '#ff2a4a', intensity: 0.65, flicker: 0.5 },
    { x: 960, y: 620, r: 320, color: '#3ad0ff', intensity: 0.6 },
  ],
  exit: { x: 960, y: 700, r: 44 },
  script: {
    triggers: [
      // 湯船は空。ヨセフはもう下にいない
      { when: { at: 'enterRect', r: [340, 440, 220, 180] }, then: [{ do: 'dialogue', id: 'm3a3_empty' }] },
    ],
  },
};

// ---------------------------------------------------------------- 4 ダンスフロア

const a4: LevelData = {
  id: 'm3a4',
  name: 'ダンスフロア',
  theme: 'club',
  kind: 'combat',
  w: 1240,
  h: 800,
  start: { x: 90, y: 700, angle: -45 },
  startWeapon: 'smg',
  playerState: { outfit: 'suit' },
  introDialogue: 'm3a4_intro',
  // 音楽が大きすぎて銃声が届かない。ここだけ戦い方が変わる
  rules: { soundMul: 0.32 },
  // 四つ打ち。曲そのものが仕掛けなので、戦闘の強度に関係なく鳴らし続ける
  music: 'edm',
  rooms: [
    { r: [20, 20, 240, 760], style: 'stripesV', a: F.corridor[0], b: F.corridor[1] },
    { r: [280, 20, 620, 760], style: 'checker', a: F.floor[0], b: F.floor[1] },
    { r: [920, 20, 300, 380], style: 'carpet', a: F.bar[0], b: F.bar[1] },
    { r: [920, 420, 300, 360], style: 'stripesH', a: F.vip[0], b: F.vip[1] },
  ],
  walls: [
    ...box(1240, 800),
    ...vWall(260, 20, 780, [
      [180, 300],
      [520, 640],
    ]),
    ...vWall(900, 20, 780, [
      [120, 240],
      [540, 660],
    ]),
    ...hWall(400, 920, 1220, [[1060, 1180]]),
    // フロア中央の島。遮蔽と迂回路を作る
    ...hWall(360, 420, 760, [[520, 660]]),
  ],
  glass: [[900, 120, 20, 120]],
  furniture: [
    { r: [60, 120, 60, 150], kind: 'shelf' },
    { r: [70, 560, 130, 60], kind: 'sofa' },
    { r: [320, 80, 130, 60], kind: 'table' },
    { r: [700, 90, 130, 60], kind: 'table' },
    { r: [320, 640, 150, 60], kind: 'sofa' },
    { r: [660, 640, 150, 60], kind: 'sofa' },
    { r: [480, 500, 120, 60], kind: 'table' },
    { r: [970, 70, 220, 45], kind: 'bar' },
    { r: [970, 520, 200, 55], kind: 'sofa' },
  ],
  doors: [
    { x: 260, y: 180, dir: 'v', len: 120 },
    { x: 900, y: 540, dir: 'v', len: 120 },
    { x: 1060, y: 400, dir: 'h', len: 120 },
  ],
  enemies: [
    { x: 340, y: 250, type: 'pistol', angle: 0, outfit: 'suit', patrol: [[340, 250], [620, 250]] },
    { x: 800, y: 260, type: 'smg', angle: 180, outfit: 'suit' },
    { x: 480, y: 440, type: 'melee', angle: 0, outfit: 'suit' },
    { x: 720, y: 460, type: 'shotgun', angle: 180, outfit: 'suit' },
    { x: 380, y: 740, type: 'pistol', angle: 0, outfit: 'suit' },
    { x: 820, y: 740, type: 'melee', angle: 180, outfit: 'suit' },
    { x: 1040, y: 200, type: 'pistol', angle: 180, outfit: 'suit' },
    { x: 1140, y: 300, type: 'smg', angle: 180, outfit: 'suit' },
    { x: 1060, y: 700, type: 'heavy', angle: 180, outfit: 'suit' },
  ],
  pickups: [
    { x: 170, y: 400, weapon: 'silenced' },
    { x: 590, y: 300, weapon: 'shotgun' },
    { x: 620, y: 720, weapon: 'smg' },
  ],
  // 踊っている客。まだ何も気づいていない
  actors: [
    { x: 400, y: 180, angle: 90, who: 'guest', civilian: true },
    { x: 560, y: 220, angle: -90, who: 'guest3', civilian: true },
    { x: 680, y: 170, angle: 180, who: 'guest2', civilian: true },
    { x: 420, y: 560, angle: 0, who: 'guest3', civilian: true },
    { x: 620, y: 580, angle: 90, who: 'guest', civilian: true },
    { x: 760, y: 540, angle: 180, who: 'guest2', civilian: true },
    { x: 1000, y: 140, angle: 180, who: 'guest3', civilian: true },
  ],
  coins: [
    { x: 590, y: 120, n: 3 },
    { x: 180, y: 720, n: 2 },
    { x: 1180, y: 620, n: 4 },
  ],
  lights: [
    { x: 150, y: 400, r: 280, color: '#9a4aff', intensity: 0.7 },
    { x: 450, y: 180, r: 340, color: '#ff1f4a', intensity: 0.9, flicker: 1.2 },
    { x: 760, y: 200, r: 340, color: '#9a4aff', intensity: 0.85, flicker: 1.0 },
    { x: 450, y: 620, r: 340, color: '#3ad0ff', intensity: 0.75, flicker: 0.8 },
    { x: 780, y: 620, r: 340, color: '#ff1f4a', intensity: 0.8, flicker: 1.1 },
    { x: 1080, y: 180, r: 300, color: '#ffbe3a', intensity: 0.6 },
    { x: 1080, y: 620, r: 300, color: '#9a4aff', intensity: 0.6 },
  ],
  exit: { x: 1160, y: 720, r: 44 },
  script: {
    triggers: [
      // 撃った瞬間に客が走り出す。撃つ前は誰も気づいていない
      { when: { at: 'playerFired' }, then: [{ do: 'dialogue', id: 'm3a4_panic' }] },
    ],
  },
};

// ---------------------------------------------------------------- 5 VIP

const a5: LevelData = {
  id: 'm3a5',
  name: 'VIP ルーム',
  theme: 'club',
  kind: 'combat',
  w: 1080,
  h: 700,
  start: { x: 90, y: 350, angle: 0 },
  startWeapon: 'pistol',
  playerState: { outfit: 'suit' },
  introDialogue: 'm3a5_intro',
  outroDialogue: 'm3a5_iosef',
  music: 'edm',
  rooms: [
    { r: [20, 20, 260, 660], style: 'stripesV', a: F.corridor[0], b: F.corridor[1] },
    { r: [300, 20, 360, 300], style: 'stripesH', a: F.vip[0], b: F.vip[1] },
    { r: [300, 360, 360, 320], style: 'carpet', a: F.bar[0], b: F.bar[1] },
    { r: [680, 20, 380, 660], style: 'stripesH', a: F.vip[0], b: F.vip[1] },
  ],
  walls: [
    ...box(1080, 700),
    ...vWall(280, 20, 680, [
      [120, 240],
      [440, 560],
    ]),
    ...vWall(660, 20, 680, [
      [100, 220],
      [280, 400],
      [460, 600],
    ]),
    ...hWall(320, 300, 660, [[420, 540]]),
  ],
  glass: [
    [660, 100, 20, 120],
    [660, 460, 20, 140],
  ],
  furniture: [
    { r: [60, 100, 60, 130], kind: 'shelf' },
    { r: [70, 480, 140, 60], kind: 'sofa' },
    { r: [350, 70, 180, 55], kind: 'sofa' },
    { r: [560, 180, 80, 80], kind: 'table' },
    { r: [350, 420, 200, 45], kind: 'bar' },
    { r: [350, 590, 130, 60], kind: 'table' },
    { r: [740, 80, 200, 55], kind: 'sofa' },
    { r: [740, 540, 200, 55], kind: 'sofa' },
    { r: [960, 300, 70, 100], kind: 'shelf' },
  ],
  doors: [
    { x: 280, y: 120, dir: 'v', len: 120 },
    { x: 280, y: 440, dir: 'v', len: 120 },
    { x: 660, y: 280, dir: 'v', len: 120 },
  ],
  enemies: [
    { x: 200, y: 200, type: 'pistol', angle: 90, outfit: 'suit' },
    { x: 420, y: 220, type: 'smg', angle: 180, outfit: 'suit' },
    { x: 420, y: 520, type: 'melee', angle: 180, outfit: 'suit' },
    { x: 590, y: 620, type: 'shotgun', angle: 180, outfit: 'suit' },
    { x: 780, y: 240, type: 'pistol', angle: 180, outfit: 'suit', patrol: [[780, 240], [1000, 240]] },
    { x: 900, y: 420, type: 'heavy', angle: 180, outfit: 'suit' },
    { x: 1000, y: 640, type: 'rifle', angle: 180, outfit: 'suit' },
  ],
  pickups: [
    { x: 170, y: 300, weapon: 'shotgun' },
    { x: 600, y: 120, weapon: 'smg' },
    { x: 840, y: 340, weapon: 'pistol' },
  ],
  actors: [
    { x: 450, y: 250, angle: 90, who: 'guest', civilian: true },
    { x: 800, y: 620, angle: 180, who: 'guest2', civilian: true },
  ],
  coins: [
    { x: 250, y: 620, n: 3 },
    { x: 600, y: 60, n: 2 },
    { x: 1010, y: 180, n: 4 },
  ],
  lights: [
    { x: 150, y: 350, r: 280, color: '#9a4aff', intensity: 0.65 },
    { x: 480, y: 170, r: 320, color: '#ff1f4a', intensity: 0.8 },
    { x: 480, y: 520, r: 300, color: '#3ad0ff', intensity: 0.65 },
    { x: 880, y: 180, r: 340, color: '#ff1f4a', intensity: 0.85, flicker: 0.6 },
    { x: 880, y: 540, r: 340, color: '#9a4aff', intensity: 0.7 },
  ],
  exit: { x: 1000, y: 620, r: 44 },
};

export const REDCIRCLE: LevelData[] = [a1, a2, a3, a4, a5];
