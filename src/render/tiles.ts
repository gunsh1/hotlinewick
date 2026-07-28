/**
 * 床・壁・家具のドット模様。
 *
 * この見た目の中核は「部屋ごとに床の色と柄が違う」こと。
 * 暗さで場所を分けるのではなく、床の色そのもので分ける。
 * だから床は明るく高彩度に塗り、影は一切落とさない。
 *
 * その上に乗る敵と武器の視認性は、キャラクター側の
 * 1px の暗い輪郭と落ち影で確保している（spritegen.ts）。
 */

import type { FloorStyle, FurnitureKind, Theme, ThemeId } from '../levels/schema';
import { mix, noise2, PixelBuf, shade } from './pixel';

// ---------------------------------------------------------------- 床の柄

const patternCache = new Map<string, CanvasPattern | null>();

/** 柄ごとのタイルの一辺 */
function tileSize(style: FloorStyle): number {
  switch (style) {
    case 'stripesH':
    case 'stripesV':
      return 24;
    case 'checker':
      return 32;
    case 'tile':
      return 24;
    case 'wood':
      return 48;
    case 'marble':
      return 40;
    case 'concrete':
      return 32;
    case 'carpet':
      return 16;
    case 'stone':
      return 48;
    case 'grate':
      return 16;
    case 'water':
      return 32;
    case 'rug':
      return 64;
    default:
      return 16;
  }
}

