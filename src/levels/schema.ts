/**
 * レベルデータのスキーマ。
 * この型はそのまま JSON の形。エディタが吐く JSON をコピーして
 * levels/data/*.ts に貼れば追加できる。
 */

import type { EnemyType } from '../world/types';
import type { SceneScript } from '../story/script';

/** [x, y, w, h] */
export type RectTuple = [number, number, number, number];

/**
 * 場面の種別。
 *
 * 物語を語るために「戦わない場面」が要る。ここを型で分けておくと、
 * 攻撃の封じ方・クリア条件・カメラの扱いが 1 箇所で決まる。
 */
export type SceneKind =
  /** 通常の戦闘。全滅 + exit 到達でクリア */
  | 'combat'
  /** 敵のいない場面。歩いて話すだけ。攻撃は不発になる */
  | 'walk'
  /** コンチネンタルのロビー。walk + 金貨の使用 */
  | 'lobby'
  /** 操作を完全に奪う場面。スクリプトだけが動かす */
  | 'cutscene';

export interface LevelEnemy {
  x: number;
  y: number;
  type: EnemyType;
  /** 度数法。0 = 右 */
  angle: number;
  weapon?: string;
  /** 巡回地点 [[x, y], ...] */
  patrol?: [number, number][];
  /** ボス。銃弾が効かず、崩してフィニッシュするしかない */
  boss?: BossKind;
  /** 尋問できる相手。殺さずに情報を取る */
  interrogate?: string;
  /** スクリプトから参照するための名前 */
  tag?: string;
  /** この敵だけ見た目を差し替える */
  outfit?: EnemyOutfit;
}

export type BossKind = 'perkins' | 'iosef' | 'viggo';

/** 場所ごとの敵の装い。種別の見分けは被り物で行うので、色だけ変える */
export type EnemyOutfit = 'suit' | 'bare' | 'coat' | 'thug';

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
  /** スクリプトから開けるための名前 */
  tag?: string;
  /** true なら蹴っても開かない。スクリプトでのみ開く */
  locked?: boolean;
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
  | 'pedestal'
  // ---- 物語のために追加した分 ----
  | 'bath'
  | 'pew'
  | 'altar'
  | 'car'
  | 'piano'
  | 'safe'
  | 'locker'
  | 'gurney'
  | 'shelf'
  | 'fireplace';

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
  | 'carpet'
  // ---- 物語のために追加した分 ----
  | 'stone'
  | 'grate'
  | 'water'
  | 'rug';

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

/** 拾える金貨。裏社会の通貨で、ロビーで使う */
export interface LevelCoin {
  x: number;
  y: number;
  /** 枚数。省略時は 1 */
  n?: number;
}

/** 会話や解説のために置く、動かない相手 */
export interface LevelActor {
  x: number;
  y: number;
  angle: number;
  /** 顔グラと会話の参照名 */
  who: string;
  /** 近づいて話せるか。false なら見ているだけ */
  talk?: boolean;
  /** スクリプトから参照するための名前 */
  tag?: string;
  /**
   * 巻き込まれる側の人間。
   *
   * 銃声が上がると悲鳴を上げて逃げ出し、流れ弾でも死ぬ。
   * クラブも教会も「敵しかいない箱」ではないので、
   * 撃つ前に誰がいるかを見る理由がここで生まれる。
   */
  civilian?: boolean;
}

/** その場面でのプレイヤーの状態 */
export interface LevelPlayerState {
  /** 負傷。移動が遅くなり、画面が脈打つ */
  wounded?: boolean;
  /** スーツを持っていない（ガードできない） */
  noSuit?: boolean;
  /** 見た目 */
  outfit?: 'casual' | 'suit' | 'bloody';
}

/** その場面に掛かる特別なルール */
export interface LevelRules {
  /**
   * コンチネンタルの掟。館内で発砲・殺害すると失敗する。
   * スクリプトの unlockRule で解除できる。
   */
  noKilling?: boolean;
  /** 失敗時に出す文言 */
  noKillingText?: string;
  /** 音楽が大きく、銃声が届く距離が縮む（ダンスフロア） */
  soundMul?: number;
}

