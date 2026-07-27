/**
 * 床・壁・家具のドット模様。
 * テーマごとに床の模様そのものを変えることで、
 * 照明の色だけに頼らず「場所が違う」ことを伝える（企画書 8 章）。
 */

import type { Theme, ThemeId } from '../levels/schema';
import { mix, noise2, PixelBuf, shade } from './pixel';

const TILE = 32;
const WALL_TILE = 16;

const floorCache = new Map<ThemeId, CanvasPattern | null>();
const wallCache = new Map<ThemeId, CanvasPattern | null>();

function makePattern(buf: PixelBuf, ctx: CanvasRenderingContext2D): CanvasPattern | null {
  return ctx.createPattern(buf.toCanvas(), 'repeat');
}

/**
 * 床。
 *
 * ここは画面の大半を占めるので、模様を強くすると
 * その上に乗る敵や武器の視認性を直接殺す。
 * 「近くで見ると模様がある」程度のコントラストに留め、
 * 場所の印象は照明の色と、まばらに置くアクセントで作る。
 */
function buildFloor(theme: Theme): PixelBuf {
  const b = new PixelBuf(TILE, TILE);
  const base = theme.floor;
  const lite = shade(base, 1.09);
  const dark = shade(base, 0.9);
  const seam = shade(base, 0.74);

  switch (theme.id) {
    case 'nightclub': {
      // ダンスフロアの市松。差はごく浅く
      for (let y = 0; y < TILE; y++) {
        for (let x = 0; x < TILE; x++) {
          const cell = (Math.floor(x / 16) + Math.floor(y / 16)) % 2 === 0;
          b.setHex(x, y, cell ? base : dark);
        }
      }
      // 目地は暗い線で。アクセント色の線を引くと画面が方眼紙になる
      for (let i = 0; i < TILE; i++) {
        b.setHex(i, 0, seam);
        b.setHex(0, i, seam);
      }
      // ごく稀に光るパネル
      for (let y = 0; y < TILE; y++) {
        for (let x = 0; x < TILE; x++) {
          if (noise2(x, y, 7) > 0.975) b.setHex(x, y, mix(base, theme.accent, 0.35));
        }
      }
      break;
    }
    case 'underground': {
      // コンクリート。ざらつきと排水溝
      for (let y = 0; y < TILE; y++) {
        for (let x = 0; x < TILE; x++) {
          const n = noise2(x, y, 3);
          b.setHex(x, y, n > 0.86 ? lite : n < 0.12 ? dark : base);
        }
      }
      for (let x = 0; x < TILE; x++) b.setHex(x, 16, seam);
      for (let x = 1; x < TILE; x += 5) b.setHex(x, 16, shade(base, 0.62));
      break;
    }
    case 'museum':
    default: {
      // 大理石。目地と細い筋
      for (let y = 0; y < TILE; y++) {
        for (let x = 0; x < TILE; x++) {
          b.setHex(x, y, noise2(x >> 1, y >> 1, 11) > 0.9 ? lite : base);
        }
      }
      for (let i = 0; i < TILE; i++) {
        b.setHex(i, 0, seam);
        b.setHex(0, i, seam);
      }
      // 石目の筋
      for (let i = 4; i < 18; i++) b.setHex((i * 3 + 6) % TILE, i, lite);
      break;
    }
  }
  return b;
}

function buildWall(theme: Theme): PixelBuf {
  const b = new PixelBuf(WALL_TILE, WALL_TILE);
  const base = theme.wall;
  const lite = shade(base, 1.16);
  const dark = shade(base, 0.78);

  // 壁は「塊」として読めることが最優先。模様は質感を示す程度に留め、
  // 縞のような規則的で強い模様は使わない（縞は形の把握を邪魔する）。
  switch (theme.id) {
    case 'nightclub': {
      for (let y = 0; y < WALL_TILE; y++) {
        for (let x = 0; x < WALL_TILE; x++) {
          const n = noise2(x, y, 21);
          b.setHex(x, y, n > 0.9 ? lite : n < 0.1 ? dark : base);
        }
      }
      // 縦のパネル継ぎ目を控えめに
      for (let y = 0; y < WALL_TILE; y++) b.setHex(0, y, dark);
      break;
    }
    case 'underground': {
      // コンクリートブロックの目地
      for (let y = 0; y < WALL_TILE; y++) {
        for (let x = 0; x < WALL_TILE; x++) {
          b.setHex(x, y, noise2(x, y, 21) > 0.88 ? lite : base);
        }
      }
      for (let x = 0; x < WALL_TILE; x++) b.setHex(x, 8, dark);
      for (let y = 0; y < 8; y++) b.setHex(0, y, dark);
      for (let y = 8; y < WALL_TILE; y++) b.setHex(8, y, dark);
      break;
    }
    case 'museum':
    default: {
      for (let y = 0; y < WALL_TILE; y++) {
        for (let x = 0; x < WALL_TILE; x++) {
          b.setHex(x, y, noise2(x >> 1, y >> 1, 31) > 0.92 ? lite : base);
        }
      }
      for (let x = 0; x < WALL_TILE; x++) b.setHex(x, 0, dark);
      break;
    }
  }
  return b;
}

