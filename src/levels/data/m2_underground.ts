/**
 * ミッション 2：地下施設
 * 緑と琥珀の工業照明、狭い通路と多数のドア。
 *
 * ナイトクラブが「広い部屋で見通しが利く」構成だったのに対し、
 * こちらは通路とドアで区切って音の伝播と突入の連鎖を主題にする。
 */

import type { LevelData } from '../schema';

/**
 * コンチネンタルの地下。バーガンディの絨毯と金、暗い木、
 * そして裏側のコンクリート。上層の華やかさと地下の無骨さを床で分ける。
 */
const F = {
  carpet: ['#a02436', '#7c1a28'] as const, // 名物の赤絨毯
  gold: ['#b08a30', '#8a6c24'] as const, // 金の間
  wood: ['#7d4e2c', '#5f3a20'] as const, // 木張りの廊下
  concrete: ['#4e535a', '#3e424a'] as const, // 搬入口・機械室
  tile: ['#3a6a6c', '#2c5254'] as const, // 洗い場のタイル
  vault: ['#6b5c40', '#544831'] as const, // 金庫室
} as const;

const area1: LevelData = {
  id: 'm2a1',
  name: 'LOADING BAY',
  theme: 'underground',
  w: 1300,
  h: 800,
  start: { x: 80, y: 400, angle: 0 },
  startWeapon: 'silenced',
  rooms: [
    { r: [20, 20, 600, 760], style: 'concrete', a: F.concrete[0], b: F.concrete[1] },
    { r: [640, 20, 640, 440], style: 'wood', a: F.wood[0], b: F.wood[1] },
    { r: [780, 20, 300, 240], style: 'carpet', a: F.carpet[0], b: F.carpet[1] },
    { r: [640, 480, 400, 300], style: 'tile', a: F.tile[0], b: F.tile[1] },
    { r: [1060, 480, 220, 300], style: 'concrete', a: F.concrete[0], b: F.concrete[1] },
  ],
  walls: [
    [0, 0, 1300, 20],
    [0, 780, 1300, 20],
    [0, 0, 20, 800],
    [1280, 0, 20, 800],
    // 中央のコンテナ列
    [300, 140, 20, 200],
    [300, 460, 20, 200],
    [300, 140, 240, 20],
    [300, 640, 240, 20],
    // 右側の事務所。x890-970 を出入口として空ける
    [760, 20, 20, 260],
    [780, 260, 110, 20],
    [970, 260, 110, 20],
    [1080, 20, 20, 260],
    // 下の通路。x810-890 を出入口として空ける
    [640, 480, 20, 300],
    [660, 480, 150, 20],
    [890, 480, 150, 20],
    [1040, 480, 20, 300],
  ],
  // ガラスも出入口の位置は空けておく
  glass: [
    [780, 240, 110, 20],
    [970, 240, 110, 20],
  ],
  furniture: [
    { r: [380, 260, 100, 100], kind: 'crate' },
    { r: [380, 440, 100, 100], kind: 'crate' },
    { r: [860, 100, 140, 60], kind: 'table' },
    { r: [740, 620, 120, 80], kind: 'crate' },
    { r: [1120, 600, 120, 80], kind: 'crate' },
  ],
  doors: [
    { x: 890, y: 260, dir: 'h', len: 80 },
    { x: 810, y: 480, dir: 'h', len: 80 },
  ],
  enemies: [
    { x: 220, y: 200, type: 'pistol', angle: 90, patrol: [[220, 200], [220, 620]] },
    { x: 480, y: 400, type: 'melee', angle: 180 },
    { x: 640, y: 160, type: 'smg', angle: 180 },
    { x: 820, y: 190, type: 'pistol', angle: 90 },
    { x: 1180, y: 200, type: 'shotgun', angle: 180 },
    { x: 920, y: 580, type: 'melee', angle: 0 },
    { x: 1160, y: 400, type: 'pistol', angle: 180, patrol: [[1160, 400], [1160, 700]] },
  ],
  pickups: [
    { x: 200, y: 700, weapon: 'knife' },
    { x: 560, y: 200, weapon: 'pistol' },
    { x: 980, y: 620, weapon: 'smg' },
  ],
  lights: [
    { x: 120, y: 400, r: 260, color: '#3dff9e', intensity: 0.55 },
    { x: 420, y: 400, r: 340, color: '#ffa62e', intensity: 0.7, flicker: 1.6 },
    { x: 900, y: 140, r: 340, color: '#3dff9e', intensity: 0.6 },
    { x: 860, y: 640, r: 320, color: '#ffa62e', intensity: 0.5 },
    { x: 1180, y: 300, r: 300, color: '#3dff9e', intensity: 0.5, flicker: 2.2 },
  ],
  exit: { x: 1200, y: 720, r: 44 },
};

