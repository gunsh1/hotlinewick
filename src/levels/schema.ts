/**
 * レベルデータのスキーマ。
 * この型はそのまま JSON の形。エディタが吐く JSON をコピーして
 * levels/data/*.ts に貼れば追加できる。
 */

import type { EnemyType } from '../world/types';

/** [x, y, w, h] */
export type RectTuple = [number, number, number, number];

export interface LevelEnemy {
  x: number;
  y: number;
  type: EnemyType;
  /** 度数法。0 = 右 */
  angle: number;
  weapon?: string;
  /** 巡回地点 [[x, y], ...] */
  patrol?: [number, number][];
}

export interface LevelPickup {
  x: number;
  y: number;
  weapon: string;
}

export interface LevelDoor {
  x: number;
  y: number;
  /** 'h' = 横向き, 'v' = 縦向き */
  dir: 'h' | 'v';
  len: number;
}

export type FurnitureKind =
  | 'table'
  | 'sofa'
  | 'crate'
  | 'plant'
  | 'counter'
  | 'bed'
  | 'tv'
  | 'desk'
  | 'bar'
  | 'pedestal';

export interface LevelFurniture {
  r: RectTuple;
  kind: FurnitureKind;
}

/**
 * 床の柄。
 * 部屋ごとに色と柄を変えるのが、この見た目の中核。
 * 照明ではなく床の色で「どの部屋にいるか」を伝える。
 */
export type FloorStyle =
  | 'plain'
  | 'stripesH'
  | 'stripesV'
  | 'checker'
  | 'tile'
  | 'wood'
  | 'marble'
  | 'concrete'
  | 'carpet';

export interface LevelRoom {
  r: RectTuple;
  style: FloorStyle;
  /** 主色 */
  a: string;
  /** 副色（縞・市松・目地）。省略時は主色から自動で作る */
  b?: string;
}

export interface LevelLight {
  x: number;
  y: number;
  r: number;
  color: string;
  intensity: number;
  flicker?: number;
}

export interface LevelData {
  id: string;
  name: string;
  theme: ThemeId;
  w: number;
  h: number;
  start: { x: number; y: number; angle: number };
  /**
   * 初期武器。必須で、必ず銃を指定する。
   * 素手はもちろん近接武器でも始めない。
   * 開始直後から撃てる状態にしておくため（tests/reachability.test.ts で強制）。
   */
  startWeapon: string;
  /** 全滅後にここへ到達するとクリア。省略時は全滅で即クリア */
  exit?: { x: number; y: number; r: number };
  /** 部屋ごとの床。壁より先に描かれる。空なら全面がテーマ既定の床になる */
  rooms?: LevelRoom[];
  walls: RectTuple[];
  glass: RectTuple[];
  furniture: LevelFurniture[];
  doors: LevelDoor[];
  enemies: LevelEnemy[];
  pickups: LevelPickup[];
  lights: LevelLight[];
}

// ---------------------------------------------------------------- テーマ

export type ThemeId = 'nightclub' | 'underground' | 'museum';

export interface Theme {
  id: ThemeId;
  name: string;
  /** 部屋指定が無い場所の既定の床 */
  floor: string;
  floorAlt: string;
  /** 建物の外側・壁の内部にあたる背景 */
  void: string;
  /** 壁の面。明るい帯として描くので明度の高い色を入れる */
  wall: string;
  /** 壁の縁取りと目地 */
  wallEdge: string;
  /** ネオンの加算光の強さ 0..1。0 で完全にフラット */
  neon: number;

  /**
   * 光の当たっていない場所に掛ける乗算色。
   *
   * 黒ではなく色を持たせるのが要点で、映画の暗部は
   * 深い青や暗い赤に転んでいて、真っ黒にはならない。
   * ここには「暗部の色」ではなく「白から寄せる先の中間色」を入れる。
   * 濃い色を入れるとその色相だけが振り切れ、画面が単色に染まる。
   */
  shadow: string;
  /** 影の効き 0..1。0 で完全にフラット、1 で shadow 色そのもの */
  shadowStrength: number;
  /** 画面全体に掛ける色調補正。寒色へ寄せてから暖色を少し戻す */
  gradeCool: string;
  gradeCoolAmount: number;
  gradeWarm: string;
  gradeWarmAmount: number;
  /** 周辺減光の強さ 0..1 */
  vignette: number;
  /** テーマの主色（HUD やアクセントに使う） */
  accent: string;
  accent2: string;
  /** 血の色 */
  blood: string;
  /** BGM の基準周波数と雰囲気 */
  musicRoot: number;
  musicMood: 'drive' | 'dread' | 'cold';
}