function buildFloorTile(style: FloorStyle, a: string, b: string): PixelBuf {
  const S = tileSize(style);
  const buf = new PixelBuf(S, S);
  const lite = shade(a, 1.1);
  const seam = shade(a, 0.72);

  switch (style) {
    case 'stripesH': {
      // 横縞。参考画像の赤い絨毯・青い絨毯がこれ
      for (let y = 0; y < S; y++) {
        const on = Math.floor(y / (S / 2)) % 2 === 0;
        for (let x = 0; x < S; x++) buf.setHex(x, y, on ? a : b);
      }
      break;
    }
    case 'stripesV': {
      for (let x = 0; x < S; x++) {
        const on = Math.floor(x / (S / 2)) % 2 === 0;
        for (let y = 0; y < S; y++) buf.setHex(x, y, on ? a : b);
      }
      break;
    }
    case 'checker': {
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const on = (Math.floor(x / (S / 2)) + Math.floor(y / (S / 2))) % 2 === 0;
          buf.setHex(x, y, on ? a : b);
        }
      }
      break;
    }
    case 'tile': {
      buf.rect(0, 0, S, S, a);
      for (let i = 0; i < S; i++) {
        buf.setHex(i, 0, b);
        buf.setHex(0, i, b);
      }
      break;
    }
    case 'wood': {
      // 板張り。板は細長くないと「レンガ」に見えてしまうので、
      // 木口の継ぎ目はタイルにつき 1 本だけ、行ごとに互い違いに置く
      const PLANK = 12;
      for (let y = 0; y < S; y++) {
        const plank = Math.floor(y / PLANK);
        const base = plank % 2 === 0 ? a : mix(a, b, 0.4);
        for (let x = 0; x < S; x++) {
          buf.setHex(x, y, noise2(x >> 2, plank, 13) > 0.82 ? lite : base);
        }
      }
      for (let y = 0; y < S; y += PLANK) {
        for (let x = 0; x < S; x++) buf.setHex(x, y, seam);
      }
      for (let row = 0; row * PLANK < S; row++) {
        const x = row % 2 === 0 ? 4 : Math.floor(S / 2) + 4;
        for (let k = 1; k < PLANK; k++) buf.setHex(x, row * PLANK + k, seam);
      }
      break;
    }
    case 'marble': {
      buf.rect(0, 0, S, S, a);
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          if (noise2(x >> 1, y >> 1, 17) > 0.9) buf.setHex(x, y, lite);
        }
      }
      // 石目の筋
      for (let i = 0; i < S; i++) {
        buf.setHex((i * 3 + 5) % S, i, mix(a, b, 0.6));
        if (i % 3 === 0) buf.setHex((i * 5 + 19) % S, i, mix(a, b, 0.35));
      }
      // 目地
      for (let i = 0; i < S; i++) {
        buf.setHex(i, 0, b);
        buf.setHex(0, i, b);
      }
      break;
    }
    case 'concrete': {
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const n = noise2(x, y, 3);
          buf.setHex(x, y, n > 0.86 ? lite : n < 0.12 ? b : a);
        }
      }
      for (let x = 0; x < S; x++) buf.setHex(x, S / 2, seam);
      break;
    }
    case 'carpet': {
      // 細かい毛足。ざらつきだけ
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const n = noise2(x, y, 29);
          buf.setHex(x, y, n > 0.7 ? b : n > 0.35 ? a : lite);
        }
      }
      break;
    }
    case 'stone': {
      // 教会の石畳。大きさの揃わない石を目地で区切る
      buf.rect(0, 0, S, S, a);
      const cuts = [0, 18, 30, S];
      for (let ry = 0; ry < cuts.length - 1; ry++) {
        const off = ry % 2 === 0 ? 0 : 14;
        for (let x = 0; x < S; x++) {
          for (let y = cuts[ry]; y < cuts[ry + 1]; y++) {
            const n = noise2((x + off) >> 2, y >> 2, 61);
            buf.setHex(x, y, n > 0.8 ? lite : n < 0.2 ? mix(a, b, 0.5) : a);
          }
        }
        for (let x = 0; x < S; x++) buf.setHex(x, cuts[ry], b);
        for (let k = 0; k < cuts[ry + 1] - cuts[ry]; k++) {
          buf.setHex((off + 8) % S, cuts[ry] + k, b);
          buf.setHex((off + 34) % S, cuts[ry] + k, b);
        }
      }
      break;
    }

    case 'grate': {
      // 倉庫と埠頭の金属グレーチング。細かい格子
      buf.rect(0, 0, S, S, a);
      for (let i = 0; i < S; i += 4) {
        for (let y = 0; y < S; y++) buf.setHex(i, y, b);
      }
      for (let y = 0; y < S; y += 8) {
        for (let x = 0; x < S; x++) buf.setHex(x, y, lite);
      }
      break;
    }

    case 'water': {
      // 浴場の湯と、埠頭の水たまり。横に流れる筋だけで水面に見える
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const n = noise2(x >> 1, y, 71);
          buf.setHex(x, y, n > 0.72 ? lite : n < 0.25 ? b : a);
        }
      }
      for (let i = 0; i < 4; i++) {
        const y = (i * 9 + 3) % S;
        for (let x = 0; x < S; x++) {
          if (((x + i * 5) >> 2) % 3 === 0) buf.setHex(x, y, shade(a, 1.5));
        }
      }
      break;
    }

    case 'rug': {
      // コンチネンタルの絨毯。縁飾りのある大きな一枚
      buf.rect(0, 0, S, S, a);
      const border = mix(a, b, 0.75);
      for (let i = 0; i < S; i++) {
        buf.setHex(i, 0, border);
        buf.setHex(i, 1, border);
        buf.setHex(i, S - 1, border);
        buf.setHex(i, S - 2, border);
        buf.setHex(0, i, border);
        buf.setHex(1, i, border);
        buf.setHex(S - 1, i, border);
        buf.setHex(S - 2, i, border);
      }
      // 中央の菱形
      const c = S / 2;
      for (let d = 0; d < 14; d++) {
        buf.setHex(c + d, c, lite);
        buf.setHex(c - d, c, lite);
        buf.setHex(c, c + d, lite);
        buf.setHex(c, c - d, lite);
      }
      for (let d = 0; d < 10; d++) {
        buf.setHex(c + d, c + (10 - d), border);
        buf.setHex(c - d, c + (10 - d), border);
        buf.setHex(c + d, c - (10 - d), border);
        buf.setHex(c - d, c - (10 - d), border);
      }
      break;
    }

    case 'plain':
    default: {
      buf.rect(0, 0, S, S, a);
      break;
    }
  }
  return buf;
}

export function floorPattern(
  ctx: CanvasRenderingContext2D,
  style: FloorStyle,
  a: string,
  b: string,
): CanvasPattern | null {
  const key = `${style}|${a}|${b}`;
  if (patternCache.has(key)) return patternCache.get(key)!;
  const p = ctx.createPattern(buildFloorTile(style, a, b).toCanvas(), 'repeat');
  patternCache.set(key, p);
  return p;
}

// ---------------------------------------------------------------- 建物の外側

