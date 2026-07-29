/**
 * スプライト生成。起動時に一度だけ全方向ぶんを焼く。
 *
 * 方向は 16 分割。画像を回転させるのではなく、方向ごとに
 * 体・腕・武器を直接ラスタライズしているので、どの角度でも
 * ドットが潰れたり滲んだりしない。
 *
 * 企画書 9 章の通り、識別はシルエット・武器・服装で行う。
 * そのため全スプライトに 1px の暗い輪郭を付け、
 * 敵タイプごとに色と体型を変えている。
 */

import { getWeapon } from '../config/weapons';
import type { EnemyOutfit } from '../levels/schema';
import type { EnemyType, PlayerOutfit } from '../world/types';
import { mix, PixelBuf, shade } from './pixel';

export const DIRS = 16;
export const SPRITE = 44;
const C = SPRITE / 2;

const OUTLINE = '#0a0812';
/** 上端に乗せる暖色の縁光と、下端に乗せる寒色の落ち */
const WARM_RIM = '#ffcf8a';
const COOL_RIM = '#3f5f9e';

export function dirIndex(angle: number): number {
  const t = angle / (Math.PI * 2);
  return ((Math.round(t * DIRS) % DIRS) + DIRS) % DIRS;
}

function dirAngle(i: number): number {
  return (i / DIRS) * Math.PI * 2;
}

// ---------------------------------------------------------------- パレット

interface Pal {
  coat: string;
  coatDark: string;
  coatLight: string;
  shirt: string;
  skin: string;
  hair: string;
  armor?: string;
}

export type CharKind = 'player' | EnemyType | 'dog' | 'civilian';

/**
 * 敵は全員ヴィゴの部下、つまり黒スーツのマフィアにする。
 * そのぶん色での識別ができなくなるので、種別の見分けは
 * 完全に被り物のシルエットに任せる（drawBody の headgear を参照）。
 *
 * 色は「黒スーツの中でわずかに違う色味」に留めてある。
 * 全部同じ黒にすると、重なった時に何体いるのか読めなくなる。
 */
const PALETTES: Record<CharKind, Pal> = {
  // ジョンも黒スーツ。ただし暗い床に埋もれては困るので、
  // 肩と襟だけ明度を上げてシルエットの上端が必ず読めるようにする
  player: {
    coat: '#2f2c52',
    coatDark: '#16152e',
    coatLight: '#4d4889',
    shirt: '#f2efff',
    skin: '#d09a72',
    hair: '#1d1512',
  },
  pistol: {
    coat: '#33323e',
    coatDark: '#1c1b24',
    coatLight: '#565566',
    shirt: '#c3c9da',
    skin: '#c98d6a',
    hair: '#2a2118',
  },
  melee: {
    coat: '#3d2f34',
    coatDark: '#231a1e',
    coatLight: '#654d55',
    shirt: '#e0c2b8',
    skin: '#c98d6a',
    hair: '#241612',
  },
  shotgun: {
    coat: '#3a3630',
    coatDark: '#211f1a',
    coatLight: '#5f594c',
    shirt: '#ded2b8',
    skin: '#c98d6a',
    hair: '#2c1f10',
  },
  smg: {
    coat: '#2e3340',
    coatDark: '#1a1d26',
    coatLight: '#4d5568',
    shirt: '#c2d0e4',
    skin: '#c98d6a',
    hair: '#1a1c2a',
  },
  heavy: {
    coat: '#33343c',
    coatDark: '#1d1e24',
    coatLight: '#54565f',
    shirt: '#9aa0b0',
    skin: '#bf8560',
    hair: '#181818',
    armor: '#a2a8ba',
  },
  rifle: {
    coat: '#2f342e',
    coatDark: '#1a1e19',
    coatLight: '#4f574c',
    shirt: '#ccd6c2',
    skin: '#c98d6a',
    hair: '#20241a',
  },
  dog: {
    coat: '#c08a4a',
    coatDark: '#8a5c2c',
    coatLight: '#e0b070',
    shirt: '#f0e4d0',
    skin: '#f0e4d0',
    hair: '#6a3c1c',
  },
  civilian: {
    coat: '#5a5464',
    coatDark: '#37333f',
    coatLight: '#847c92',
    shirt: '#e0dce8',
    skin: '#cf9a74',
    hair: '#3a2c22',
  },
};

/**
 * ジョンの衣装。物語の進行で差し替える。
 *   casual … 冒頭の自宅。まだ殺し屋ではない
 *   suit   … 黒のスリーピース
 *   bloody … 終盤。返り血と自分の血で汚れている
 */
