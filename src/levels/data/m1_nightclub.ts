/**
 * 部屋ごとの床色。場所の違いは照明ではなく床の色で伝える。
 * Red Circle は青と紫のクラブ照明、黒い搬入口、赤いラウンジ。
 */
const F = {
  service: ['#4e5361', '#3d414c'] as const, // 搬入口のコンクリート
  hallway: ['#2f6ab0', '#24528a'] as const, // 青い絨毯の通路
  lounge: ['#ac2333', '#851a27'] as const, // 赤いラウンジ
  dress: ['#8f3fa8', '#6e3082'] as const, // 楽屋の紫
  bar: ['#2a7f8c', '#1f606b'] as const, // バーのティール
  dance: ['#3450b8', '#28398c'] as const, // ダンスフロア
  vip: ['#96401f', '#733018'] as const, // VIP
  roof: ['#414859', '#333846'] as const, // 屋上
  office: ['#77673d', '#5b4e2e'] as const, // 事務室
} as const;

/**
 * ミッション 1：ナイトクラブ
 * マゼンタとシアンのネオン、大部屋中心。
 *
 * 企画書 17 章の「侵入 → 小規模 → 中規模 → クライマックス → 脱出」を
 * 5 エリアで一通り作る。教える順序も兼ねている：
 *   1 侵入      … 移動・射撃・拾得
 *   2 楽屋      … ドアキックと音の伝播
 *   3 バー      … ガラスとショットガン、スーツの必要性
 *   4 フロア    … 重装敵＝接近を強制される
 *   5 屋上通路  … ライフル敵＝遮蔽と即断
 */

import type { LevelData } from '../schema';

const area1: LevelData = {
  id: 'm1a1',
  name: 'SERVICE ENTRANCE',
  theme: 'nightclub',
  w: 1200,
  h: 760,
  start: { x: 80, y: 640, angle: -45 },
  startWeapon: 'pistol',
  rooms: [
    { r: [20, 20, 160, 720], style: 'concrete', a: F.service[0], b: F.service[1] },
    { r: [180, 20, 260, 720], style: 'stripesH', a: F.hallway[0], b: F.hallway[1] },
    { r: [440, 160, 300, 580], style: 'checker', a: F.lounge[0], b: F.lounge[1] },
    { r: [440, 20, 300, 140], style: 'wood', a: F.office[0], b: F.office[1] },
    { r: [740, 20, 440, 440], style: 'stripesV', a: F.bar[0], b: F.bar[1] },
    { r: [740, 480, 440, 260], style: 'carpet', a: F.vip[0], b: F.vip[1] },
  ],
  walls: [
    [0, 0, 1200, 20],
    [0, 740, 1200, 20],
    [0, 0, 20, 760],
    [1180, 0, 20, 760],
    // 搬入口の通路
    [160, 20, 20, 300],
    [160, 420, 20, 340],
    // 中央の仕切り
    [420, 140, 20, 300],
    [420, 540, 20, 220],
    [420, 140, 300, 20],
    // 右の小部屋
    [720, 140, 20, 240],
    // VIP へのドア用に y560-660 を空ける
    [720, 480, 20, 80],
    [720, 660, 20, 100],
    [740, 460, 440, 20],
  ],
  glass: [],
  furniture: [
    { r: [220, 80, 120, 50], kind: 'crate' },
    { r: [240, 560, 90, 90], kind: 'crate' },
    { r: [500, 620, 160, 40], kind: 'counter' },
    { r: [860, 560, 120, 60], kind: 'crate' },
  ],
  doors: [
    { x: 160, y: 320, dir: 'v', len: 100 },
    { x: 720, y: 560, dir: 'v', len: 100 },
  ],
  enemies: [
    { x: 300, y: 200, type: 'pistol', angle: 90, patrol: [[300, 200], [300, 620]] },
    // この 2 体は壁 1 枚を挟んで銃声が届く距離に置いてある。
    // 最初のエリアでも「一発で複数が動く」を体験させるため
    { x: 620, y: 250, type: 'melee', angle: 180 },
    { x: 820, y: 220, type: 'pistol', angle: 180, patrol: [[820, 220], [1080, 220], [1080, 120]] },
    { x: 880, y: 640, type: 'melee', angle: 90 },
  ],
  pickups: [
    { x: 200, y: 690, weapon: 'bat' },
    { x: 560, y: 200, weapon: 'pistol' },
  ],
  lights: [
    { x: 90, y: 640, r: 220, color: '#1fa8ff', intensity: 0.7 },
    { x: 300, y: 380, r: 340, color: '#ff1f4a', intensity: 0.85 },
    { x: 580, y: 380, r: 300, color: '#8a2aff', intensity: 0.7 },
    { x: 950, y: 250, r: 340, color: '#ff1f4a', intensity: 0.6, flicker: 0.7 },
    { x: 950, y: 620, r: 300, color: '#1fa8ff', intensity: 0.6 },
  ],
  exit: { x: 1110, y: 690, r: 44 },
};