const voidCache = new Map<ThemeId, CanvasPattern | null>();

/** 壁の向こう側。参考画像の暗いレンガにあたる */
export function voidPattern(ctx: CanvasRenderingContext2D, theme: Theme): CanvasPattern | null {
  if (voidCache.has(theme.id)) return voidCache.get(theme.id)!;

  const S = 32;
  const b = new PixelBuf(S, S);
  const base = theme.void;
  const lite = shade(base, 1.35);
  const dark = shade(base, 0.6);

  b.rect(0, 0, S, S, base);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      if (noise2(x, y, 41) > 0.88) b.setHex(x, y, lite);
    }
  }
  // レンガの目地。段ごとに半分ずらす
  const BH = 8;
  const BW = 16;
  for (let row = 0; row < S / BH; row++) {
    const y = row * BH;
    for (let x = 0; x < S; x++) b.setHex(x, y, dark);
    const off = row % 2 === 0 ? 0 : BW / 2;
    for (let k = 0; k < BH; k++) {
      b.setHex((off + 0) % S, y + k, dark);
      b.setHex((off + BW) % S, y + k, dark);
    }
  }

  const p = ctx.createPattern(b.toCanvas(), 'repeat');
  voidCache.set(theme.id, p);
  return p;
}

// ---------------------------------------------------------------- 壁

const wallCache = new Map<string, HTMLCanvasElement>();

/**
 * 壁は「明るいクリーム色の帯 + 暗い縁 + 一定間隔の継ぎ目」で描く。
 * 参考画像の壁がこの構造で、暗い背景の中で建物の間取りが
 * 白い線画のように浮かび上がる。
 */
export function wallSprite(theme: Theme, w: number, h: number): HTMLCanvasElement {
  const key = `${theme.id}|${w}x${h}`;
  const hit = wallCache.get(key);
  if (hit) return hit;

  const b = new PixelBuf(Math.max(1, w), Math.max(1, h));
  const face = theme.wall;
  const edge = theme.wallEdge;
  const shadeC = shade(face, 0.82);

  b.rect(0, 0, w, h, face);

  // 継ぎ目。長い方向に一定間隔
  const horizontal = w >= h;
  const step = 20;
  if (horizontal) {
    for (let x = step; x < w; x += step) b.rect(x, 1, 1, Math.max(1, h - 2), shadeC);
  } else {
    for (let y = step; y < h; y += step) b.rect(1, y, Math.max(1, w - 2), 1, shadeC);
  }

  // 縁取り
  for (let x = 0; x < w; x++) {
    b.setHex(x, 0, edge);
    b.setHex(x, h - 1, edge);
  }
  for (let y = 0; y < h; y++) {
    b.setHex(0, y, edge);
    b.setHex(w - 1, y, edge);
  }
  // 上端を明るく、下端を少し落として厚みを出す
  for (let x = 1; x < w - 1; x++) {
    b.setHex(x, 1, shade(face, 1.12));
    if (h > 3) b.setHex(x, h - 2, shadeC);
  }

  const c = b.toCanvas();
  wallCache.set(key, c);
  return c;
}

// ---------------------------------------------------------------- 家具

interface FurnStyle {
  top: string;
  side: string;
  detail: string;
}

/**
 * 家具は総じて暗く作る。
 * 床が明るく高彩度なので、家具まで明るいと床に溶けて
 * 「そこに物がある」ことが読めない。暗い塊 + 明るい天面という
 * 対比にすると、明るい床のどこに置いても形が立つ。
 */