const area2: LevelData = {
  id: 'm2a2',
  name: 'SERVICE CORRIDORS',
  theme: 'underground',
  w: 1400,
  h: 860,
  start: { x: 70, y: 780, angle: -90 },
  startWeapon: 'pistol',
  rooms: [
    { r: [20, 20, 140, 820], style: 'carpet', a: F.carpet[0], b: F.carpet[1] },
    { r: [180, 20, 400, 120], style: 'wood', a: F.wood[0], b: F.wood[1] },
    { r: [180, 160, 400, 380], style: 'tile', a: F.tile[0], b: F.tile[1] },
    { r: [600, 20, 260, 420], style: 'tile', a: F.gold[0], b: F.gold[1] },
    { r: [880, 180, 300, 260], style: 'carpet', a: F.carpet[0], b: F.carpet[1] },
    { r: [1200, 20, 180, 820], style: 'wood', a: F.wood[0], b: F.wood[1] },
    { r: [180, 560, 620, 280], style: 'concrete', a: F.concrete[0], b: F.concrete[1] },
    { r: [820, 460, 340, 380], style: 'tile', a: F.gold[0], b: F.gold[1] },
  ],
  walls: [
    [0, 0, 1400, 20],
    [0, 840, 1400, 20],
    [0, 0, 20, 860],
    [1380, 0, 20, 860],
    // 縦通路
    [160, 140, 20, 320],
    [160, 560, 20, 280],
    // 横通路
    [180, 140, 400, 20],
    [180, 560, 260, 20],
    // 部屋 A
    [580, 20, 20, 140],
    [580, 260, 20, 200],
    [600, 440, 260, 20],
    // 部屋 B
    [860, 160, 20, 300],
    [880, 160, 300, 20],
    [1180, 160, 20, 200],
    // 下段
    // 下段の小部屋。x590-670 を出入口として空ける
    [440, 660, 20, 200],
    [460, 660, 130, 20],
    [670, 660, 130, 20],
    [800, 660, 20, 200],
    // 右下の区画。y640-740 を出入口として空ける
    [980, 540, 20, 100],
    [980, 740, 20, 120],
    [1000, 540, 380, 20],
  ],
  glass: [
    [580, 160, 20, 100],
    [1180, 360, 20, 100],
  ],
  furniture: [
    { r: [260, 260, 100, 60], kind: 'crate' },
    { r: [680, 200, 120, 60], kind: 'table' },
    { r: [980, 260, 140, 60], kind: 'table' },
    { r: [560, 740, 160, 60], kind: 'crate' },
    { r: [1120, 700, 140, 60], kind: 'crate' },
  ],
  doors: [
    { x: 160, y: 460, dir: 'v', len: 100 },
    { x: 860, y: 460, dir: 'h', len: 120 },
    { x: 980, y: 640, dir: 'v', len: 100 },
    { x: 590, y: 660, dir: 'h', len: 80 },
  ],
  enemies: [
    { x: 90, y: 400, type: 'pistol', angle: -90, patrol: [[90, 400], [90, 100]] },
    { x: 340, y: 400, type: 'melee', angle: 180 },
    { x: 380, y: 80, type: 'smg', angle: 90 },
    { x: 720, y: 300, type: 'shotgun', angle: 180 },
    { x: 1020, y: 380, type: 'smg', angle: 180, patrol: [[1020, 380], [1120, 380]] },
    { x: 1280, y: 120, type: 'pistol', angle: 180 },
    { x: 620, y: 700, type: 'melee', angle: 0 },
    { x: 900, y: 760, type: 'heavy', angle: 180 },
    { x: 1260, y: 400, type: 'pistol', angle: 180 },
  ],
  pickups: [
    { x: 260, y: 180, weapon: 'bat' },
    { x: 780, y: 380, weapon: 'shotgun' },
    { x: 1300, y: 300, weapon: 'smg' },
    { x: 520, y: 800, weapon: 'knife' },
  ],
  lights: [
    { x: 90, y: 500, r: 280, color: '#3dff9e', intensity: 0.5 },
    { x: 340, y: 320, r: 320, color: '#ffa62e', intensity: 0.6, flicker: 1.9 },
    { x: 720, y: 240, r: 320, color: '#3dff9e', intensity: 0.55 },
    { x: 1040, y: 260, r: 340, color: '#ffa62e', intensity: 0.6 },
    { x: 640, y: 760, r: 320, color: '#3dff9e', intensity: 0.5 },
    { x: 1120, y: 700, r: 320, color: '#ffa62e', intensity: 0.55, flicker: 1.2 },
  ],
  exit: { x: 1300, y: 780, r: 44 },
};

