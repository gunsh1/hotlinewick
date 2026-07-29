/**
 * ミッション 4「掟」
 *
 *   1 ロビー  … ここで撃てば失敗。掟を体で覚える
 *   2 客室    … パーキンスが掟を破る。ボス 1
 *   3 廊下    … 掟が破れた以上、館内すべてが敵になる
 *
 * 撃てない場所を先に通らせておくのが要点。
 * 2 で解禁された瞬間の「撃っていい」が、そこで初めて意味を持つ。
 */

import type { LevelData } from '../schema';
import { continentalLobby, HOUSE_RULE } from './continental_lobby';
import { box, hWall, vWall } from './helpers';

const F = {
  room: ['#6a2030', '#4f1824'] as const, // 客室
  bath: ['#5a5448', '#464137'] as const,
  hall: ['#7a1f2c', '#5c1521'] as const, // 廊下の絨毯
  stair: ['#3c2a18', '#2c1e11'] as const,
  suiteA: ['#4a2a5a', '#381f44'] as const,
  suiteB: ['#2c4a4a', '#213838'] as const,
};

const a1 = continentalLobby({
  id: 'm4a1',
  name: 'コンチネンタル ロビー',
  introDialogue: 'm4a1_intro',
  // マーカスがスコープ越しに覗いている、という筋はカードに書いていた。
  // 窓辺まで歩けば自分で気づくようにして、説明を場面へ移した
  script: {
    triggers: [
      { when: { at: 'enterRect', r: [620, 40, 300, 200] }, then: [{ do: 'dialogue', id: 'm4a1_window' }] },
    ],
  },
  actors: [
    { x: 700, y: 470, angle: 180, who: 'winston', talk: true, tag: 'winston_rules' },
    { x: 300, y: 380, angle: 90, who: 'charon', talk: true, tag: 'charon_again' },
    // パーキンス。掟があるので、ここでは何もできない。
    // 先に顔を合わせておくことで、次のエリアの裏切りが「誰か」で伝わる
    { x: 70, y: 300, angle: 0, who: 'perkins', talk: true, tag: 'm4a1_perkins_lobby' },
  ],
});

// ---------------------------------------------------------------- 2 客室

/**
 * パーキンス。銃では倒せない。
 * 部屋が狭いので、崩して近づくしかないという構造そのものが答えになる。
 *
 * 上の壁に窓（ガラス）を空けてある。マーカスの警告弾はここを割って入る。
 */
const a2: LevelData = {
  id: 'm4a2',
  name: '客室',
  theme: 'continental',
  kind: 'combat',
  w: 860,
  h: 620,
  start: { x: 120, y: 520, angle: -45 },
  startWeapon: 'pistol',
  playerState: { outfit: 'suit' },
  rules: { noKilling: true, noKillingText: HOUSE_RULE },
  // 掟が解ける瞬間まで、曲は張り詰めたまま動かない
  music: 'dread',
  rooms: [
    { r: [20, 20, 420, 580], style: 'rug', a: F.room[0], b: F.room[1] },
    { r: [460, 20, 380, 280], style: 'tile', a: F.bath[0], b: F.bath[1] },
    { r: [460, 320, 380, 280], style: 'wood', a: F.stair[0], b: F.stair[1] },
  ],
  walls: [
    // 上の壁だけ窓のぶんを空ける。マーカスの弾はここから入る
    ...hWall(0, 0, 860, [[300, 460]]),
    [0, 600, 860, 20],
    [0, 0, 20, 620],
    [840, 0, 20, 620],
    ...vWall(440, 20, 600, [
      [120, 240],
      [400, 520],
    ]),
    ...hWall(300, 460, 840, [[620, 740]]),
  ],
  glass: [[300, 0, 160, 20]],
  furniture: [
    { r: [60, 90, 140, 170], kind: 'bed' },
    { r: [260, 100, 90, 60], kind: 'desk' },
    { r: [60, 420, 170, 55], kind: 'sofa' },
    { r: [300, 460, 100, 60], kind: 'table' },
    { r: [520, 70, 130, 100], kind: 'bath' },
    { r: [740, 90, 70, 130], kind: 'shelf' },
    { r: [520, 420, 200, 45], kind: 'counter' },
  ],
  doors: [
    { x: 440, y: 120, dir: 'v', len: 120 },
    { x: 440, y: 400, dir: 'v', len: 120 },
    { x: 620, y: 300, dir: 'h', len: 120 },
  ],
  enemies: [
    { x: 300, y: 300, type: 'melee', angle: 180, outfit: 'suit', weapon: 'knife', boss: 'perkins', tag: 'perkins' },
    { x: 620, y: 200, type: 'pistol', angle: 180, outfit: 'suit' },
    { x: 200, y: 540, type: 'smg', angle: 0, outfit: 'suit' },
  ],
  pickups: [
    { x: 240, y: 250, weapon: 'knife' },
    { x: 660, y: 520, weapon: 'shotgun' },
  ],
  coins: [{ x: 380, y: 560, n: 3 }],
  lights: [
    { x: 220, y: 200, r: 320, color: '#ffbe3a', intensity: 0.75 },
    { x: 220, y: 480, r: 300, color: '#e0523a', intensity: 0.6 },
    { x: 660, y: 160, r: 300, color: '#ffd88a', intensity: 0.65 },
    { x: 660, y: 480, r: 280, color: '#ffa040', intensity: 0.6 },
  ],
  exit: { x: 780, y: 540, r: 44 },
  script: {
    triggers: [
      { when: { at: 'start' }, then: [{ do: 'dialogue', id: 'm4a2_perkins' }] },
      // 掟を破ったのは向こう。ここで初めて撃てるようになる
      { when: { at: 'time', t: 0.25 }, then: [{ do: 'unlockRule' }] },
      {
        // マーカスの警告弾。窓を割って飛び込んでくる
        when: { at: 'time', t: 9 },
        then: [
          { do: 'snipe', from: [380, -200], count: 2, delay: 0.5 },
          { do: 'shake', power: 5 },
          { do: 'dialogue', id: 'm4a2_marcus' },
        ],
      },
      // パーキンスを倒したあと。館内で人が死んだ以上、もう戻れない
      { when: { at: 'killed', tag: 'perkins' }, then: [{ do: 'dialogue', id: 'm4a2_after' }] },
    ],
  },
};

