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

export interface LevelFurniture {
  r: RectTuple;
  kind: 'table' | 'sofa' | 'crate' | 'plant' | 'counter';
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
  startWeapon?: string;
  /** 全滅後にここへ到達するとクリア。省略時は全滅で即クリア */
  exit?: { x: number; y: number; r: number };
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
  /** 床 */
  floor: string;
  floorAlt: string;
  /** 壁の面と縁 */
  wall: string;
  wallEdge: string;
  /** 環境光。低いほど暗い 0..1 */
  ambient: number;
  /** 環境光の色 */
  ambientColor: string;
  /** テーマの主色（HUD やアクセントに使う） */
  accent: string;
  accent2: string;
  /** 血の色 */
  blood: string;
  /** BGM の基準周波数と雰囲気 */
  musicRoot: number;
  musicMood: 'drive' | 'dread' | 'cold';
}

export const THEMES: Record<ThemeId, Theme> = {
  nightclub: {
    id: 'nightclub',
    name: 'NIGHTCLUB',
    // 床は彩度を落として暗めに、壁は鮮やかで明るく。
    // この明度差がないと部屋の形が読めず、キャラクターも床に埋もれる
    floor: '#2b2338',
    floorAlt: '#5a3a7860',
    wall: '#6a3a8e',
    wallEdge: '#ff2e88',
    ambient: 0.34,
    ambientColor: '#3a1050',
    accent: '#ff2e88',
    accent2: '#22e0ff',
    blood: '#ff1a4b',
    musicRoot: 55,
    musicMood: 'drive',
  },
  underground: {
    id: 'underground',
    name: 'UNDERGROUND',
    floor: '#1e241f',
    floorAlt: '#33473a60',
    wall: '#3c5844',
    wallEdge: '#3dff9e',
    ambient: 0.26,
    ambientColor: '#0a1a12',
    accent: '#3dff9e',
    accent2: '#ffa62e',
    blood: '#e01038',
    musicRoot: 41,
    musicMood: 'dread',
  },
  museum: {
    id: 'museum',
    name: 'MUSEUM',
    floor: '#2d3145',
    floorAlt: '#4b5480a0',
    wall: '#616a96',
    wallEdge: '#e8e2ff',
    ambient: 0.42,
    ambientColor: '#1a2044',
    accent: '#ffd76a',
    accent2: '#8ab4ff',
    blood: '#ff2244',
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