const PLAYER_OUTFITS: Record<PlayerOutfit, Partial<Pal>> = {
  casual: {
    coat: '#4a5566',
    coatDark: '#2b3340',
    coatLight: '#6f7f96',
    shirt: '#d8dce4',
  },
  suit: {},
  bloody: {
    coat: '#2a2036',
    coatDark: '#150f1c',
    coatLight: '#4a3a52',
    shirt: '#c08078',
  },
};

/** 場所ごとの敵の装い。種別の見分けは被り物なので、色だけ差し替える */
const ENEMY_OUTFITS: Record<EnemyOutfit, (p: Pal) => Pal> = {
  suit: (p) => p,
  // 浴場。上半身裸なので肌色の面積が増える
  bare: (p) => ({
    ...p,
    coat: p.skin,
    coatDark: shade(p.skin, 0.7),
    coatLight: shade(p.skin, 1.12),
    shirt: shade(p.skin, 1.2),
  }),
  // 教会。厚いコート
  coat: (p) => ({
    ...p,
    coat: mix(p.coat, '#4a4030', 0.55),
    coatDark: mix(p.coatDark, '#241e16', 0.55),
    coatLight: mix(p.coatLight, '#6e6248', 0.55),
  }),
  // 冒頭の若者たち。マフィアではない
  thug: (p) => ({
    ...p,
    coat: mix(p.coat, '#4a3a5a', 0.7),
    coatDark: mix(p.coatDark, '#281e33', 0.7),
    coatLight: mix(p.coatLight, '#7a5f92', 0.7),
    shirt: '#d8d0e0',
  }),
};

// ---------------------------------------------------------------- 補助

/** 円弧に沿って円を並べて厚みのある弧を描く */
function arc(
  buf: PixelBuf,
  cx: number,
  cy: number,
  radius: number,
  from: number,
  to: number,
  thickness: number,
  color: string,
): void {
  const steps = Math.max(6, Math.ceil((Math.abs(to - from) * radius) / 1.2));
  for (let i = 0; i <= steps; i++) {
    const a = from + ((to - from) * i) / steps;
    buf.circle(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, thickness, color);
  }
}

// ---------------------------------------------------------------- 武器

interface WeaponPart {
  /** 銃口方向の範囲 */
  a0: number;
  a1: number;
  /** 横方向のオフセット（正 = 右手側） */
  off: number;
  /** 横方向の半幅 */
  wid: number;
  color: string;
}

const STEEL = '#9aa2b4';
const STEEL_D = '#5b6172';
const WOOD = '#8a5c33';
const WOOD_D = '#5c3c20';
const DARKMETAL = '#3a3d48';

function weaponParts(id: string): WeaponPart[] {
  switch (id) {
    case 'pistol':
      return [
        { a0: 0, a1: 10, off: 0, wid: 1.5, color: STEEL },
        { a0: 7, a1: 10, off: 0, wid: 1, color: STEEL_D },
        { a0: 0, a1: 3, off: 2.5, wid: 1.5, color: DARKMETAL },
      ];
    case 'silenced':
      return [
        { a0: 0, a1: 9, off: 0, wid: 1.5, color: STEEL_D },
        { a0: 9, a1: 17, off: 0, wid: 2, color: '#2f333d' },
        { a0: 0, a1: 3, off: 2.5, wid: 1.5, color: DARKMETAL },
      ];
    case 'smg':
      return [
        { a0: -2, a1: 8, off: 0, wid: 2, color: '#7d8496' },
        { a0: 8, a1: 15, off: 0, wid: 1, color: STEEL_D },
        { a0: 1, a1: 5, off: 2.5, wid: 1.5, color: DARKMETAL },
        { a0: -2, a1: 1, off: -2, wid: 1, color: DARKMETAL },
      ];
    case 'rifle':
      return [
        { a0: -5, a1: 1, off: 0.5, wid: 2, color: WOOD },
        { a0: 1, a1: 11, off: 0, wid: 2, color: '#6d7482' },
        { a0: 11, a1: 21, off: 0, wid: 1, color: STEEL_D },
        { a0: 3, a1: 8, off: -2.5, wid: 1, color: DARKMETAL },
        { a0: 2, a1: 6, off: 2.5, wid: 1.5, color: DARKMETAL },
      ];
    case 'shotgun':
      return [
        { a0: -5, a1: 1, off: 0.5, wid: 2, color: WOOD_D },
        { a0: 1, a1: 9, off: 0, wid: 2.5, color: '#7a5230' },
        { a0: 9, a1: 19, off: 0, wid: 1.5, color: STEEL_D },
        { a0: 6, a1: 11, off: 2.5, wid: 1.2, color: WOOD },
      ];
    case 'knife':
      return [
        { a0: 0, a1: 4, off: 0, wid: 1.5, color: '#3a2a20' },
        { a0: 4, a1: 12, off: 0, wid: 1, color: '#d8e0ee' },
      ];
    case 'bat':
      return [
        { a0: 0, a1: 6, off: 0, wid: 1, color: '#4a3320' },
        { a0: 6, a1: 12, off: 0, wid: 1.8, color: WOOD },
        { a0: 12, a1: 18, off: 0, wid: 2.4, color: '#a06e3f' },
      ];
    case 'revolver':
      // 太い銃身とシリンダー。拳銃との差が形で読めるように
      return [
        { a0: 0, a1: 11, off: 0, wid: 2, color: '#b0b6c4' },
        { a0: 2, a1: 6, off: 0, wid: 3, color: STEEL_D },
        { a0: 0, a1: 3, off: 2.5, wid: 1.5, color: '#3a2a1e' },
      ];
    case 'sawnoff':
      // 切り詰めた二連。短くて太い
      return [
        { a0: -4, a1: 0, off: 0.5, wid: 2, color: WOOD_D },
        { a0: 0, a1: 9, off: -1.4, wid: 1.4, color: STEEL_D },
        { a0: 0, a1: 9, off: 1.4, wid: 1.4, color: STEEL_D },
      ];
    case 'carbine':
      return [
        { a0: -5, a1: 0, off: 0.5, wid: 1.8, color: '#3a3d48' },
        { a0: 0, a1: 10, off: 0, wid: 2, color: '#5f6a72' },
        { a0: 10, a1: 17, off: 0, wid: 1, color: STEEL_D },
        { a0: 2, a1: 6, off: 2.5, wid: 1.5, color: DARKMETAL },
      ];
    case 'axe':
      // 柄と、先端に横へ張り出した刃
      return [
        { a0: -2, a1: 10, off: 0, wid: 1.2, color: '#6a4a28' },
        { a0: 10, a1: 14, off: 0, wid: 4, color: '#9aa2b0' },
        { a0: 12, a1: 15, off: 0, wid: 4.5, color: '#d8e0ee' },
      ];
    default:
      return [];
  }
}

