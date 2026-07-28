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
    void: '#150f22',
    wall: '#e6dcc0',
    wallEdge: '#3a2f24',
    neon: 0.3,
    accent: '#ff2e88',
    accent2: '#22e0ff',
    blood: '#e8102e',
    musicRoot: 55,
    musicMood: 'drive',
  },
  underground: {
    id: 'underground',
    name: 'CONTINENTAL',
    floor: '#7a1f2c',
    floorAlt: '#5c1521',
    void: '#1b1310',
    wall: '#e8d79a',
    wallEdge: '#4a3520',
    neon: 0.22,
    accent: '#f0c04a',
    accent2: '#c8433f',
    blood: '#e8102e',
    musicRoot: 41,
    musicMood: 'dread',
  },
  museum: {
    id: 'museum',
    name: 'MUSEUM',
    floor: '#d8dae4',
    floorAlt: '#bfc3d2',
    void: '#161a26',
    // 白い大理石の上でも壁だと分かるよう、床よりクリーム寄りにする
    wall: '#e8dfc4',
    wallEdge: '#4a4433',
    neon: 0.25,
    accent: '#f0c04a',
    accent2: '#4ec8e8',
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
