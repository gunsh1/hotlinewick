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
import type { EnemyType } from '../world/types';
import { PixelBuf, shade } from './pixel';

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

export type CharKind = 'player' | EnemyType;

const PALETTES: Record<CharKind, Pal> = {
  // プレイヤーは黒スーツだが、暗い床に埋もれては困る。
  // 肩と襟だけ明度を上げて、シルエットの上端が必ず読めるようにする
  player: {
    coat: '#2f2c52',
    coatDark: '#16152e',
    coatLight: '#4d4889',
    shirt: '#f2efff',
    skin: '#d09a72',
    hair: '#1d1512',
  },
  pistol: {
    coat: '#6c7186',
    coatDark: '#454a5c',
    coatLight: '#9aa0b8',
    shirt: '#c3c9da',
    skin: '#c98d6a',
    hair: '#2a2118',
  },
  melee: {
    coat: '#b0453a',
    coatDark: '#71271f',
    coatLight: '#e07a63',
    shirt: '#f0cfc2',
    skin: '#c98d6a',
    hair: '#241612',
  },
  shotgun: {
    coat: '#9a6a38',
    coatDark: '#63431f',
    coatLight: '#d09a58',
    shirt: '#e6d0ac',
    skin: '#c98d6a',
    hair: '#2c1f10',
  },
  smg: {
    coat: '#46689e',
    coatDark: '#2b4269',
    coatLight: '#6f96cf',
    shirt: '#c2d6f0',
    skin: '#c98d6a',
    hair: '#1a1c2a',
  },
  heavy: {
    coat: '#4a4a55',
    coatDark: '#2c2c34',
    coatLight: '#6e6e7d',
    shirt: '#9aa0b0',
    skin: '#bf8560',
    hair: '#181818',
    armor: '#a2a8ba',
  },
  rifle: {
    coat: '#55764a',
    coatDark: '#35492c',
    coatLight: '#7ea36c',
    shirt: '#cfe0bf',
    skin: '#c98d6a',
    hair: '#20241a',
  },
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

export type CharVariant = 'idle' | 'guard' | 'down' | 'corpse';

function drawBody(buf: PixelBuf, kind: CharKind, variant: CharVariant, a: number): void {
  const p = PALETTES[kind];
  const fx = Math.cos(a);
  const fy = Math.sin(a);
  const rx = -fy;
  const ry = fx;

  const at = (fwd: number, side: number): [number, number] => [
    C + fx * fwd + rx * side,
    C + fy * fwd + ry * side,
  ];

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

  // 脚（胴の後ろから僅かに覗く）
  {
    const [x1, y1] = at(-6, 3);
    const [x2, y2] = at(-6, -3);
    buf.ellipse(x1, y1, 3, 2.2, a, p.coatDark);
    buf.ellipse(x2, y2, 3, 2.2, a, p.coatDark);
  }

  // 腕。ガード中は前で構える
  const armFwd = variant === 'guard' ? 6 : 5;
  const armSide = variant === 'guard' ? 3.5 : 5.5;
  {
    const [x1, y1] = at(armFwd, armSide);
    const [x2, y2] = at(armFwd - 1, -armSide);
    buf.oriented(x1, y1, 4, 1.7, a + (variant === 'guard' ? -0.35 : -0.2), p.coat);
    buf.oriented(x2, y2, 3.6, 1.7, a + (variant === 'guard' ? 0.4 : 0.25), p.coat);
  }

  // 胴。前後にやや長い楕円
  {
    const [x, y] = at(-0.5, 0);
    buf.ellipse(x, y, 6.2, 7.2, a, p.coat);
  }

  // 肩
  {
    const [x1, y1] = at(1, 6);
    const [x2, y2] = at(1, -6);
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
        // 撫でつけた髪。前髪の分け目を 1px 入れる
        const [fx2, fy2] = at(3.4, -1);
        buf.circle(fx2, fy2, 1.1, shade(p.hair, 1.6));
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

export function charSprite(kind: CharKind, variant: CharVariant, dir: number): HTMLCanvasElement {
  const key = `${kind}|${variant}|${dir}`;
  const hit = charCache.get(key);
  if (hit) return hit;

  const buf = new PixelBuf(SPRITE, SPRITE);
  drawBody(buf, kind, variant, dirAngle(dir));
  const c = buf.toCanvas();
  charCache.set(key, c);
  return c;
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

/** 起動時に全部焼いておく。初回描画のカクつきを避ける */
export function warmupSprites(): void {
  const kinds: CharKind[] = ['player', 'pistol', 'melee', 'shotgun', 'smg', 'heavy', 'rifle'];
  for (let d = 0; d < DIRS; d++) {
    for (const k of kinds) {
      charSprite(k, 'idle', d);
      charSprite(k, 'down', d);
    }
    charSprite('player', 'guard', d);
    for (const id of ['fists', 'pistol', 'silenced', 'smg', 'shotgun', 'rifle', 'knife', 'bat']) {
      if (getWeapon(id).category === 'fists') continue;
      weaponSprite(id, d);
      pickupSprite(id, d);
    }
  }
  exitSprite();
  reticleSprite();
}