function drawWeapon(buf: PixelBuf, cx: number, cy: number, angle: number, id: string): void {
  const parts = weaponParts(id);
  if (parts.length === 0) return;
  const fx = Math.cos(angle);
  const fy = Math.sin(angle);
  const rx = -fy;
  const ry = fx;
  for (const p of parts) {
    const mid = (p.a0 + p.a1) / 2;
    const halfLen = (p.a1 - p.a0) / 2;
    const px = cx + fx * mid + rx * p.off;
    const py = cy + fy * mid + ry * p.off;
    buf.oriented(px, py, halfLen, p.wid, angle, p.color);
  }
}

const weaponCache = new Map<string, HTMLCanvasElement>();

/** 手に持った武器（キャラクターの上に重ねる） */
export function weaponSprite(id: string, dir: number): HTMLCanvasElement {
  const key = `${id}|${dir}`;
  const hit = weaponCache.get(key);
  if (hit) return hit;

  const buf = new PixelBuf(SPRITE, SPRITE);
  const a = dirAngle(dir);
  // 銃を持つ手の位置ぶんだけ前と右にずらす
  const fx = Math.cos(a);
  const fy = Math.sin(a);
  const rx = -fy;
  const ry = fx;
  drawWeapon(buf, C + fx * 3 + rx * 2.5, C + fy * 3 + ry * 2.5, a, id);
  buf.outline(OUTLINE);
  buf.rimLight(0, 1, 0.75);

  const c = buf.toCanvas();
  weaponCache.set(key, c);
  return c;
}

const pickupCache = new Map<string, HTMLCanvasElement>();

/** 床に落ちている武器 */
export function pickupSprite(id: string, dir: number): HTMLCanvasElement {
  const key = `${id}|${dir}`;
  const hit = pickupCache.get(key);
  if (hit) return hit;

  const buf = new PixelBuf(SPRITE, SPRITE);
  const a = dirAngle(dir);
  drawWeapon(buf, C, C, a, id);
  buf.outline(OUTLINE);
  buf.rimLight(0, -1, 1.25);

  const c = buf.toCanvas();
  pickupCache.set(key, c);
  return c;
}

// ---------------------------------------------------------------- キャラクター

export type CharVariant =
  | 'idle'
  | 'walk'
  | 'shoot'
  | 'melee'
  | 'reload'
  | 'guard'
  | 'down'
  | 'crawl'
  | 'corpse';

/**
 * 各姿勢のコマ数。
 *
 * 真上から見た人体で動きを出せる場所は限られている。
 * 使えるのは肩の回り込み・腕の前後・体の左右の揺れ・前後のずれの 4 つで、
 * 脚はほとんど胴に隠れる。だから足を細かく作るより、
 * **肩と腕を大きく振る**ほうが動いて見える。
 */
