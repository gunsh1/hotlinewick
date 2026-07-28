/**
 * 武器テーブル。
 *
 * 敵もプレイヤーも銃弾 1 発で死ぬので「ダメージ量」は持たない。
 * 代わりに重要なのは
 *   - 弾速 / ばらつき / 連射（避けられるか、弾幕になるか）
 *   - soundRadius（どれだけ敵を引き寄せるか＝ゲームプレイ情報）
 *   - suitDamage / piercesSuit（防弾スーツとの関係）
 * の 3 つ。
 */

export type WeaponCategory = 'pistol' | 'smg' | 'rifle' | 'shotgun' | 'melee' | 'fists';

export interface WeaponDef {
  id: string;
  name: string;
  category: WeaponCategory;

  /** 銃の場合 */
  magSize: number;
  /** 拾った / 敵が持っている時の予備マガジン本数 */
  spareMags: number;
  /** 連射間隔（秒） */
  fireInterval: number;
  /** 押しっぱなしで連射するか */
  auto: boolean;
  bulletSpeed: number;
  /** 1 トリガーで出る弾数（ショットガン用） */
  pellets: number;
  /** ばらつき半角（度） */
  spreadDeg: number;
  /** リロード時間 */
  reloadTime: number;

  /** 音の伝播半径。0 なら音を出さない */
  soundRadius: number;
  /** 銃声の音色種別 */
  soundKind: 'gunshot' | 'silenced' | 'melee';

  /** 防弾スーツから削る耐久量（スーツ最大値は 100） */
  suitDamage: number;
  /** スーツを無視して貫通するか（ライフル＝「強力な銃には弱い」の表現） */
  piercesSuit: boolean;
  /** ガラスを割って進むか */
  penetratesGlass: boolean;

  /** カメラの反動 */
  recoil: number;

  /** 近接武器の場合 */
  meleeRange: number;
  meleeArcDeg: number;
  /** 刃物か（投擲時に即死するか） */
  blade: boolean;

  /** 投げられるか */
  throwable: boolean;

  /** 描画用 */
  color: string;
  /** 手に持った時の見た目の長さ */
  visualLength: number;
}

const base: Omit<WeaponDef, 'id' | 'name' | 'category'> = {
  magSize: 0,
  spareMags: 0,
  fireInterval: 0.2,
  auto: false,
  bulletSpeed: 900,
  pellets: 1,
  spreadDeg: 0,
  reloadTime: 0.6,
  soundRadius: 0,
  soundKind: 'gunshot',
  suitDamage: 0,
  piercesSuit: false,
  penetratesGlass: true,
  recoil: 0,
  meleeRange: 0,
  meleeArcDeg: 0,
  blade: false,
  throwable: true,
  color: '#cfd4e8',
  visualLength: 14,
};

function def(w: Partial<WeaponDef> & Pick<WeaponDef, 'id' | 'name' | 'category'>): WeaponDef {
  return { ...base, ...w };
}