const area2: LevelData = {
  id: 'm1a2',
  name: 'DRESSING ROOMS',
  theme: 'nightclub',
  w: 1240,
  h: 820,
  start: { x: 70, y: 740, angle: -90 },
  startWeapon: 'pistol',
  rooms: [
    { r: [20, 20, 120, 780], style: 'stripesV', a: F.hallway[0], b: F.hallway[1] },
    { r: [160, 20, 300, 220], style: 'checker', a: F.dress[0], b: F.dress[1] },
    { r: [160, 260, 300, 220], style: 'checker', a: F.lounge[0], b: F.lounge[1] },
    { r: [160, 500, 300, 300], style: 'carpet', a: F.vip[0], b: F.vip[1] },
    { r: [480, 20, 700, 540], style: 'stripesH', a: F.bar[0], b: F.bar[1] },
    { r: [480, 580, 700, 220], style: 'wood', a: F.office[0], b: F.office[1] },
  ],
  walls: [
    [0, 0, 1240, 20],
    [0, 800, 1240, 20],
    [0, 0, 20, 820],
    [1220, 0, 20, 820],
    // 縦の廊下。上の楽屋へ入る開口を y120-180 に空ける
    [140, 20, 20, 100],
    [140, 180, 20, 80],
    [140, 360, 20, 460],
    // 楽屋 3 室
    [160, 240, 300, 20],
    [300, 20, 20, 100],
    [300, 220, 20, 40],
    // 下の楽屋への開口を x300-360 に空ける
    [160, 480, 140, 20],
    [360, 480, 100, 20],
    [300, 260, 20, 100],
    [460, 20, 20, 220],
    [460, 340, 20, 460],
    // 奥の廊下と大部屋
    [480, 560, 440, 20],
    // ガラスを挟むので上下 2 本に分ける
    [920, 180, 20, 200],
    [920, 500, 20, 80],
    [640, 180, 300, 20],
    [640, 180, 20, 120],
  ],
  // ドアのある開口にガラスを置くと通れなくなるので、
  // 見せるためのガラスは通路ではない壁の一部に入れる
  glass: [[920, 380, 20, 120]],
  furniture: [
    { r: [200, 60, 70, 40], kind: 'table' },
    { r: [200, 300, 70, 40], kind: 'table' },
    { r: [200, 540, 70, 40], kind: 'sofa' },
    { r: [700, 300, 140, 50], kind: 'sofa' },
    { r: [1020, 300, 60, 160], kind: 'counter' },
    { r: [560, 660, 200, 50], kind: 'crate' },
  ],
  doors: [
    { x: 140, y: 260, dir: 'v', len: 100 },
    { x: 460, y: 240, dir: 'v', len: 100 },
    { x: 660, y: 180, dir: 'h', len: 100 },
  ],
  enemies: [
    { x: 240, y: 130, type: 'pistol', angle: 90 },
    { x: 240, y: 390, type: 'smg', angle: 0 },
    { x: 240, y: 660, type: 'melee', angle: -90 },
    { x: 560, y: 420, type: 'pistol', angle: 0, patrol: [[560, 420], [560, 120], [880, 120]] },
    { x: 800, y: 420, type: 'melee', angle: 180 },
    { x: 1080, y: 200, type: 'pistol', angle: 135 },
    { x: 820, y: 740, type: 'smg', angle: 180, patrol: [[820, 740], [1120, 740]] },
  ],
  pickups: [
    { x: 220, y: 420, weapon: 'knife' },
    { x: 860, y: 250, weapon: 'smg' },
  ],
  lights: [
    { x: 80, y: 420, r: 300, color: '#1fa8ff', intensity: 0.6 },
    { x: 240, y: 130, r: 260, color: '#ff1f4a', intensity: 0.8, flicker: 1.4 },
    { x: 240, y: 390, r: 260, color: '#ff1f4a', intensity: 0.8 },
    { x: 240, y: 660, r: 260, color: '#ff7a2a', intensity: 0.7 },
    { x: 560, y: 400, r: 340, color: '#8a2aff', intensity: 0.75 },
    { x: 800, y: 350, r: 400, color: '#1fa8ff', intensity: 0.8 },
    { x: 1080, y: 620, r: 340, color: '#ff1f4a', intensity: 0.7 },
  ],
  exit: { x: 1140, y: 740, r: 46 },
};

