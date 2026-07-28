/**
 * ミッション 3：美術館
 * 白と金、冷たい青の影。開けた展示室とガラスケース。
 *
 * 見通しが良く遮蔽が少ないため、ライフル敵と重装敵が最も効く構成にする。
 * ガラスケースは「見えるが弾は通る」ので、視界と安全が一致しない。
 */

import type { LevelData } from '../schema';

/**
 * 美術館。白い大理石を基調に、展示室ごとに色を変える。
 * 明るい床の上で、黒スーツの人物とガラスの青が最も映える構成。
 */
const F = {
  marble: ['#dfe1ea', '#c2c6d6'] as const, // 白い大理石
  hall: ['#cdd2e0', '#aeb4c8'] as const, // エントランス
  gold: ['#d4ab52', '#ae8a3c'] as const, // 金の展示室
  teal: ['#3f9aa8', '#307a86'] as const, // ガラス展示室
  crimson: ['#a02436', '#7c1a28'] as const, // 赤の間
  navy: ['#3a4a86', '#2c3a68'] as const, // 青の間
} as const;

const area1: LevelData = {
  id: 'm3a1',
  name: 'ENTRANCE HALL',
  theme: 'museum',
  w: 1360,
  h: 800,
  start: { x: 680, y: 740, angle: -90 },
  startWeapon: 'silenced',
  rooms: [
    { r: [20, 20, 1320, 760], style: 'marble', a: F.hall[0], b: F.hall[1] },
    { r: [260, 160, 180, 480], style: 'tile', a: F.crimson[0], b: F.crimson[1] },
    { r: [920, 160, 180, 480], style: 'tile', a: F.navy[0], b: F.navy[1] },
    { r: [580, 220, 200, 180], style: 'marble', a: F.gold[0], b: F.gold[1] },
  ],
  walls: [
    [0, 0, 1360, 20],
    [0, 780, 1360, 20],
    [0, 0, 20, 800],
    [1340, 0, 20, 800],
    // 中央階段の袖壁
    [560, 200, 20, 200],
    [780, 200, 20, 200],
    [560, 200, 240, 20],
    // 左右の展示室
    [240, 140, 20, 200],
    [240, 460, 20, 200],
    [240, 140, 200, 20],
    [240, 640, 200, 20],
    [1100, 140, 20, 200],
    [1100, 460, 20, 200],
    [920, 140, 200, 20],
    [920, 640, 200, 20],
  ],
  glass: [
    [240, 340, 20, 120],
    [1100, 340, 20, 120],
  ],
  furniture: [
    { r: [320, 260, 80, 80], kind: 'plant' },
    { r: [320, 460, 80, 80], kind: 'plant' },
    { r: [960, 260, 80, 80], kind: 'plant' },
    { r: [960, 460, 80, 80], kind: 'plant' },
    { r: [620, 480, 120, 60], kind: 'counter' },
  ],
  doors: [],
  enemies: [
    { x: 340, y: 200, type: 'pistol', angle: 90 },
    { x: 340, y: 580, type: 'melee', angle: 0 },
    { x: 1020, y: 200, type: 'pistol', angle: 90 },
    { x: 1020, y: 580, type: 'smg', angle: 180 },
    { x: 680, y: 300, type: 'rifle', angle: 90 },
    { x: 480, y: 400, type: 'pistol', angle: 0, patrol: [[480, 400], [880, 400]] },
  ],
  pickups: [
    { x: 620, y: 700, weapon: 'knife' },
    { x: 200, y: 720, weapon: 'pistol' },
    { x: 1160, y: 720, weapon: 'smg' },
  ],
  lights: [
    { x: 680, y: 700, r: 340, color: '#8ab4ff', intensity: 0.6 },
    { x: 680, y: 280, r: 400, color: '#ffd76a', intensity: 0.85 },
    { x: 340, y: 400, r: 380, color: '#ffd76a', intensity: 0.6 },
    { x: 1020, y: 400, r: 380, color: '#ffd76a', intensity: 0.6 },
    { x: 140, y: 400, r: 300, color: '#8ab4ff', intensity: 0.5 },
    { x: 1220, y: 400, r: 300, color: '#8ab4ff', intensity: 0.5 },
  ],
  exit: { x: 680, y: 100, r: 50 },
};