const FURN: Record<FurnitureKind, FurnStyle> = {
  table: { top: '#4a3320', side: '#2a1c11', detail: '#8a6238' },
  sofa: { top: '#2b2f3e', side: '#171923', detail: '#454b63' },
  crate: { top: '#5a4222', side: '#332512', detail: '#8a6a3a' },
  plant: { top: '#1f5a2c', side: '#12361a', detail: '#3f9a4c' },
  counter: { top: '#332f3e', side: '#1c1a24', detail: '#5a5470' },
  bed: { top: '#3a3742', side: '#1f1d25', detail: '#d8d2c4' },
  tv: { top: '#1b1b22', side: '#0a0a0e', detail: '#3aa8c8' },
  desk: { top: '#3e2c1a', side: '#22170d', detail: '#7a5c34' },
  bar: { top: '#402613', side: '#231409', detail: '#b0862e' },
  pedestal: { top: '#3c3a34', side: '#212019', detail: '#c8a044' },
  // ---- 物語のために追加した分 ----
  bath: { top: '#1c4a5c', side: '#123240', detail: '#7fd8f0' },
  pew: { top: '#3a2a18', side: '#1f160c', detail: '#6a4c2c' },
  altar: { top: '#4a463a', side: '#28251d', detail: '#e0c060' },
  car: { top: '#1e2028', side: '#0c0e12', detail: '#8a1a24' },
  piano: { top: '#141218', side: '#08070a', detail: '#e8e4dc' },
  safe: { top: '#2a2c34', side: '#141519', detail: '#c0a040' },
  locker: { top: '#2c3640', side: '#161c22', detail: '#5c6c78' },
  gurney: { top: '#8a9098', side: '#4a5058', detail: '#e8eef0' },
  shelf: { top: '#33281c', side: '#1a1410', detail: '#8a7050' },
  fireplace: { top: '#2a2622', side: '#141210', detail: '#ff7a2a' },
};

const furnCache = new Map<string, HTMLCanvasElement>();