// ---------------------------------------------------------------- 3 廊下

const a3: LevelData = {
  id: 'm4a3',
  name: '廊下',
  theme: 'continental',
  kind: 'combat',
  w: 1240,
  h: 720,
  start: { x: 90, y: 360, angle: 0 },
  startWeapon: 'pistol',
  playerState: { outfit: 'suit' },
  introDialogue: 'm4a3_intro',
  outroDialogue: 'm4a3_outro',
  music: 'drive',
  rooms: [
    { r: [20, 300, 1200, 140], style: 'rug', a: F.hall[0], b: F.hall[1] },
    { r: [20, 20, 460, 260], style: 'carpet', a: F.suiteA[0], b: F.suiteA[1] },
    { r: [500, 20, 360, 260], style: 'carpet', a: F.suiteB[0], b: F.suiteB[1] },
    { r: [880, 20, 340, 260], style: 'wood', a: F.stair[0], b: F.stair[1] },
    { r: [20, 460, 460, 240], style: 'carpet', a: F.suiteB[0], b: F.suiteB[1] },
    { r: [500, 460, 360, 240], style: 'carpet', a: F.suiteA[0], b: F.suiteA[1] },
    { r: [880, 460, 340, 240], style: 'marble', a: F.bath[0], b: F.bath[1] },
  ],
  walls: [
    ...box(1240, 720),
    // 廊下の上下を仕切る。各部屋にひとつずつ入口を空ける
    ...hWall(280, 20, 1220, [
      [280, 380],
      [660, 760],
      [1040, 1140],
    ]),
    ...hWall(440, 20, 1220, [
      [280, 380],
      [660, 760],
      [1040, 1140],
    ]),
    ...vWall(480, 20, 280),
    ...vWall(860, 20, 280),
    ...vWall(480, 460, 700),
    ...vWall(860, 460, 700),
  ],
  glass: [],
  furniture: [
    { r: [220, 70, 140, 60], kind: 'bed' },
    { r: [600, 70, 140, 60], kind: 'bed' },
    { r: [980, 70, 190, 45], kind: 'counter' },
    { r: [220, 560, 150, 55], kind: 'sofa' },
    { r: [600, 560, 150, 55], kind: 'sofa' },
    { r: [980, 540, 120, 100], kind: 'bath' },
    { r: [520, 330, 70, 70], kind: 'plant' },
    { r: [900, 330, 70, 70], kind: 'plant' },
  ],
  doors: [
    { x: 280, y: 280, dir: 'h', len: 100 },
    { x: 660, y: 280, dir: 'h', len: 100 },
    { x: 1040, y: 280, dir: 'h', len: 100 },
    { x: 280, y: 440, dir: 'h', len: 100 },
    { x: 660, y: 440, dir: 'h', len: 100 },
    { x: 1040, y: 440, dir: 'h', len: 100 },
  ],
  enemies: [
    { x: 330, y: 180, type: 'pistol', angle: 90, outfit: 'suit' },
    { x: 700, y: 180, type: 'shotgun', angle: 90, outfit: 'suit' },
    { x: 1090, y: 170, type: 'smg', angle: 90, outfit: 'suit' },
    { x: 420, y: 640, type: 'melee', angle: -90, outfit: 'suit' },
    { x: 790, y: 640, type: 'pistol', angle: -90, outfit: 'suit' },
    { x: 930, y: 620, type: 'heavy', angle: -90, outfit: 'suit' },
    { x: 640, y: 370, type: 'pistol', angle: 180, outfit: 'suit', patrol: [[640, 370], [1120, 370]] },
  ],
  pickups: [
    { x: 200, y: 370, weapon: 'smg' },
    { x: 790, y: 370, weapon: 'shotgun' },
  ],
  coins: [
    { x: 430, y: 200, n: 2 },
    { x: 430, y: 620, n: 2 },
    { x: 1160, y: 370, n: 4 },
  ],
  lights: [
    { x: 200, y: 370, r: 300, color: '#ffbe3a', intensity: 0.7 },
    { x: 620, y: 370, r: 320, color: '#ffa040', intensity: 0.75 },
    { x: 1080, y: 370, r: 300, color: '#e0523a', intensity: 0.7 },
    { x: 330, y: 150, r: 260, color: '#ffd88a', intensity: 0.55 },
    { x: 700, y: 620, r: 260, color: '#ffd88a', intensity: 0.55 },
  ],
  exit: { x: 1160, y: 620, r: 44 },
};

export const HOUSERULES: LevelData[] = [a1, a2, a3];