export const VARIANT_FRAMES: Record<CharVariant, number> = {
  idle: 2,
  walk: 4,
  shoot: 2,
  melee: 3,
  reload: 2,
  guard: 1,
  down: 1,
  crawl: 2,
  corpse: 1,
};

interface Pose {
  /** 腕と脚の前後の振り。左右で符号が反転する */
  swing: number;
  /** 体の左右の揺れ */
  sway: number;
  /** 体の前後のずれ。反動で後ろ、打ち込みで前 */
  lunge: number;
  /** 両腕を前へ出す量 */
  reach: number;
  /** 近接の振りの角度。0 で正面 */
  arc: number;
}

const REST: Pose = { swing: 0, sway: 0, lunge: 0, reach: 0, arc: 0 };

function poseOf(variant: CharVariant, frame: number): Pose {
  switch (variant) {
    case 'walk': {
      // 0 → 中 → 逆 → 中。3 コマ目を挟まないと、左右が入れ替わる瞬間に飛ぶ
      const s = [1, 0, -1, 0][frame & 3];
      return { ...REST, swing: s * 2.6, sway: s * 0.9 };
    }
    case 'idle':
      // 立っているだけでも僅かに揺らす。完全な静止は死体に見える
      return { ...REST, sway: frame === 1 ? 0.5 : 0, lunge: frame === 1 ? -0.3 : 0 };
    case 'shoot':
      return { ...REST, lunge: frame === 0 ? -2.4 : -0.9, reach: frame === 0 ? 1.8 : 1 };
    case 'melee': {
      // 振りかぶり → 打ち込み → 流れ
      const arc = [-1.0, 0.55, 1.05][frame % 3];
      return { ...REST, arc, lunge: frame === 1 ? 2.2 : -0.5, reach: frame === 1 ? 3 : 0 };
    }
    case 'reload':
      // 銃を体の中心へ引き寄せる。撃てないことが姿勢で分かる
      return { ...REST, reach: -3, sway: frame === 1 ? 0.6 : 0 };
    case 'crawl': {
      const s = frame === 0 ? 1 : -1;
      return { ...REST, swing: s * 2.2, sway: s * 0.8 };
    }
    default:
      return REST;
  }
}

/**
 * 会話に立つ人物の色。上から見ると顔が見えないので、
 * 誰が誰かは服の色と髪の色でしか伝わらない。
 * 顔グラの背景色（portrait.ts）と揃えてある。
 */
const ACTOR_TINT: Record<string, Partial<Pal>> = {
  winston: { coat: '#2e2a3a', coatDark: '#1a1824', coatLight: '#5a5470', shirt: '#f0ecdc', hair: '#c8c4bc' },
  marcus: { coat: '#333a40', coatDark: '#1e2226', coatLight: '#5a656e', shirt: '#b8bcc0', hair: '#d8d4cc' },
  charon: { coat: '#22222e', coatDark: '#121218', coatLight: '#44445a', shirt: '#eef0f4', hair: '#161210' },
  aurelio: { coat: '#3a3a42', coatDark: '#222228', coatLight: '#62626e', shirt: '#d0c8b8', hair: '#241a14' },
  helen: { coat: '#c8b090', coatDark: '#8a7660', coatLight: '#e4d4b8', shirt: '#f4ece0', hair: '#b08a52' },
  iosef: { coat: '#2a2438', coatDark: '#181422', coatLight: '#4c4266', shirt: '#d8d4e0', hair: '#c8a860' },
  viggo: { coat: '#2a2028', coatDark: '#171218', coatLight: '#4a3c46', shirt: '#e0d8d0', hair: '#8a8078' },
  perkins: { coat: '#232c2a', coatDark: '#141a18', coatLight: '#465450', shirt: '#c8ccc4', hair: '#3a2820' },
  // クラブの客。敵の黒スーツと一目で区別が付く色にする。
  // ここを地味にすると、逃げ回っている人影を敵と誤認して撃つことになる
  guest: { coat: '#c8407a', coatDark: '#7a2048', coatLight: '#f07aa8', shirt: '#f4dce8', hair: '#5a3a28' },
  guest2: { coat: '#40c8a8', coatDark: '#207a68', coatLight: '#7af0d0', shirt: '#e0f4ee', hair: '#241a14' },
  guest3: { coat: '#e8c040', coatDark: '#8a7020', coatLight: '#f8e08a', shirt: '#f4eedc', hair: '#3a2c22' },
  vet: { coat: '#d8e4dc', coatDark: '#8a9a92', coatLight: '#f0f8f4', shirt: '#ffffff', hair: '#8a6a48' },
};