const area2: LevelData = {
  id: 'm3a2',
  name: 'CLASSICAL WING',
  theme: 'museum',
  w: 1440,
  h: 820,
  start: { x: 80, y: 410, angle: 0 },
  startWeapon: 'pistol',
  rooms: [
    { r: [20, 20, 260, 780], style: 'marble', a: F.marble[0], b: F.marble[1] },
    { r: [300, 200, 180, 420], style: 'tile', a: F.crimson[0], b: F.crimson[1] },
    { r: [480, 20, 160, 780], style: 'marble', a: F.hall[0], b: F.hall[1] },
    { r: [660, 20, 160, 780], style: 'marble', a: F.hall[0], b: F.hall[1] },
    { r: [840, 200, 240, 420], style: 'tile', a: F.gold[0], b: F.gold[1] },
    { r: [1100, 20, 300, 780], style: 'tile', a: F.navy[0], b: F.navy[1] },
  ],
  walls: [
    [0, 0, 1440, 20],
    [0, 800, 1440, 20],
    [0, 0, 20, 820],
    [1420, 0, 20, 820],
    // 展示室の島
    [280, 180, 200, 20],
    [280, 620, 200, 20],
    [280, 180, 20, 120],
    [280, 520, 20, 120],
    [640, 20, 20, 260],
    [640, 540, 20, 280],
    [820, 180, 20, 460],
    [820, 180, 260, 20],
    [820, 620, 260, 20],
    // 奥の回廊
    [1180, 180, 20, 200],
    [1180, 460, 20, 180],
  ],
  glass: [
    [300, 300, 20, 220],
    [1080, 180, 20, 200],
    [1080, 460, 20, 180],
  ],
  furniture: [
    { r: [360, 360, 60, 100], kind: 'plant' },
    { r: [520, 120, 100, 60], kind: 'counter' },
    { r: [520, 660, 100, 60], kind: 'counter' },
    { r: [900, 340, 140, 140], kind: 'crate' },
    { r: [1260, 340, 80, 140], kind: 'plant' },
  ],
  doors: [
    { x: 640, y: 280, dir: 'v', len: 120 },
    { x: 640, y: 420, dir: 'v', len: 120 },
  ],
  enemies: [
    { x: 200, y: 200, type: 'pistol', angle: 90, patrol: [[200, 200], [200, 620]] },
    { x: 440, y: 500, type: 'melee', angle: 180 },
    { x: 540, y: 250, type: 'smg', angle: 180 },
    { x: 540, y: 570, type: 'shotgun', angle: 180 },
    { x: 950, y: 250, type: 'heavy', angle: 180 },
    { x: 950, y: 570, type: 'pistol', angle: 180 },
    { x: 1300, y: 200, type: 'rifle', angle: 180 },
    { x: 1300, y: 620, type: 'rifle', angle: 180 },
  ],
  pickups: [
    { x: 160, y: 720, weapon: 'bat' },
    { x: 720, y: 120, weapon: 'shotgun' },
    { x: 720, y: 700, weapon: 'knife' },
    { x: 1140, y: 410, weapon: 'smg' },
  ],
  lights: [
    { x: 140, y: 410, r: 320, color: '#8ab4ff', intensity: 0.55 },
    { x: 400, y: 410, r: 380, color: '#ffd76a', intensity: 0.7 },
    { x: 740, y: 200, r: 340, color: '#ffd76a', intensity: 0.65 },
    { x: 740, y: 620, r: 340, color: '#ffd76a', intensity: 0.65 },
    { x: 950, y: 410, r: 400, color: '#8ab4ff', intensity: 0.6 },
    { x: 1300, y: 410, r: 380, color: '#ffd76a', intensity: 0.7 },
  ],
  exit: { x: 1350, y: 740, r: 46 },
};