export interface LevelData {
  id: string;
  name: string;
  theme: ThemeId;
  /** 省略時は 'combat' */
  kind?: SceneKind;
  w: number;
  h: number;
  start: { x: number; y: number; angle: number };
  /**
   * 初期武器。戦闘の場面では必ず銃を指定する。
   * 素手はもちろん近接武器でも始めない。
   * 開始直後から撃てる状態にしておくため（tests/reachability.test.ts で強制）。
   * 非戦闘の場面と、武器を奪われた場面だけ 'fists' を許す。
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
  coins?: LevelCoin[];
  actors?: LevelActor[];
  rules?: LevelRules;
  playerState?: LevelPlayerState;
  /** 場面に入った直後に流す会話の id */
  introDialogue?: string;
  /** クリア直後に流す会話の id */
  outroDialogue?: string;
  /** 幕間のテキストカード（この場面の前に出す） */
  card?: string[];
  script?: SceneScript;
  /**
   * この場面だけ BGM を差し替える。省略時はテーマの既定。
   * 同じテーマの中でも、入口の廊下とダンスフロアでは鳴っている音が違う。
   */
  music?: MusicMood;
}

// ---------------------------------------------------------------- テーマ

export type ThemeId =
  | 'house'
  | 'continental'
  | 'bathhouse'
  | 'club'
  | 'church'
  | 'docks'
  | 'clinic';

/**
 * BGM の雰囲気。
 *
 * 「場所が変われば鳴っている音も変わる」ことを、テーマではなく
 * 場面ごとに決められるようにしてある。同じレッド・サークルでも、
 * 入口の廊下と、床が抜けるほど鳴っているダンスフロアは別の曲になる。
 */
export type MusicMood =
  /** 走る。基本の戦闘曲 */
  | 'drive'
  /** 重い。近づいてくる何かの気配 */
  | 'dread'
  /** 冷たい。金属と水 */
  | 'cold'
  /** 打楽器なし。戦わない場面 */
  | 'quiet'
  /** 四つ打ち。ダンスフロア */
  | 'edm'
  /** 聖歌。教会 */
  | 'choir'
  /** 追う側の音。倉庫と最終盤 */
  | 'hunt';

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
  musicMood: MusicMood;
  /** 雨を降らせる */
  rain?: number;
  /** 湯気・埃を漂わせる */
  haze?: string;

  /**
   * フィルムの粒子 0..1。暗い場所ほど強くする。
   * 暗部を単に沈めるとのっぺりするので、粒子で荒らして質感を残す。
   */
  grain: number;
  /**
   * 蛍光灯の明滅 0..1。
   * 明るい場所にだけ入れる。暗い場所を明滅させると
   * ただ見づらいだけになる。
   */
  flicker: number;
}

/**
 * 配色は映画の場所そのものに寄せてある。
 *   HOUSE       … 夜の青い月光と、室内の暖かい電球
 *   CONTINENTAL … バーガンディの絨毯と金、暗い木
 *   BATHHOUSE   … 赤と青のタイル、湯気
 *   CLUB        … 紫と赤の明滅、黒
 *   CHURCH      … ステンドグラスの赤青金、冷たい石
 *   DOCKS       … 黒と灰、雨、遠い街灯のオレンジ
 *   CLINIC      … 白と緑の蛍光灯。ここだけ影を落とさない
 */