/** kind と装いから実際に使うパレットを決める */
function paletteFor(kind: CharKind, outfit: string): Pal {
  const base = PALETTES[kind];
  if (kind === 'player') {
    const key: PlayerOutfit = outfit in PLAYER_OUTFITS ? (outfit as PlayerOutfit) : 'suit';
    return { ...base, ...PLAYER_OUTFITS[key] };
  }
  if (kind === 'civilian') {
    return { ...base, ...(ACTOR_TINT[outfit] ?? {}) };
  }
  const f = ENEMY_OUTFITS[outfit as EnemyOutfit];
  return f ? f(base) : base;
}

/**
 * 犬。人間と同じ 16 方向で焼く。
 * 真上から見た時、人間との差は「小さい」「胴が長い」「耳が横に出る」で出す。
 */
function drawDogBody(buf: PixelBuf, variant: CharVariant, a: number): void {
  const p = PALETTES.dog;
  const fx = Math.cos(a);
  const fy = Math.sin(a);
  const rx = -fy;
  const ry = fx;
  const at = (fwd: number, side: number): [number, number] => [
    C + fx * fwd + rx * side,
    C + fy * fwd + ry * side,
  ];

  if (variant === 'down' || variant === 'corpse') {
    const [bx, by] = at(0, 0);
    buf.ellipse(bx, by, 8, 4, a, p.coatDark);
    const [hx, hy] = at(7, 2);
    buf.circle(hx, hy, 3, p.coat);
  } else {
    // 胴
    const [bx, by] = at(-1, 0);
    buf.ellipse(bx, by, 7, 4.2, a, p.coat);
    // 背中の白
    const [wx, wy] = at(-1, 0);
    buf.ellipse(wx, wy, 5, 2, a, p.shirt);
    // 尻尾
    const [tx, ty] = at(-8.5, 0);
    buf.oriented(tx, ty, 3, 1, a, p.coatLight);
    // 頭
    const [hx, hy] = at(6, 0);
    buf.circle(hx, hy, 3.6, p.coatLight);
    // 垂れ耳
    const [e1x, e1y] = at(5.5, 3.4);
    const [e2x, e2y] = at(5.5, -3.4);
    buf.ellipse(e1x, e1y, 2.6, 1.6, a, p.hair);
    buf.ellipse(e2x, e2y, 2.6, 1.6, a, p.hair);
    // 鼻づら
    const [nx, ny] = at(9.5, 0);
    buf.circle(nx, ny, 1.6, p.shirt);
    buf.circle(nx + fx, ny + fy, 0.9, '#241a16');
    // 脚
    for (const [f, s] of [
      [3, 3],
      [3, -3],
      [-4, 3],
      [-4, -3],
    ] as const) {
      const [lx, ly] = at(f, s);
      buf.circle(lx, ly, 1.4, p.coatDark);
    }
  }

  buf.outline(OUTLINE);
  buf.rimLight(0, -1, 1.3);
  buf.rimLight(0, 1, 0.78);
  buf.rimTint(0, -1, WARM_RIM, 0.42);
  buf.dropShadow(1, 2, 110);
}