const area3: LevelData = {
  id: 'm1a3',
  name: 'THE BAR',
  theme: 'nightclub',
  w: 1360,
  h: 840,
  start: { x: 80, y: 420, angle: 0 },
  startWeapon: 'pistol',
  rooms: [
    { r: [20, 20, 200, 800], style: 'stripesH', a: F.hallway[0], b: F.hallway[1] },
    { r: [240, 20, 320, 800], style: 'checker', a: F.lounge[0], b: F.lounge[1] },
    { r: [560, 140, 380, 220], style: 'wood', a: F.bar[0], b: F.bar[1] },
    { r: [560, 380, 460, 440], style: 'stripesV', a: F.dance[0], b: F.dance[1] },
    { r: [940, 20, 400, 360], style: 'carpet', a: F.dress[0], b: F.dress[1] },
    { r: [1040, 400, 300, 420], style: 'carpet', a: F.vip[0], b: F.vip[1] },
  ],
  walls: [
    [0, 0, 1360, 20],
    [0, 820, 1360, 20],
    [0, 0, 20, 840],
    [1340, 0, 20, 840],
    [220, 20, 20, 300],
    [220, 420, 20, 420],
    // バーカウンターの奥
    [560, 140, 380, 20],
    [560, 140, 20, 200],
    [920, 140, 20, 200],
    // VIP ルーム
    [1040, 380, 300, 20],
    [1040, 380, 20, 200],
    [1040, 660, 20, 180],
    // 下の仕切り
    [560, 620, 20, 220],
  ],
  glass: [
    // バーの前面。向こうの敵が見えるが弾は通る。
    // 中央 x700-800 は開口にしてカウンターの通り抜けにする
    [580, 340, 120, 20],
    [800, 340, 120, 20],
    [240, 620, 200, 20],
  ],
  furniture: [
    { r: [620, 200, 240, 60], kind: 'counter' },
    { r: [300, 620, 180, 60], kind: 'sofa' },
    { r: [660, 640, 180, 60], kind: 'sofa' },
    { r: [1100, 520, 160, 60], kind: 'sofa' },
    { r: [1140, 120, 100, 100], kind: 'plant' },
    { r: [340, 120, 100, 60], kind: 'table' },
  ],
  doors: [
    { x: 220, y: 320, dir: 'v', len: 100 },
    { x: 1040, y: 580, dir: 'v', len: 80 },
  ],
  enemies: [
    { x: 380, y: 240, type: 'pistol', angle: 180 },
    { x: 400, y: 700, type: 'melee', angle: 0 },
    { x: 740, y: 300, type: 'shotgun', angle: 90 },
    { x: 700, y: 480, type: 'smg', angle: 180, patrol: [[700, 480], [980, 480], [980, 720]] },
    { x: 1180, y: 260, type: 'pistol', angle: 180 },
    { x: 1200, y: 620, type: 'shotgun', angle: 180 },
    { x: 300, y: 420, type: 'pistol', angle: 0, patrol: [[300, 420], [300, 120]] },
  ],
  pickups: [
    { x: 140, y: 700, weapon: 'bat' },
    { x: 900, y: 760, weapon: 'shotgun' },
    { x: 1240, y: 760, weapon: 'pistol' },
  ],
  lights: [
    { x: 120, y: 420, r: 300, color: '#1fa8ff', intensity: 0.6 },
    { x: 400, y: 300, r: 380, color: '#ff1f4a', intensity: 0.8 },
    { x: 740, y: 240, r: 380, color: '#ff7a2a', intensity: 0.85, flicker: 0.9 },
    { x: 740, y: 620, r: 420, color: '#8a2aff', intensity: 0.8 },
    { x: 1180, y: 240, r: 360, color: '#1fa8ff', intensity: 0.7 },
    { x: 1180, y: 640, r: 380, color: '#ff1f4a', intensity: 0.75, flicker: 1.8 },
  ],
  exit: { x: 1260, y: 760, r: 46 },
};