export const THEMES: Record<ThemeId, Theme> = {
  house: {
    id: 'house',
    name: 'HOUSE',
    floor: '#4a3a2c',
    floorAlt: '#3a2d22',
    void: '#080b14',
    wall: '#ddd2b8',
    wallEdge: '#3a2f24',
    neon: 0.3,
    // 窓から入る月光で暗部が青く転ぶ
    shadow: '#5c78c4',
    shadowStrength: 0.8,
    gradeCool: '#a4bcdc',
    gradeCoolAmount: 0.16,
    gradeWarm: '#ffa050',
    gradeWarmAmount: 0.1,
    vignette: 0.66,
    accent: '#ffb24a',
    accent2: '#6ea8ff',
    blood: '#e8102e',
    musicRoot: 44,
    musicMood: 'quiet',
    grain: 0.55,
    flicker: 0.06,
  },
  continental: {
    id: 'continental',
    name: 'CONTINENTAL',
    floor: '#7a1f2c',
    floorAlt: '#5c1521',
    void: '#0f0a09',
    wall: '#e8d79a',
    wallEdge: '#4a3520',
    neon: 0.35,
    // 暗部は赤褐色へ。金の照明が暖かく浮く
    shadow: '#8a5a62',
    shadowStrength: 0.87,
    gradeCool: '#b0b8cc',
    gradeCoolAmount: 0.1,
    gradeWarm: '#ff9a3a',
    gradeWarmAmount: 0.13,
    vignette: 0.6,
    accent: '#ffbe3a',
    accent2: '#e0523a',
    blood: '#e8102e',
    musicRoot: 41,
    musicMood: 'dread',
    grain: 0.4,
    flicker: 0.07,
  },
  bathhouse: {
    id: 'bathhouse',
    name: 'BATH HOUSE',
    floor: '#1f5a6e',
    floorAlt: '#174655',
    void: '#050d12',
    wall: '#d8e6ea',
    wallEdge: '#26414a',
    neon: 0.42,
    shadow: '#4a86b8',
    shadowStrength: 0.8,
    gradeCool: '#9cc4dc',
    gradeCoolAmount: 0.14,
    gradeWarm: '#ff5a4a',
    gradeWarmAmount: 0.1,
    vignette: 0.5,
    accent: '#ff2a4a',
    accent2: '#3ad0ff',
    blood: '#e8102e',
    musicRoot: 49,
    musicMood: 'drive',
    haze: '#cfe8f0',
    // 湯気で白く飛んでいる場所なので、明滅がよく効く
    grain: 0.35,
    flicker: 0.34,
  },
  club: {
    id: 'club',
    name: 'RED CIRCLE',
    floor: '#2b1f52',
    floorAlt: '#211741',
    void: '#07050e',
    wall: '#e0d4f0',
    wallEdge: '#2e2440',
    neon: 0.48,
    shadow: '#7a52c8',
    shadowStrength: 0.91,
    gradeCool: '#b0a0e0',
    gradeCoolAmount: 0.12,
    gradeWarm: '#ff3a5a',
    gradeWarmAmount: 0.12,
    vignette: 0.66,
    accent: '#ff1f4a',
    accent2: '#9a4aff',
    blood: '#e8102e',
    musicRoot: 55,
    musicMood: 'edm',
    // ストロボ。暗いのに明滅が最も強い唯一の場所
    grain: 0.5,
    flicker: 0.55,
  },
  church: {
    id: 'church',
    name: 'CHURCH',
    floor: '#5a5548',
    floorAlt: '#464236',
    void: '#0a0a10',
    wall: '#e4ddc6',
    wallEdge: '#3e382a',
    neon: 0.4,
    shadow: '#6a6ea8',
    shadowStrength: 0.88,
    gradeCool: '#a8aed0',
    gradeCoolAmount: 0.13,
    gradeWarm: '#ffc060',
    gradeWarmAmount: 0.11,
    vignette: 0.64,
    accent: '#ffc84a',
    accent2: '#4a86ff',
    blood: '#e8102e',
    musicRoot: 39,
    musicMood: 'choir',
    grain: 0.45,
    flicker: 0.12,
  },
  docks: {
    id: 'docks',
    name: 'DOCKS',
    floor: '#2e3440',
    floorAlt: '#242932',
    void: '#04060a',
    wall: '#c8cdd8',
    wallEdge: '#20242c',
    neon: 0.28,
    shadow: '#4a6288',
    shadowStrength: 0.92,
    gradeCool: '#93a8c4',
    gradeCoolAmount: 0.2,
    gradeWarm: '#ff8a3a',
    gradeWarmAmount: 0.07,
    vignette: 0.7,
    accent: '#ff8a2a',
    accent2: '#5a9ad0',
    blood: '#e8102e',
    musicRoot: 37,
    musicMood: 'cold',
    rain: 1,
    // 雨と粒子で一番荒れた画にする
    grain: 0.7,
    flicker: 0.1,
  },
  clinic: {
    id: 'clinic',
    name: 'ANIMAL CLINIC',
    floor: '#cfd8d2',
    floorAlt: '#b6c2ba',
    void: '#101814',
    wall: '#eef2ec',
    wallEdge: '#5a6660',
    neon: 0.18,
    // ここだけ影をほぼ切る。終わったことを画で示す
    shadow: '#cdd8dc',
    shadowStrength: 0.2,
    gradeCool: '#dce8e2',
    gradeCoolAmount: 0.04,
    gradeWarm: '#fff0d0',
    gradeWarmAmount: 0.06,
    vignette: 0.16,
    accent: '#3aa87a',
    accent2: '#7ac0e0',
    blood: '#e8102e',
    musicRoot: 52,
    musicMood: 'quiet',
    // 唯一の明るい場所。切れかけた蛍光灯がちかちかする
    grain: 0.24,
    flicker: 0.7,
  },
};

export function getTheme(id: ThemeId): Theme {
  return THEMES[id] ?? THEMES.house;
}

/** 空のレベル（エディタの新規作成用） */
export function emptyLevel(id = 'untitled'): LevelData {
  return {
    id,
    name: 'UNTITLED',
    theme: 'continental',
    kind: 'combat',
    w: 1400,
    h: 900,
    start: { x: 100, y: 450, angle: 0 },
    startWeapon: 'pistol',
    rooms: [{ r: [20, 20, 1360, 860], style: 'stripesH', a: '#7a1f2c', b: '#5c1521' }],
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
    lights: [{ x: 700, y: 450, r: 500, color: '#ffbe3a', intensity: 0.8 }],
  };
}