function drawBody(
  buf: PixelBuf,
  kind: CharKind,
  variant: CharVariant,
  a: number,
  outfit: string,
  frame = 0,
): void {
  if (kind === 'dog') {
    drawDogBody(buf, variant, a);
    return;
  }
  const p = paletteFor(kind, outfit);
  const pose = poseOf(variant, frame);
  const fx = Math.cos(a);
  const fy = Math.sin(a);
  const rx = -fy;
  const ry = fx;

  // 体全体のずれ。ここに入れておけば、以下の at() を使う全部が一緒に動く
  const at = (fwd: number, side: number): [number, number] => [
    C + fx * (fwd + pose.lunge) + rx * (side + pose.sway),
    C + fy * (fwd + pose.lunge) + ry * (side + pose.sway),
  ];

  if (variant === 'crawl') {
    // 這っている。倒れた形のまま、腕だけを交互に前へ出す
    const [bx, by] = at(-1, 0);
    buf.ellipse(bx, by, 9, 5.5, a, p.coatDark);
    const [hx, hy] = at(7, 1);
    buf.circle(hx, hy, 3.6, p.hair);
    const [a1x, a1y] = at(5 + pose.swing, 6);
    const [a2x, a2y] = at(3 - pose.swing, -6);
    buf.oriented(a1x, a1y, 5, 1.6, a + 0.5, p.coat);
    buf.oriented(a2x, a2y, 5, 1.6, a - 0.6, p.coat);
    const [l1x, l1y] = at(-9, 3);
    const [l2x, l2y] = at(-9.5, -3);
    buf.oriented(l1x, l1y, 4.5, 1.8, a + 0.25, p.coatDark);
    buf.oriented(l2x, l2y, 4.5, 1.8, a - 0.3, p.coatDark);
    buf.outline(OUTLINE);
    buf.rimLight(0, -1, 1.2);
    buf.dropShadow(1, 1, 70);
    return;
  }

  if (variant === 'down' || variant === 'corpse') {
    // 倒れている：手足を投げ出した平たいシルエット
    const [bx, by] = at(-1, 0);
    buf.ellipse(bx, by, 9, 5.5, a, p.coatDark);
    const [hx, hy] = at(7.5, 1.5);
    buf.circle(hx, hy, 3.6, p.hair);
    // 腕
    const [a1x, a1y] = at(1, 8);
    const [a2x, a2y] = at(-2, -8);
    buf.oriented(a1x, a1y, 4.5, 1.6, a + 0.9, p.coat);
    buf.oriented(a2x, a2y, 4.5, 1.6, a - 1.2, p.coat);
    // 脚
    const [l1x, l1y] = at(-9, 3);
    const [l2x, l2y] = at(-9.5, -3);
    buf.oriented(l1x, l1y, 4.5, 1.8, a + 0.25, p.coatDark);
    buf.oriented(l2x, l2y, 4.5, 1.8, a - 0.3, p.coatDark);
    buf.outline(OUTLINE);
    buf.rimLight(0, -1, 1.2);
    buf.dropShadow(1, 1, 70);
    return;
  }

  // ---- 立ち姿 ----

  // 脚（胴の後ろから僅かに覗く）。歩くと前後に入れ替わる
  {
    const [x1, y1] = at(-6 + pose.swing, 3);
    const [x2, y2] = at(-6 - pose.swing, -3);
    buf.ellipse(x1, y1, 3, 2.2, a, p.coatDark);
    buf.ellipse(x2, y2, 3, 2.2, a, p.coatDark);
  }

  // 腕。ガード中は前で構える。近接の振りでは片腕が弧を描く
  const armFwd = (variant === 'guard' ? 6 : 5) + pose.reach;
  const armSide = variant === 'guard' ? 3.5 : 5.5;
  {
    // 振り腕（利き手側）。arc が 0 でなければ前方へ回り込む
    const swingFwd = armFwd + Math.cos(pose.arc) * (pose.arc !== 0 ? 4 : 0) + pose.swing;
    const swingSide = armSide + Math.sin(pose.arc) * (pose.arc !== 0 ? 5 : 0);
    const [x1, y1] = at(swingFwd, swingSide);
    const [x2, y2] = at(armFwd - 1 - pose.swing, -armSide);
    buf.oriented(x1, y1, 4, 1.7, a + (variant === 'guard' ? -0.35 : -0.2) + pose.arc * 0.6, p.coat);
    buf.oriented(x2, y2, 3.6, 1.7, a + (variant === 'guard' ? 0.4 : 0.25), p.coat);
  }

  // 胴。前後にやや長い楕円
  {
    const [x, y] = at(-0.5, 0);
    buf.ellipse(x, y, 6.2, 7.2, a, p.coat);
  }

  // 肩。歩くと前後に回り込む。真上から見て一番よく動く場所がここ
  {
    const [x1, y1] = at(1 + pose.swing * 0.8, 6);
    const [x2, y2] = at(1 - pose.swing * 0.8, -6);
    buf.circle(x1, y1, 3.4, p.coatLight);
    buf.circle(x2, y2, 3.4, p.coatLight);
  }

  // 襟・胸元
  {
    const [x, y] = at(3.5, 0);
    buf.ellipse(x, y, 2.6, 1.8, a, p.shirt);
  }

  // 頭と髪、そして被り物。
  // 上から見ると顔は見えないので、頭の造形が最大の識別要素になる。
  // 敵タイプごとに被り物を変えて、色に頼らず形だけで区別できるようにする。
  {
    const [x, y] = at(1.5, 0);
    buf.circle(x, y, 4.4, p.skin);
    arc(buf, x, y, 3.2, a + 0.75, a + Math.PI * 2 - 0.75, 1.9, p.hair);
    const [bx, by] = at(-1.6, 0);
    buf.circle(bx, by, 3.4, p.hair);

    switch (kind) {
      case 'heavy': {
        // 全頭ヘルメット。丸く塞がったシルエット
        buf.circle(x, y, 4.6, '#8f95a6');
        arc(buf, x, y, 3.6, a - 1.0, a + 1.0, 1.1, '#2b2e38');
        buf.circle(x, y, 2.0, '#a8aebe');
        break;
      }
      case 'shotgun': {
        // つば付きの帽子。前に短いつばが出る
        buf.circle(x, y, 4.2, '#513520');
        const [px, py] = at(5.2, 0);
        buf.oriented(px, py, 1.6, 3.4, a, '#3a2616');
        break;
      }
      case 'rifle': {
        // ニット帽。頭の上に丸い突起
        buf.circle(x, y, 4.2, '#2f3a26');
        const [tx, ty] = at(-0.5, 0);
        buf.circle(tx, ty, 1.6, '#4a5a3a');
        break;
      }
      case 'melee': {
        // バンダナ。後ろに尾が伸びる
        arc(buf, x, y, 3.6, a + 1.2, a + Math.PI * 2 - 1.2, 1.5, '#e04a3a');
        const [tx, ty] = at(-5.5, 1.5);
        buf.oriented(tx, ty, 2.4, 0.9, a + 0.35, '#e04a3a');
        break;
      }
      case 'smg': {
        // ヘッドセット。左右に丸い耳当て
        const [e1x, e1y] = at(0, 4.2);
        const [e2x, e2y] = at(0, -4.2);
        buf.circle(e1x, e1y, 1.5, '#1c2230');
        buf.circle(e2x, e2y, 1.5, '#1c2230');
        break;
      }
      case 'player': {
        // 長髪。上から見ると後ろへ広がる塊になる。
        // 敵は全員被り物なので、これだけでジョンだと分かる
        const [bx2, by2] = at(-3, 0);
        buf.ellipse(bx2, by2, 3.2, 4.4, a, p.hair);
        const [fx2, fy2] = at(3.4, -1);
        buf.circle(fx2, fy2, 1.1, shade(p.hair, 1.6));
        break;
      }
      case 'civilian': {
        // 被り物なし。市民は形で敵と区別する
        break;
      }
      default:
        break;
    }
  }

  // 重装敵の正面装甲
  if (p.armor) {
    const [x, y] = at(0, 0);
    arc(buf, x, y, 10.5, a - 1.25, a + 1.25, 2.1, p.armor);
    arc(buf, x, y, 10.5, a - 1.25, a + 1.25, 0.9, shade(p.armor, 1.3));
  }

  // 防弾スーツを構えている：前に張り出したコートの陰
  if (variant === 'guard') {
    const [x, y] = at(0, 0);
    arc(buf, x, y, 11.5, a - 1.05, a + 1.05, 2.4, p.coatDark);
    arc(buf, x, y, 12.2, a - 1.0, a + 1.0, 0.9, '#8fd0ff');
  }

  // 床が明るく高彩度なので、輪郭と落ち影は強めに入れる。
  // これが弱いと、赤い絨毯の上の赤系の敵などが床に溶ける
  buf.outline(OUTLINE);
  buf.rimLight(0, -1, 1.3);
  buf.rimLight(0, 1, 0.78);
  // 上端に暖色の縁光、下端に寒色の落ち。
  // 部屋の色が青でも赤でも、人物には必ず二色の陰影が乗る
  buf.rimTint(0, -1, WARM_RIM, 0.42);
  buf.rimTint(0, 1, COOL_RIM, 0.34);
  buf.dropShadow(1, 2, 120);
  buf.dropShadow(1, 2, 70);
}