/** 家具を実寸のドット絵として焼く。種類ごとに造形を変える */
export function furnitureSprite(kind: FurnitureKind, w: number, h: number): HTMLCanvasElement {
  const key = `${kind}|${w}x${h}`;
  const hit = furnCache.get(key);
  if (hit) return hit;

  const st = FURN[kind] ?? FURN.crate;
  const b = new PixelBuf(Math.max(1, w), Math.max(1, h));
  b.rect(0, 0, w, h, st.top);

  switch (kind) {
    case 'crate':
      b.line(1, 1, w - 2, h - 2, st.detail);
      b.line(w - 2, 1, 1, h - 2, st.detail);
      b.rect(2, 2, w - 4, 1, st.detail);
      break;

    case 'table':
      b.rect(3, 3, Math.max(1, w - 6), Math.max(1, h - 6), shade(st.top, 1.12));
      // 天板の上の小物
      b.rect(Math.floor(w / 2) - 3, Math.floor(h / 2) - 3, 6, 6, st.detail);
      break;

    case 'desk':
      b.rect(2, 2, Math.max(1, w - 4), Math.max(1, h - 4), shade(st.top, 1.1));
      // 書類とランプ
      b.rect(4, 4, 10, 7, '#e8e4d8');
      b.rect(5, 5, 8, 1, '#9a968c');
      b.rect(5, 7, 8, 1, '#9a968c');
      b.rect(w - 9, 4, 5, 5, st.detail);
      break;

    case 'sofa': {
      // 背もたれ、肘掛け、クッションの切れ目
      const back = Math.max(3, Math.floor(h * 0.34));
      b.rect(0, 0, w, back, st.detail);
      b.rect(0, 0, 5, h, st.detail);
      b.rect(w - 5, 0, 5, h, st.detail);
      const cushions = Math.max(2, Math.round(w / 40));
      for (let i = 1; i < cushions; i++) {
        b.rect(Math.round((w * i) / cushions), back + 2, 1, Math.max(1, h - back - 4), st.side);
      }
      break;
    }

    case 'bed': {
      // 枕と掛け布団
      b.rect(0, 0, w, h, st.top);
      const pillow = Math.max(4, Math.floor(h * 0.22));
      b.rect(3, 3, Math.max(1, w - 6), pillow, '#f4f2ea');
      b.rect(2, pillow + 6, Math.max(1, w - 4), Math.max(1, h - pillow - 9), st.detail);
      b.rect(2, pillow + 6, Math.max(1, w - 4), 2, shade(st.detail, 1.25));
      break;
    }

    case 'tv':
      b.rect(0, 0, w, h, st.side);
      b.rect(2, 2, Math.max(1, w - 4), Math.max(1, h - 4), st.top);
      b.rect(4, 4, Math.max(1, w - 8), Math.max(1, h - 8), st.detail);
      // 走査線
      for (let y = 5; y < h - 4; y += 3) b.rect(4, y, Math.max(1, w - 8), 1, shade(st.detail, 0.7));
      break;

    case 'plant':
      b.rect(0, 0, w, h, st.side);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const n = noise2(x, y, 5);
          if (n > 0.42) b.setHex(x, y, st.top);
          if (n > 0.88) b.setHex(x, y, st.detail);
        }
      }
      break;

    case 'bar':
      b.rect(0, 0, w, Math.max(2, Math.floor(h * 0.32)), st.detail);
      b.rect(0, Math.max(2, Math.floor(h * 0.32)), w, 1, st.side);
      // ボトルを並べる
      for (let x = 4; x < w - 3; x += 7) {
        b.rect(x, Math.floor(h * 0.5), 3, Math.max(2, Math.floor(h * 0.35)), noise2(x, 0, 7) > 0.5 ? '#4fbf62' : '#c8433f');
      }
      break;

    case 'pedestal':
      b.rect(0, 0, w, h, st.side);
      b.rect(2, 2, Math.max(1, w - 4), Math.max(1, h - 4), st.top);
      b.rect(Math.floor(w / 2) - 3, Math.floor(h / 2) - 3, 6, 6, st.detail);
      break;

    case 'bath': {
      // 湯船。縁だけタイルで、中は湯
      b.rect(0, 0, w, h, st.side);
      b.rect(3, 3, Math.max(1, w - 6), Math.max(1, h - 6), st.top);
      for (let y = 4; y < h - 4; y += 5) {
        for (let x = 4; x < w - 4; x++) {
          if (((x + y) >> 1) % 4 === 0) b.setHex(x, y, st.detail);
        }
      }
      break;
    }

    case 'pew': {
      // 長椅子。背もたれと座面
      b.rect(0, 0, w, h, st.side);
      b.rect(0, 0, w, Math.max(2, Math.floor(h * 0.4)), st.detail);
      b.rect(0, Math.max(2, Math.floor(h * 0.4)), w, 1, st.side);
      b.rect(1, Math.max(3, Math.floor(h * 0.45)), Math.max(1, w - 2), Math.max(1, h - Math.floor(h * 0.45) - 2), st.top);
      break;
    }

    case 'altar': {
      b.rect(0, 0, w, h, st.side);
      b.rect(2, 2, Math.max(1, w - 4), Math.max(1, h - 4), st.top);
      // 燭台を左右に
      b.rect(4, Math.floor(h / 2) - 2, 3, 5, st.detail);
      b.rect(w - 7, Math.floor(h / 2) - 2, 3, 5, st.detail);
      b.rect(Math.floor(w / 2) - 1, 3, 3, Math.max(1, h - 6), st.detail);
      b.rect(Math.floor(w / 2) - 4, Math.floor(h / 2) - 1, 9, 3, st.detail);
      break;
    }

    case 'car': {
      // 上から見た車。屋根・窓・ボンネット
      b.rect(0, 0, w, h, st.side);
      const long = w >= h;
      const inset = 3;
      b.rect(inset, inset, Math.max(1, w - inset * 2), Math.max(1, h - inset * 2), st.top);
      if (long) {
        b.rect(Math.floor(w * 0.32), 5, Math.floor(w * 0.36), Math.max(1, h - 10), '#3a4a5e');
        b.rect(2, Math.floor(h / 2) - 2, 2, 5, st.detail);
        b.rect(w - 4, Math.floor(h / 2) - 2, 2, 5, st.detail);
      } else {
        b.rect(5, Math.floor(h * 0.32), Math.max(1, w - 10), Math.floor(h * 0.36), '#3a4a5e');
        b.rect(Math.floor(w / 2) - 2, 2, 5, 2, st.detail);
        b.rect(Math.floor(w / 2) - 2, h - 4, 5, 2, st.detail);
      }
      break;
    }

    case 'piano': {
      b.rect(0, 0, w, h, st.top);
      b.rect(2, 2, Math.max(1, w - 4), Math.max(1, h - 4), st.side);
      // 鍵盤
      const kb = Math.max(3, Math.floor(h * 0.3));
      b.rect(3, h - kb - 2, Math.max(1, w - 6), kb, st.detail);
      for (let x = 4; x < w - 4; x += 3) b.rect(x, h - kb - 2, 1, kb, '#181418');
      break;
    }

    case 'safe': {
      b.rect(0, 0, w, h, st.side);
      b.rect(2, 2, Math.max(1, w - 4), Math.max(1, h - 4), st.top);
      const cx = Math.floor(w / 2);
      const cy = Math.floor(h / 2);
      b.circle(cx, cy, Math.min(w, h) * 0.22, st.detail);
      b.circle(cx, cy, Math.min(w, h) * 0.12, st.side);
      b.rect(cx - 1, cy - Math.floor(Math.min(w, h) * 0.3), 3, Math.floor(Math.min(w, h) * 0.16), st.detail);
      break;
    }

    case 'locker': {
      b.rect(0, 0, w, h, st.top);
      const cols = Math.max(1, Math.round(w / 22));
      for (let i = 1; i < cols; i++) b.rect(Math.round((w * i) / cols), 0, 1, h, st.side);
      for (let i = 0; i < cols; i++) {
        b.rect(Math.round((w * (i + 0.7)) / cols), Math.floor(h / 2) - 1, 2, 3, st.detail);
      }
      break;
    }

    case 'gurney': {
      b.rect(0, 0, w, h, st.side);
      b.rect(2, 2, Math.max(1, w - 4), Math.max(1, h - 4), st.detail);
      b.rect(3, 3, Math.max(1, w - 6), 3, st.top);
      b.rect(3, h - 6, Math.max(1, w - 6), 3, st.top);
      break;
    }

    case 'shelf': {
      b.rect(0, 0, w, h, st.side);
      const rows = Math.max(1, Math.round(h / 14));
      for (let i = 0; i < rows; i++) {
        const y = Math.round((h * i) / rows) + 1;
        b.rect(1, y, Math.max(1, w - 2), Math.max(1, Math.round(h / rows) - 3), st.top);
        for (let x = 2; x < w - 2; x += 5) {
          if (noise2(x, y, 23) > 0.4) b.rect(x, y, 3, Math.max(1, Math.round(h / rows) - 4), st.detail);
        }
      }
      break;
    }

    case 'fireplace': {
      b.rect(0, 0, w, h, st.side);
      b.rect(2, 2, Math.max(1, w - 4), Math.max(1, h - 4), st.top);
      // 炎
      const fw = Math.max(4, Math.floor(w * 0.5));
      const fx0 = Math.floor((w - fw) / 2);
      b.rect(fx0, Math.floor(h * 0.4), fw, Math.max(2, Math.floor(h * 0.45)), '#8a3010');
      b.rect(fx0 + 1, Math.floor(h * 0.5), Math.max(1, fw - 2), Math.max(1, Math.floor(h * 0.3)), st.detail);
      b.rect(fx0 + 2, Math.floor(h * 0.58), Math.max(1, fw - 4), Math.max(1, Math.floor(h * 0.18)), '#ffd06a');
      break;
    }

    case 'counter':
    default:
      b.rect(0, 0, w, Math.max(1, Math.floor(h * 0.3)), st.detail);
      b.rect(0, Math.max(1, Math.floor(h * 0.3)), w, 1, st.side);
      for (let x = 0; x < w; x += 26) b.rect(x, 0, 1, h, st.side);
      break;
  }

  // 縁取りと厚み。床が明るいので暗い輪郭で締める
  b.outline('#181420');
  b.rimLight(0, -1, 1.18);
  b.rimLight(0, 1, 0.78);
  b.dropShadow(1, 2, 80);

  const c = b.toCanvas();
  furnCache.set(key, c);
  return c;
}

/** ドアの板目 */
const doorCache = new Map<string, HTMLCanvasElement>();
export function doorSprite(len: number, thick: number): HTMLCanvasElement {
  const key = `${len}|${thick}`;
  const hit = doorCache.get(key);
  if (hit) return hit;

  const w = Math.max(1, len);
  const h = Math.max(1, thick);
  const b = new PixelBuf(w, h);
  const wood = '#8a5a30';
  b.rect(0, 0, w, h, wood);
  for (let x = 0; x < w; x += 5) b.rect(x, 0, 1, h, shade(wood, 0.72));
  b.rect(0, 0, w, 1, shade(wood, 1.3));
  b.rect(w - 5, Math.floor(h / 2) - 1, 3, 2, '#f0c04a');
  b.outline('#2a1a0e');

  const c = b.toCanvas();
  doorCache.set(key, c);
  return c;
}

export function clearTileCache(): void {
  patternCache.clear();
  voidCache.clear();
  wallCache.clear();
  furnCache.clear();
  doorCache.clear();
}