const area3: LevelData = {
  id: 'm3a3',
  name: 'GLASS GALLERY',
  theme: 'museum',
  w: 1400,
  h: 860,
  start: { x: 80, y: 780, angle: -45 },
  startWeapon: 'shotgun',
  rooms: [
    { r: [20, 20, 200, 820], style: 'marble', a: F.marble[0], b: F.marble[1] },
    { r: [240, 20, 180, 820], style: 'tile', a: F.teal[0], b: F.teal[1] },
    { r: [440, 20, 180, 820], style: 'marble', a: F.hall[0], b: F.hall[1] },
    { r: [640, 20, 180, 820], style: 'tile', a: F.navy[0], b: F.navy[1] },
    { r: [840, 20, 180, 820], style: 'marble', a: F.hall[0], b: F.hall[1] },
    { r: [1040, 20, 160, 820], style: 'tile', a: F.crimson[0], b: F.crimson[1] },
    { r: [1220, 20, 160, 820], style: 'tile', a: F.gold[0], b: F.gold[1] },
  ],
  walls: [
    [0, 0, 1400, 20],
    [0, 840, 1400, 20],
    [0, 0, 20, 860],
    [1380, 0, 20, 860],
    // 縦の仕切り。すべて中央 y380-500 を開口にして、
    // どの展示室からも横へ抜けられるようにする
    [220, 240, 20, 140],
    [220, 500, 20, 140],
    [420, 20, 20, 160],
    [420, 700, 20, 160],
    [620, 240, 20, 140],
    [620, 500, 20, 140],
    [820, 20, 20, 160],
    [820, 700, 20, 160],
    [1020, 240, 20, 140],
    [1020, 500, 20, 140],
    [1200, 20, 20, 160],
    [1200, 700, 20, 160],
  ],
  // ガラスケースだらけ。見えるが弾は通るので視界＝安全ではない。
  // ケースは列の幅より短くして、必ず脇を回れるようにしてある
  glass: [
    [240, 240, 180, 20],
    [240, 620, 180, 20],
    [640, 240, 180, 20],
    [640, 620, 180, 20],
    [1040, 240, 160, 20],
    [1040, 620, 160, 20],
  ],
  furniture: [
    { r: [300, 400, 60, 60], kind: 'plant' },
    { r: [700, 400, 60, 60], kind: 'plant' },
    { r: [1100, 400, 60, 60], kind: 'plant' },
    { r: [500, 740, 140, 60], kind: 'counter' },
    { r: [900, 100, 140, 60], kind: 'counter' },
  ],
  doors: [],
  enemies: [
    { x: 320, y: 740, type: 'melee', angle: 0 },
    { x: 320, y: 140, type: 'pistol', angle: 90 },
    { x: 520, y: 440, type: 'smg', angle: 0, patrol: [[520, 440], [520, 140]] },
    { x: 720, y: 740, type: 'shotgun', angle: 180 },
    { x: 920, y: 300, type: 'heavy', angle: 180 },
    { x: 1120, y: 740, type: 'rifle', angle: 180 },
    { x: 1300, y: 140, type: 'rifle', angle: 180 },
    { x: 1300, y: 440, type: 'heavy', angle: 180 },
  ],
  pickups: [
    { x: 160, y: 440, weapon: 'knife' },
    { x: 520, y: 560, weapon: 'bat' },
    { x: 900, y: 780, weapon: 'smg' },
    { x: 1160, y: 140, weapon: 'rifle' },
  ],
  lights: [
    { x: 120, y: 440, r: 300, color: '#8ab4ff', intensity: 0.55 },
    { x: 420, y: 440, r: 380, color: '#ffd76a', intensity: 0.7 },
    { x: 820, y: 440, r: 380, color: '#8ab4ff', intensity: 0.65 },
    { x: 1200, y: 440, r: 380, color: '#ffd76a', intensity: 0.7 },
    { x: 700, y: 120, r: 340, color: '#ffd76a', intensity: 0.6 },
    { x: 700, y: 760, r: 340, color: '#8ab4ff', intensity: 0.6 },
  ],
  exit: { x: 1320, y: 780, r: 46 },
};