const charCache = new Map<string, HTMLCanvasElement>();

export function charSprite(
  kind: CharKind,
  variant: CharVariant,
  dir: number,
  outfit = 'suit',
  frame = 0,
): HTMLCanvasElement {
  const f = frame % VARIANT_FRAMES[variant];
  const key = `${kind}|${variant}|${dir}|${outfit}|${f}`;
  const hit = charCache.get(key);
  if (hit) return hit;

  const buf = new PixelBuf(SPRITE, SPRITE);
  drawBody(buf, kind, variant, dirAngle(dir), outfit, f);
  const c = buf.toCanvas();
  charCache.set(key, c);
  return c;
}

/**
 * 武器の描画位置のずれ。
 *
 * 体は姿勢をスプライトに焼き込んであるが、武器は別のスプライトなので、
 * 同じずれを外から掛けてやらないと、体だけが反動で下がって銃が置き去りになる。
 */
export function weaponOffset(
  variant: CharVariant,
  frame: number,
  angle: number,
): [number, number] {
  const pose = poseOf(variant, frame % VARIANT_FRAMES[variant]);
  const fwd = pose.lunge + pose.reach;
  const side = pose.sway + Math.sin(pose.arc) * (pose.arc !== 0 ? 5 : 0);
  return [
    Math.cos(angle) * fwd - Math.sin(angle) * side,
    Math.sin(angle) * fwd + Math.cos(angle) * side,
  ];
}