/**
 * 配色は John Wick の世界に寄せてある。
 *   RED CIRCLE  … 青と紫のクラブ照明、黒
 *   CONTINENTAL … バーガンディの絨毯と金、暗い木
 *   MUSEUM      … 白い大理石、ガラスの青、金
 *
 * 明度は全体的に高い。暗さで雰囲気を作らず、
 * 色そのもので場所を伝えるため（部屋ごとの床がその主役）。
 */
export const THEMES: Record<ThemeId, Theme> = {
  nightclub: {
    id: 'nightclub',
    name: 'RED CIRCLE',
    floor: '#2b3a6e',
    floorAlt: '#222d5a',
    void: '#0b0a14',
    wall: '#e6dcc0',
    wallEdge: '#3a2f24',
    neon: 0.38,
    // 暗部は青へ転ばす。赤いネオンとの対比が画の芯になる
    shadow: '#4e6ec0',
    shadowStrength: 0.84,
    gradeCool: '#a8c0e0',
    gradeCoolAmount: 0.14,
    gradeWarm: '#ff6a2a',
    gradeWarmAmount: 0.08,
    vignette: 0.6,
    accent: '#ff1f4a',
    accent2: '#1fa8ff',
    blood: '#e8102e',
    musicRoot: 55,
    musicMood: 'drive',
  },
  underground: {
    id: 'underground',
    name: 'CONTINENTAL',
    floor: '#7a1f2c',
    floorAlt: '#5c1521',
    void: '#0f0a09',
    wall: '#e8d79a',
    wallEdge: '#4a3520',
    neon: 0.35,
    // 暗部は赤褐色へ。金の照明が暖かく浮く
    shadow: '#8a5a62',
    shadowStrength: 0.82,
    gradeCool: '#b0b8cc',
    gradeCoolAmount: 0.1,
    gradeWarm: '#ff9a3a',
    gradeWarmAmount: 0.13,
    vignette: 0.62,
    accent: '#ffbe3a',
    accent2: '#e0523a',
    blood: '#e8102e',
    musicRoot: 41,
    musicMood: 'dread',
  },
  museum: {
    id: 'museum',
    name: 'MUSEUM',
    floor: '#d8dae4',
    floorAlt: '#bfc3d2',
    void: '#0d1018',
    // 白い大理石の上でも壁だと分かるよう、床よりクリーム寄りにする
    wall: '#e8dfc4',
    wallEdge: '#4a4433',
    neon: 0.32,
    // 暗部は冷たい青。白い大理石が青く沈む
    shadow: '#5878b0',
    shadowStrength: 0.76,
    gradeCool: '#aec2de',
    gradeCoolAmount: 0.12,
    gradeWarm: '#ffb04a',
    gradeWarmAmount: 0.09,
    vignette: 0.56,
    accent: '#ffc84a',
    accent2: '#5aa8ff',
    blood: '#e8102e',
    musicRoot: 49,
    musicMood: 'cold',
  },
};

export function getTheme(id: ThemeId): Theme {
  return THEMES[id] ?? THEMES.nightclub;
}

/** 空のレベル（エディタの新規作成用） */
export function emptyLevel(id = 'untitled'): LevelData {
  return {
    id,
    name: 'UNTITLED',
    theme: 'nightclub',
    w: 1400,
    h: 900,
    start: { x: 100, y: 450, angle: 0 },
    startWeapon: 'pistol',
    rooms: [{ r: [20, 20, 1360, 860], style: 'stripesH', a: '#2b3a6e', b: '#222d5a' }],
    walls: [
      [0, 0, 1400, 20],
      [0, 880, 1400, 20],
      [0, 0, 20, 900],
      [1380, 0, 20, 900],
    ],
    glass: [],
    furniture: [],
    doors: [],
    enemies: [],
    pickups: [],
    lights: [{ x: 700, y: 450, r: 500, color: '#ff2e88', intensity: 0.8 }],
  };
}