const area4: LevelData = {
  id: 'm1a4',
  name: 'MAIN FLOOR',
  theme: 'nightclub',
  w: 1440,
  h: 900,
  start: { x: 90, y: 800, angle: -60 },
  startWeapon: 'smg',
  rooms: [
    // ダンスフロア本体。市松のフロアが場所の主役になる
    { r: [20, 20, 1100, 860], style: 'checker', a: F.dance[0], b: F.dance[1] },
    { r: [600, 20, 240, 160], style: 'stripesV', a: F.lounge[0], b: F.lounge[1] },
    { r: [200, 240, 240, 280], style: 'wood', a: F.bar[0], b: F.bar[1] },
    { r: [1140, 20, 280, 280], style: 'carpet', a: F.vip[0], b: F.vip[1] },
    { r: [1140, 320, 280, 340], style: 'concrete', a: F.service[0], b: F.service[1] },
    { r: [1140, 680, 280, 200], style: 'carpet', a: F.dress[0], b: F.dress[1] },
  ],
  walls: [
    [0, 0, 1440, 20],
    [0, 880, 1440, 20],
    [0, 0, 20, 900],
    [1420, 0, 20, 900],
    // DJ ブース
    [600, 20, 240, 20],
    [600, 20, 20, 140],
    [820, 20, 20, 140],
    // 左のバー
    [200, 240, 20, 260],
    [200, 240, 220, 20],
    // 右の階段室
    [1120, 300, 20, 120],
    [1120, 500, 20, 180],
    [1140, 300, 300, 20],
    [1140, 660, 300, 20],
    // 中央の柱
    [640, 400, 60, 60],
    [820, 560, 60, 60],
  ],
  glass: [
    [220, 500, 200, 20],
    [1120, 200, 20, 100],
  ],
  furniture: [
    { r: [260, 300, 120, 50], kind: 'counter' },
    { r: [980, 120, 140, 60], kind: 'sofa' },
    { r: [300, 700, 160, 60], kind: 'sofa' },
    { r: [1000, 760, 160, 60], kind: 'sofa' },
    { r: [660, 200, 120, 50], kind: 'counter' },
  ],
  doors: [{ x: 1120, y: 420, dir: 'v', len: 80 }],
  enemies: [
    { x: 300, y: 780, type: 'melee', angle: 0 },
    { x: 480, y: 620, type: 'smg', angle: 0, patrol: [[480, 620], [900, 620]] },
    { x: 720, y: 120, type: 'pistol', angle: 90 },
    { x: 560, y: 320, type: 'shotgun', angle: 90 },
    { x: 900, y: 300, type: 'heavy', angle: 180 },
    { x: 1060, y: 560, type: 'smg', angle: 180 },
    { x: 1280, y: 480, type: 'heavy', angle: 180 },
    { x: 340, y: 400, type: 'pistol', angle: 0 },
    { x: 1200, y: 140, type: 'melee', angle: 180 },
  ],
  pickups: [
    { x: 160, y: 820, weapon: 'knife' },
    { x: 700, y: 700, weapon: 'shotgun' },
    { x: 1180, y: 820, weapon: 'bat' },
    { x: 460, y: 140, weapon: 'pistol' },
  ],
  lights: [
    { x: 720, y: 120, r: 460, color: '#ff1f4a', intensity: 1.0, flicker: 2.6 },
    { x: 300, y: 380, r: 380, color: '#1fa8ff', intensity: 0.75 },
    { x: 300, y: 780, r: 340, color: '#8a2aff', intensity: 0.7 },
    { x: 760, y: 560, r: 480, color: '#ff1f4a', intensity: 0.8, flicker: 1.2 },
    { x: 1100, y: 200, r: 380, color: '#1fa8ff', intensity: 0.8 },
    { x: 1280, y: 500, r: 400, color: '#ff7a2a', intensity: 0.7 },
    { x: 1100, y: 800, r: 360, color: '#8a2aff', intensity: 0.7 },
  ],
  exit: { x: 1350, y: 820, r: 48 },
};