const area3: LevelData = {
  id: 'm2a3',
  name: 'BOILER ROOM',
  theme: 'underground',
  w: 1320,
  h: 880,
  start: { x: 80, y: 440, angle: 0 },
  startWeapon: 'smg',
  rooms: [
    { r: [20, 20, 1280, 200], style: 'wood', a: F.wood[0], b: F.wood[1] },
    { r: [20, 240, 1280, 380], style: 'concrete', a: F.concrete[0], b: F.concrete[1] },
    { r: [20, 640, 1280, 200], style: 'tile', a: F.tile[0], b: F.tile[1] },
    { r: [400, 280, 240, 280], style: 'tile', a: F.gold[0], b: F.gold[1] },
    { r: [740, 280, 260, 280], style: 'tile', a: F.gold[0], b: F.gold[1] },
  ],
  walls: [
    [0, 0, 1320, 20],
    [0, 860, 1320, 20],
    [0, 0, 20, 880],
    [1300, 0, 20, 880],
    // 中央の大型機械
    [420, 300, 220, 260],
    [760, 300, 220, 260],
    // 上部の通路。中央 x600-700 を出入口として空ける
    [220, 20, 20, 220],
    [220, 220, 380, 20],
    [700, 220, 400, 20],
    [1100, 20, 20, 220],
    // 下部。同じく中央を空ける
    [220, 640, 20, 240],
    [220, 640, 380, 20],
    [700, 640, 400, 20],
    [1100, 640, 20, 240],
  ],
  glass: [
    [420, 240, 220, 20],
    [760, 600, 220, 20],
  ],
  furniture: [
    { r: [280, 340, 80, 180], kind: 'crate' },
    { r: [1060, 340, 80, 180], kind: 'crate' },
    { r: [500, 100, 140, 60], kind: 'table' },
    { r: [700, 740, 160, 60], kind: 'crate' },
  ],
  doors: [],
  enemies: [
    { x: 180, y: 440, type: 'melee', angle: 0 },
    { x: 700, y: 160, type: 'smg', angle: 180, patrol: [[700, 160], [1000, 160]] },
    { x: 400, y: 120, type: 'pistol', angle: 0 },
    { x: 620, y: 700, type: 'shotgun', angle: 180 },
    { x: 1000, y: 440, type: 'heavy', angle: 180 },
    { x: 1180, y: 140, type: 'rifle', angle: 180 },
    { x: 1180, y: 760, type: 'pistol', angle: 180 },
    { x: 680, y: 440, type: 'melee', angle: 180 },
  ],
  pickups: [
    { x: 200, y: 800, weapon: 'bat' },
    { x: 700, y: 100, weapon: 'shotgun' },
    { x: 1240, y: 440, weapon: 'rifle' },
  ],
  lights: [
    { x: 140, y: 440, r: 300, color: '#3dff9e', intensity: 0.5 },
    { x: 700, y: 130, r: 420, color: '#ffa62e', intensity: 0.7, flicker: 2.4 },
    { x: 700, y: 750, r: 420, color: '#3dff9e', intensity: 0.6 },
    { x: 700, y: 430, r: 300, color: '#ff4a2e', intensity: 0.55, flicker: 3.2 },
    { x: 1200, y: 440, r: 380, color: '#ffa62e', intensity: 0.6 },
  ],
  exit: { x: 1230, y: 800, r: 46 },
};