export function floorPattern(ctx: CanvasRenderingContext2D, theme: Theme): CanvasPattern | null {
  if (floorCache.has(theme.id)) return floorCache.get(theme.id)!;
  const p = makePattern(buildFloor(theme), ctx);
  floorCache.set(theme.id, p);
  return p;
}

export function wallPattern(ctx: CanvasRenderingContext2D, theme: Theme): CanvasPattern | null {
  if (wallCache.has(theme.id)) return wallCache.get(theme.id)!;
  const p = makePattern(buildWall(theme), ctx);
  wallCache.set(theme.id, p);
  return p;
}

// ---------------------------------------------------------------- 家具

const FURN_COLORS: Record<string, [string, string]> = {
  table: ['#7a5c38', '#4e3a22'],
  sofa: ['#5a3f6e', '#382544'],
  crate: ['#8a6a3e', '#573f22'],
  plant: ['#3c6a42', '#223f27'],
  counter: ['#5e4c72', '#3a2f48'],
};

const furnCache = new Map<string, HTMLCanvasElement>();

/** 家具を実寸のドット絵として焼く。種類ごとに模様を変える */
export function furnitureSprite(kind: string, w: number, h: number): HTMLCanvasElement {
  const key = `${kind}|${w}x${h}`;
  const hit = furnCache.get(key);
  if (hit) return hit;

  const [top, side] = FURN_COLORS[kind] ?? FURN_COLORS.crate;
  const b = new PixelBuf(Math.max(1, w), Math.max(1, h));

  b.rect(0, 0, w, h, top);

  switch (kind) {
    case 'crate':
      // 木箱の対角補強
      b.line(1, 1, w - 2, h - 2, shade(top, 1.2));
      b.line(w - 2, 1, 1, h - 2, shade(top, 1.2));
      b.rect(0, 0, w, 1, shade(top, 1.3));
      break;
    case 'table':
      b.rect(2, 2, Math.max(1, w - 4), Math.max(1, h - 4), shade(top, 1.15));
      break;
    case 'sofa': {
      // 背もたれと、クッションの切れ目を 2〜3 本だけ
      b.rect(0, 0, w, Math.max(2, Math.floor(h * 0.35)), shade(top, 1.25));
      const seatY = Math.floor(h * 0.42);
      const cushions = Math.max(2, Math.round(w / 34));
      for (let i = 1; i < cushions; i++) {
        b.rect(Math.round((w * i) / cushions), seatY, 1, Math.max(1, h - seatY - 1), side);
      }
      break;
    }
    case 'plant':
      b.rect(0, 0, w, h, side);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (noise2(x, y, 5) > 0.45) b.setHex(x, y, top);
          if (noise2(x, y, 9) > 0.9) b.setHex(x, y, shade(top, 1.4));
        }
      }
      break;
    case 'counter':
    default:
      // 天板と、縁の見切りだけ。細かい縦線は入れない
      b.rect(0, 0, w, Math.max(1, Math.floor(h * 0.3)), shade(top, 1.3));
      b.rect(0, Math.max(1, Math.floor(h * 0.3)), w, 1, side);
      for (let x = 0; x < w; x += 24) b.rect(x, 0, 1, h, side);
      break;
  }

  // 縁取りと影
  b.rimLight(0, -1, 1.25);
  b.rimLight(0, 1, 0.7);
  for (let x = 0; x < w; x++) {
    b.setHex(x, h - 1, side);
  }

  const c = b.toCanvas();
  furnCache.set(key, c);
  return c;
}

/** ドアの板目 */
const doorCache = new Map<string, HTMLCanvasElement>();
export function doorSprite(len: number, thick: number, horizontal: boolean): HTMLCanvasElement {
  const key = `${len}|${thick}|${horizontal}`;
  const hit = doorCache.get(key);
  if (hit) return hit;

  const w = horizontal ? len : thick;
  const h = horizontal ? thick : len;
  const b = new PixelBuf(Math.max(1, w), Math.max(1, h));
  const wood = '#7a5230';
  b.rect(0, 0, w, h, wood);
  // 板目
  const step = 5;
  if (horizontal) {
    for (let x = 0; x < w; x += step) b.rect(x, 0, 1, h, shade(wood, 0.75));
  } else {
    for (let y = 0; y < h; y += step) b.rect(0, y, w, 1, shade(wood, 0.75));
  }
  // ノブ
  if (horizontal) b.rect(w - 4, Math.floor(h / 2) - 1, 2, 2, '#e0c060');
  else b.rect(Math.floor(w / 2) - 1, h - 4, 2, 2, '#e0c060');

  b.outline('#2a1a0e');
  b.rimLight(0, -1, 1.2);

  const c = b.toCanvas();
  doorCache.set(key, c);
  return c;
}

export function clearTileCache(): void {
  floorCache.clear();
  wallCache.clear();
  furnCache.clear();
  doorCache.clear();
}