const area5: LevelData = {
  id: 'm1a5',
  name: 'ROOFTOP WALKWAY',
  theme: 'nightclub',
  w: 1500,
  h: 700,
  start: { x: 80, y: 350, angle: 0 },
  startWeapon: 'pistol',
  rooms: [
    { r: [20, 20, 240, 660], style: 'concrete', a: F.roof[0], b: F.roof[1] },
    { r: [280, 20, 240, 660], style: 'concrete', a: F.service[0], b: F.service[1] },
    { r: [540, 20, 240, 660], style: 'concrete', a: F.roof[0], b: F.roof[1] },
    { r: [800, 20, 240, 660], style: 'concrete', a: F.service[0], b: F.service[1] },
    { r: [1060, 20, 420, 660], style: 'concrete', a: F.roof[0], b: F.roof[1] },
    { r: [1240, 260, 180, 200], style: 'wood', a: F.office[0], b: F.office[1] },
  ],
  walls: [
    [0, 0, 1500, 20],
    [0, 680, 1500, 20],
    [0, 0, 20, 700],
    [1480, 0, 20, 700],
    // 通路を刻む障害
    [260, 20, 20, 240],
    [260, 440, 20, 260],
    [520, 20, 20, 180],
    [520, 380, 20, 320],
    [780, 20, 20, 300],
    [780, 500, 20, 200],
    [1040, 20, 20, 200],
    [1040, 400, 20, 300],
    // 屋上の小屋
    [1220, 240, 200, 20],
    [1220, 240, 20, 220],
    [1220, 440, 200, 20],
  ],
  // 壁の切れ目をガラスで丸ごと塞ぐと通れなくなる。
  // ガラスは切れ目の半分だけにして、残りを通路として残す
  glass: [
    [520, 200, 20, 90],
    [1040, 220, 20, 90],
  ],
  furniture: [
    { r: [320, 300, 100, 60], kind: 'crate' },
    { r: [600, 560, 120, 60], kind: 'crate' },
    { r: [860, 120, 120, 60], kind: 'crate' },
    { r: [1120, 520, 100, 60], kind: 'crate' },
  ],
  doors: [],
  enemies: [
    { x: 360, y: 140, type: 'pistol', angle: 180 },
    { x: 400, y: 560, type: 'melee', angle: 180 },
    { x: 660, y: 300, type: 'rifle', angle: 180 },
    { x: 900, y: 420, type: 'smg', angle: 180, patrol: [[900, 420], [900, 120]] },
    { x: 1140, y: 140, type: 'rifle', angle: 180 },
    { x: 1320, y: 350, type: 'heavy', angle: 180 },
    { x: 1160, y: 600, type: 'shotgun', angle: 180 },
  ],
  pickups: [
    { x: 300, y: 620, weapon: 'bat' },
    { x: 700, y: 120, weapon: 'rifle' },
    { x: 980, y: 600, weapon: 'shotgun' },
  ],
  lights: [
    { x: 140, y: 350, r: 320, color: '#1fa8ff', intensity: 0.65 },
    { x: 400, y: 350, r: 340, color: '#ff1f4a', intensity: 0.7 },
    { x: 660, y: 350, r: 340, color: '#8a2aff', intensity: 0.7 },
    { x: 920, y: 350, r: 340, color: '#ff1f4a', intensity: 0.7, flicker: 1.1 },
    { x: 1320, y: 350, r: 420, color: '#ff7a2a', intensity: 0.85 },
  ],
  exit: { x: 1440, y: 620, r: 48 },
};

export const NIGHTCLUB: LevelData[] = [area1, area2, area3, area4, area5];