const area4: LevelData = {
  id: 'm3a4',
  name: 'THE ROTUNDA',
  theme: 'museum',
  w: 1400,
  h: 900,
  start: { x: 700, y: 840, angle: -90 },
  startWeapon: 'pistol',
  rooms: [
    { r: [20, 20, 1360, 860], style: 'marble', a: F.marble[0], b: F.marble[1] },
    // 円形広間の中心。ここだけ金にして視線を集める
    { r: [340, 180, 720, 540], style: 'tile', a: F.gold[0], b: F.gold[1] },
    { r: [20, 20, 200, 320], style: 'tile', a: F.crimson[0], b: F.crimson[1] },
    { r: [1180, 20, 200, 320], style: 'tile', a: F.navy[0], b: F.navy[1] },
    { r: [20, 560, 200, 320], style: 'tile', a: F.navy[0], b: F.navy[1] },
    { r: [1180, 560, 200, 320], style: 'tile', a: F.crimson[0], b: F.crimson[1] },
  ],
  walls: [
    [0, 0, 1400, 20],
    [0, 880, 1400, 20],
    [0, 0, 20, 900],
    [1380, 0, 20, 900],
    // 円形広間を囲む 8 本の柱
    [420, 240, 60, 60],
    [920, 240, 60, 60],
    [420, 600, 60, 60],
    [920, 600, 60, 60],
    [670, 180, 60, 60],
    [670, 660, 60, 60],
    [340, 420, 60, 60],
    [1000, 420, 60, 60],
    // 外周の回廊
    [220, 20, 20, 320],
    [220, 560, 20, 320],
    [1160, 20, 20, 320],
    [1160, 560, 20, 320],
  ],
  // 外周の回廊へ抜ける唯一の切れ目。
  // ガラスで全部塞ぐと回廊が孤立するので半分だけにする
  glass: [
    [220, 340, 20, 100],
    [1160, 340, 20, 100],
  ],
  furniture: [
    { r: [100, 400, 80, 100], kind: 'plant' },
    { r: [1220, 400, 80, 100], kind: 'plant' },
    { r: [640, 420, 120, 60], kind: 'counter' },
  ],
  doors: [],
  enemies: [
    { x: 560, y: 760, type: 'melee', angle: -90 },
    { x: 840, y: 760, type: 'melee', angle: -90 },
    { x: 380, y: 700, type: 'smg', angle: 0 },
    { x: 1020, y: 700, type: 'smg', angle: 180 },
    { x: 560, y: 300, type: 'shotgun', angle: 90 },
    { x: 840, y: 300, type: 'shotgun', angle: 90 },
    { x: 700, y: 120, type: 'heavy', angle: 90 },
    { x: 120, y: 160, type: 'rifle', angle: 45 },
    { x: 1280, y: 160, type: 'rifle', angle: 135 },
    { x: 120, y: 760, type: 'heavy', angle: 0 },
    { x: 1280, y: 760, type: 'pistol', angle: 180 },
  ],
  pickups: [
    { x: 620, y: 820, weapon: 'shotgun' },
    { x: 780, y: 820, weapon: 'knife' },
    { x: 300, y: 440, weapon: 'bat' },
    { x: 1100, y: 440, weapon: 'smg' },
    { x: 700, y: 560, weapon: 'pistol' },
  ],
  lights: [
    { x: 700, y: 450, r: 520, color: '#ffd76a', intensity: 0.95 },
    { x: 700, y: 820, r: 340, color: '#8ab4ff', intensity: 0.6 },
    { x: 160, y: 450, r: 360, color: '#8ab4ff', intensity: 0.55 },
    { x: 1240, y: 450, r: 360, color: '#8ab4ff', intensity: 0.55 },
    { x: 300, y: 140, r: 320, color: '#ffd76a', intensity: 0.6 },
    { x: 1100, y: 140, r: 320, color: '#ffd76a', intensity: 0.6 },
  ],
  exit: { x: 700, y: 80, r: 52 },
};

export const MUSEUM: LevelData[] = [area1, area2, area3, area4];