const area4: LevelData = {
  id: 'm2a4',
  name: 'THE VAULT',
  theme: 'underground',
  w: 1400,
  h: 820,
  start: { x: 80, y: 700, angle: -45 },
  startWeapon: 'pistol',
  rooms: [
    { r: [20, 20, 280, 780], style: 'carpet', a: F.carpet[0], b: F.carpet[1] },
    { r: [320, 20, 300, 780], style: 'wood', a: F.wood[0], b: F.wood[1] },
    { r: [660, 160, 500, 520], style: 'tile', a: F.vault[0], b: F.vault[1] },
    { r: [660, 20, 500, 120], style: 'concrete', a: F.concrete[0], b: F.concrete[1] },
    { r: [660, 700, 500, 100], style: 'concrete', a: F.concrete[0], b: F.concrete[1] },
    { r: [1180, 20, 200, 780], style: 'tile', a: F.gold[0], b: F.gold[1] },
  ],
  walls: [
    [0, 0, 1400, 20],
    [0, 800, 1400, 20],
    [0, 0, 20, 820],
    [1380, 0, 20, 820],
    // 前室
    [300, 20, 20, 240],
    [300, 380, 20, 440],
    // 金庫室の外壁
    [640, 140, 20, 240],
    [640, 480, 20, 200],
    [640, 140, 520, 20],
    [640, 660, 520, 20],
    [1160, 140, 20, 240],
    [1160, 480, 20, 200],
    // 内部の仕切り
    [860, 260, 20, 120],
    [860, 480, 20, 120],
  ],
  // 前室への唯一の切れ目。ガラスは半分だけにして残りを通路にする
  glass: [[300, 260, 20, 60]],
  furniture: [
    { r: [140, 300, 100, 100], kind: 'crate' },
    { r: [420, 200, 120, 60], kind: 'table' },
    { r: [420, 560, 120, 60], kind: 'crate' },
    { r: [960, 340, 120, 140], kind: 'crate' },
    { r: [700, 340, 100, 140], kind: 'crate' },
  ],
  doors: [
    { x: 300, y: 320, dir: 'v', len: 60 },
    { x: 640, y: 380, dir: 'v', len: 100 },
    { x: 1160, y: 380, dir: 'v', len: 100 },
  ],
  enemies: [
    { x: 200, y: 200, type: 'pistol', angle: 90 },
    { x: 200, y: 620, type: 'melee', angle: 0 },
    { x: 480, y: 400, type: 'smg', angle: 0, patrol: [[480, 400], [480, 120], [480, 700]] },
    { x: 760, y: 220, type: 'shotgun', angle: 90 },
    { x: 760, y: 600, type: 'heavy', angle: 90 },
    { x: 1080, y: 220, type: 'smg', angle: 180 },
    { x: 1080, y: 600, type: 'heavy', angle: 180 },
    { x: 940, y: 410, type: 'melee', angle: 180 },
    { x: 1280, y: 400, type: 'rifle', angle: 180 },
  ],
  pickups: [
    { x: 160, y: 760, weapon: 'bat' },
    { x: 500, y: 300, weapon: 'shotgun' },
    { x: 900, y: 700, weapon: 'knife' },
    { x: 1240, y: 120, weapon: 'smg' },
  ],
  lights: [
    { x: 160, y: 400, r: 300, color: '#3dff9e', intensity: 0.5 },
    { x: 480, y: 400, r: 340, color: '#ffa62e', intensity: 0.6 },
    { x: 900, y: 220, r: 380, color: '#3dff9e', intensity: 0.65 },
    { x: 900, y: 600, r: 380, color: '#ffa62e', intensity: 0.6, flicker: 1.5 },
    { x: 1290, y: 400, r: 320, color: '#ff4a2e', intensity: 0.6, flicker: 2.8 },
  ],
  exit: { x: 1320, y: 740, r: 46 },
};

export const UNDERGROUND: LevelData[] = [area1, area2, area3, area4];