export const WEAPONS: Record<string, WeaponDef> = {
  fists: def({
    id: 'fists',
    name: 'FISTS',
    category: 'fists',
    meleeRange: 30,
    meleeArcDeg: 70,
    throwable: false,
    soundRadius: 55,
    soundKind: 'melee',
    color: '#e8dcc8',
    visualLength: 0,
  }),

  knife: def({
    id: 'knife',
    name: 'KNIFE',
    category: 'melee',
    meleeRange: 34,
    meleeArcDeg: 80,
    blade: true,
    soundRadius: 60,
    soundKind: 'melee',
    color: '#d8e4f0',
    visualLength: 11,
  }),

  bat: def({
    id: 'bat',
    name: 'BAT',
    category: 'melee',
    meleeRange: 42,
    meleeArcDeg: 95,
    blade: false,
    soundRadius: 90,
    soundKind: 'melee',
    color: '#c8945a',
    visualLength: 20,
  }),

  pistol: def({
    id: 'pistol',
    name: 'PISTOL',
    category: 'pistol',
    magSize: 9,
    spareMags: 1,
    fireInterval: 0.16,
    auto: false,
    bulletSpeed: 980,
    spreadDeg: 1.2,
    reloadTime: 0.62,
    soundRadius: 420,
    suitDamage: 22,
    recoil: 3.0,
    color: '#e2e6f2',
    visualLength: 13,
  }),

  silenced: def({
    id: 'silenced',
    name: 'SILENCED',
    category: 'pistol',
    magSize: 8,
    spareMags: 1,
    fireInterval: 0.2,
    auto: false,
    bulletSpeed: 820,
    spreadDeg: 1.4,
    reloadTime: 0.7,
    soundRadius: 95,
    soundKind: 'silenced',
    suitDamage: 18,
    recoil: 1.6,
    color: '#a8b0c8',
    visualLength: 18,
  }),

  smg: def({
    id: 'smg',
    name: 'SMG',
    category: 'smg',
    magSize: 26,
    spareMags: 1,
    fireInterval: 0.068,
    auto: true,
    bulletSpeed: 900,
    spreadDeg: 5.2,
    reloadTime: 0.78,
    soundRadius: 400,
    suitDamage: 13,
    recoil: 2.2,
    color: '#b8c0d8',
    visualLength: 17,
  }),

  shotgun: def({
    id: 'shotgun',
    name: 'SHOTGUN',
    category: 'shotgun',
    magSize: 6,
    spareMags: 1,
    fireInterval: 0.62,
    auto: false,
    bulletSpeed: 780,
    pellets: 7,
    spreadDeg: 11,
    reloadTime: 0.95,
    soundRadius: 560,
    // 1 発でスーツを完全に崩す＝企画書「強力な銃には弱い」
    suitDamage: 100,
    recoil: 9.0,
    color: '#8f6a48',
    visualLength: 22,
  }),

  /**
   * リボルバー。弾は少ないが 1 発が重い。
   * 音が大きいので「静かに進む」選択とは両立しない。
   */
  revolver: def({
    id: 'revolver',
    name: 'REVOLVER',
    category: 'pistol',
    magSize: 6,
    spareMags: 2,
    fireInterval: 0.34,
    auto: false,
    bulletSpeed: 1120,
    spreadDeg: 0.8,
    reloadTime: 1.1,
    soundRadius: 540,
    suitDamage: 44,
    recoil: 6.5,
    color: '#c8ccd8',
    visualLength: 15,
  }),

  /**
   * ソードオフ。至近距離だけの武器。
   * 2 発撃ったら投げるしかないので、部屋ひとつぶんの道具になる。
   */
  sawnoff: def({
    id: 'sawnoff',
    name: 'SAWN-OFF',
    category: 'shotgun',
    magSize: 2,
    spareMags: 1,
    fireInterval: 0.34,
    auto: false,
    bulletSpeed: 640,
    pellets: 9,
    spreadDeg: 19,
    reloadTime: 1.15,
    soundRadius: 520,
    suitDamage: 100,
    recoil: 11,
    color: '#7a5230',
    visualLength: 15,
  }),

  /**
   * カービン。ライフルより扱いやすい中間。
   * スーツを貫通しないので、ライフルとは別の脅威になる。
   */
  carbine: def({
    id: 'carbine',
    name: 'CARBINE',
    category: 'rifle',
    magSize: 24,
    spareMags: 1,
    fireInterval: 0.095,
    auto: true,
    bulletSpeed: 1180,
    spreadDeg: 3.4,
    reloadTime: 0.84,
    soundRadius: 500,
    suitDamage: 30,
    recoil: 3.6,
    color: '#5f6a72',
    visualLength: 21,
  }),

  /** 斧。教会で拾える。刃物なので投げると即死 */
  axe: def({
    id: 'axe',
    name: 'AXE',
    category: 'melee',
    meleeRange: 40,
    meleeArcDeg: 88,
    blade: true,
    soundRadius: 95,
    soundKind: 'melee',
    color: '#8a8f9c',
    visualLength: 20,
  }),

  rifle: def({
    id: 'rifle',
    name: 'RIFLE',
    category: 'rifle',
    magSize: 20,
    spareMags: 1,
    fireInterval: 0.11,
    auto: true,
    bulletSpeed: 1420,
    spreadDeg: 2.0,
    reloadTime: 0.9,
    soundRadius: 620,
    // スーツを無視して貫通する。ライフル敵は必ず遮蔽か接近で処理させる
    suitDamage: 100,
    piercesSuit: true,
    recoil: 5.0,
    color: '#6f7d6a',
    visualLength: 24,
  }),
};

export function getWeapon(id: string): WeaponDef {
  return WEAPONS[id] ?? WEAPONS.fists;
}

export function isGun(w: WeaponDef): boolean {
  return w.magSize > 0;
}

export function isMelee(w: WeaponDef): boolean {
  return w.category === 'melee' || w.category === 'fists';
}

/** 拾える武器 ID の一覧（エディタ用） */
export const PICKABLE_WEAPON_IDS = [
  'pistol',
  'silenced',
  'revolver',
  'smg',
  'shotgun',
  'sawnoff',
  'carbine',
  'rifle',
  'knife',
  'bat',
  'axe',
] as const;