/** 会話用に立っている人物のスプライト。誰であっても市民の体で描く */
export function actorSprite(who: string, dir: number): HTMLCanvasElement {
  if (who === 'daisy' || who === 'dog') return charSprite('dog', 'idle', dir);
  return charSprite('civilian', 'idle', dir, who);
}

// ---------------------------------------------------------------- 小物

let exitSpriteCache: HTMLCanvasElement | null = null;

/** 脱出地点のマーカー */
export function exitSprite(): HTMLCanvasElement {
  if (exitSpriteCache) return exitSpriteCache;
  const S = 40;
  const buf = new PixelBuf(S, S);
  const c = S / 2;
  for (let i = 0; i < 4; i++) {
    const r = 16 - i * 1;
    arc(buf, c, c, r, 0, Math.PI * 2, 0.6, i % 2 === 0 ? '#4affa0' : '#1c7a52');
  }
  // 中央の下向き矢印
  buf.oriented(c, c - 2, 5, 1.2, Math.PI / 2, '#4affa0');
  buf.line(c - 4, c + 1, c, c + 5, '#4affa0');
  buf.line(c + 4, c + 1, c, c + 5, '#4affa0');
  exitSpriteCache = buf.toCanvas();
  return exitSpriteCache;
}

let crossCache: HTMLCanvasElement | null = null;

/** 照準のレティクル */
export function reticleSprite(): HTMLCanvasElement {
  if (crossCache) return crossCache;
  const S = 13;
  const buf = new PixelBuf(S, S);
  const c = 6;
  const col = '#ffffff';
  for (let i = 2; i <= 5; i++) {
    buf.setHex(c + i, c, col);
    buf.setHex(c - i, c, col);
    buf.setHex(c, c + i, col);
    buf.setHex(c, c - i, col);
  }
  buf.setHex(c, c, col);
  crossCache = buf.toCanvas();
  return crossCache;
}

/** 生成済みスプライトを全部捨てる（テーマ切替時など） */
export function clearSpriteCache(): void {
  charCache.clear();
  weaponCache.clear();
  pickupCache.clear();
}

/** 金貨。踏むだけで拾えるので、床の上でよく目立つ必要がある */
let coinCache: HTMLCanvasElement | null = null;
export function coinSprite(): HTMLCanvasElement {
  if (coinCache) return coinCache;
  const S = 12;
  const buf = new PixelBuf(S, S);
  const c = S / 2;
  buf.circle(c, c, 4.2, '#a87a1e');
  buf.circle(c, c, 3.4, '#ffd24a');
  buf.circle(c - 0.8, c - 0.8, 1.6, '#fff0a8');
  buf.outline('#3a2a08');
  buf.dropShadow(1, 1, 90);
  coinCache = buf.toCanvas();
  return coinCache;
}

/** 話しかけられる相手の頭上に出す印 */
let talkCache: HTMLCanvasElement | null = null;
export function talkSprite(): HTMLCanvasElement {
  if (talkCache) return talkCache;
  const S = 12;
  const buf = new PixelBuf(S, S);
  buf.rect(1, 1, 10, 7, '#f4f0ff');
  buf.rect(3, 8, 3, 2, '#f4f0ff');
  buf.rect(3, 4, 2, 1, '#2a2438');
  buf.rect(6, 4, 2, 1, '#2a2438');
  buf.outline('#2a2438');
  talkCache = buf.toCanvas();
  return talkCache;
}

/** 起動時に全部焼いておく。初回描画のカクつきを避ける */
export function warmupSprites(): void {
  const kinds: CharKind[] = ['player', 'pistol', 'melee', 'shotgun', 'smg', 'heavy', 'rifle'];
  // 歩きと立ちは必ず出るので先に焼く。撃つ・殴る・リロードは
  // 初めてその行動が出た時に一度だけ焼かれる（1 枚 1ms 程度なので詰まらない）
  for (let d = 0; d < DIRS; d++) {
    for (const k of kinds) {
      for (let f = 0; f < VARIANT_FRAMES.idle; f++) charSprite(k, 'idle', d, 'suit', f);
      for (let f = 0; f < VARIANT_FRAMES.walk; f++) charSprite(k, 'walk', d, 'suit', f);
      charSprite(k, 'down', d);
      charSprite(k, 'corpse', d);
    }
    charSprite('player', 'guard', d);
    charSprite('dog', 'idle', d);
    charSprite('civilian', 'idle', d);
    charSprite('civilian', 'corpse', d);
    for (const id of [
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
    ]) {
      if (getWeapon(id).category === 'fists') continue;
      weaponSprite(id, d);
      pickupSprite(id, d);
    }
  }
  exitSprite();
  reticleSprite();
  coinSprite();
  talkSprite();
}
