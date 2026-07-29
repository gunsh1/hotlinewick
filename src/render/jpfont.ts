/**
 * 日本語テキスト。
 *
 * HUD の [font.ts](font.ts) は 5x7 の英数字ビットマップで、日本語が出せない。
 * かといってブラウザ標準のフォントでそのまま描くとアンチエイリアスが乗り、
 * 画面の中でそこだけドット絵から浮いてしまう。
 *
 * そこで一度オフスクリーンへ文字を描き、**アルファ値で二値化**してから
 * 貼る。輪郭が完全に硬くなり、周りのドット絵と質感が揃う。
 * 文字ごとにキャッシュするので、二値化は 1 文字につき一度しか走らない。
 *
 * 物語のテキストは英数字もこちら側で描く。5x7 と混ぜるとベースラインが
 * 合わず、行の中で文字が上下に踊るため。
 */

const FAMILY =
  '"MS Gothic","ＭＳ ゴシック","Osaka-Mono","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",monospace';

/** これ未満の不透明度は捨てる。低いと輪郭がぼやけ、高いと細い画が消える */
const THRESHOLD = 96;

/** 既定の文字の大きさ（内部バッファのピクセル） */
export const JP_SIZE = 12;

/** 半角として扱う文字 */
function isHalf(ch: string): boolean {
  const c = ch.codePointAt(0) ?? 0;
  return (c >= 0x20 && c <= 0x7e) || (c >= 0xff61 && c <= 0xff9f);
}

/** 1 文字ぶんの送り幅 */
export function jpAdvance(ch: string, size = JP_SIZE): number {
  return isHalf(ch) ? Math.round(size / 2) : size;
}

export function jpTextWidth(s: string, size = JP_SIZE): number {
  let w = 0;
  for (const ch of s) w += jpAdvance(ch, size);
  return w;
}

/** 行の高さ（行間込み） */
export function jpLineHeight(size = JP_SIZE): number {
  return size + 4;
}

// ---------------------------------------------------------------- 生成

let scratch: HTMLCanvasElement | null = null;
let scratchCtx: CanvasRenderingContext2D | null = null;

const cache = new Map<string, HTMLCanvasElement>();

function bake(ch: string, size: number, color: string): HTMLCanvasElement {
  const advance = jpAdvance(ch, size);
  const h = size + 3;
  // 字によっては送り幅から少しはみ出すので、余白を持った場所で焼いてから切る
  const pad = 4;
  const sw = advance + pad * 2;
  const sh = h + pad * 2;

  if (!scratch) {
    scratch = document.createElement('canvas');
    scratchCtx = scratch.getContext('2d', { willReadFrequently: true });
  }
  const sc = scratchCtx;
  const out = document.createElement('canvas');
  out.width = advance;
  out.height = h;
  if (!sc || !scratch) return out;

  if (scratch.width < sw || scratch.height < sh) {
    scratch.width = Math.max(scratch.width, sw);
    scratch.height = Math.max(scratch.height, sh);
  }
  sc.setTransform(1, 0, 0, 1, 0, 0);
  sc.clearRect(0, 0, scratch.width, scratch.height);
  sc.imageSmoothingEnabled = false;
  sc.font = `${size}px ${FAMILY}`;
  sc.textBaseline = 'top';
  sc.textAlign = 'left';
  sc.fillStyle = '#ffffff';
  // 送り幅の中で中央に置く。等幅フォントが無い環境でも列が揃う
  const m = sc.measureText(ch).width;
  sc.fillText(ch, pad + (advance - m) / 2, pad);

  const src = sc.getImageData(pad, pad, advance, h);
  const dst = new Uint8ClampedArray(new ArrayBuffer(advance * h * 4));
  const [r, g, b] = hex(color);
  for (let i = 0; i < advance * h; i++) {
    if (src.data[i * 4 + 3] >= THRESHOLD) {
      dst[i * 4] = r;
      dst[i * 4 + 1] = g;
      dst[i * 4 + 2] = b;
      dst[i * 4 + 3] = 255;
    }
  }

  const oc = out.getContext('2d');
  if (oc) {
    oc.imageSmoothingEnabled = false;
    oc.putImageData(new ImageData(dst, advance, h), 0, 0);
  }
  return out;
}

function hex(c: string): [number, number, number] {
  let s = c.replace('#', '');
  if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  const n = parseInt(s.slice(0, 6), 16);
  if (Number.isNaN(n)) return [255, 255, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function glyph(ch: string, size: number, color: string): HTMLCanvasElement {
  const key = `${ch}|${size}|${color}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = bake(ch, size, color);
  // 使う色数は限られるが、暴走だけ防ぐ
  if (cache.size > 6000) cache.clear();
  cache.set(key, c);
  return c;
}

// ---------------------------------------------------------------- 描画

export type JpAlign = 'left' | 'center' | 'right';

export function drawJpText(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  color: string,
  size = JP_SIZE,
  align: JpAlign = 'left',
): void {
  let px = Math.round(x);
  const py = Math.round(y);
  if (align === 'center') px -= Math.round(jpTextWidth(s, size) / 2);
  else if (align === 'right') px -= jpTextWidth(s, size);

  const prev = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  for (const ch of s) {
    const adv = jpAdvance(ch, size);
    if (ch !== ' ' && ch !== '　') ctx.drawImage(glyph(ch, size, color), px, py);
    px += adv;
  }
  ctx.imageSmoothingEnabled = prev;
}

/**
 * 太字。
 *
 * 二値化した 1px のグリフをそのまま拡大すると、大きくしても線は細いままで、
 * 大きいのに弱い字になる。1px ずつずらして重ね、線そのものを太らせる。
 * @param weight 太らせる量（px）。1 で線が 2px になる
 */
export function drawJpTextBold(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  color: string,
  size = JP_SIZE,
  align: JpAlign = 'left',
  weight = 1,
): void {
  for (let dy = 0; dy <= weight; dy++) {
    for (let dx = 0; dx <= weight; dx++) {
      drawJpText(ctx, s, x + dx, y + dy, color, size, align);
    }
  }
}

/** 縁取り付き。明るい床の上に直接出す時に使う */
export function drawJpTextOutlined(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  color: string,
  outline: string,
  size = JP_SIZE,
  align: JpAlign = 'left',
): void {
  for (const [dx, dy] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    drawJpText(ctx, s, x + dx, y + dy, outline, size, align);
  }
  drawJpText(ctx, s, x, y, color, size, align);
}

// ---------------------------------------------------------------- 折り返し

/** 行頭に来てはいけない文字（簡易な禁則処理） */
const NO_LINE_START = '、。，．・：；？！ー」』）］｝〕〉》”’ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ,.:;?!)]}';

/**
 * 幅で折り返す。日本語は単語の区切りが無いので基本はどこでも折るが、
 * 句読点や閉じ括弧が行頭に来ないようにする。
 * 明示的な改行 \n は必ず行を分ける。
 */
export function wrapJpText(s: string, maxWidth: number, size = JP_SIZE): string[] {
  const out: string[] = [];
  for (const para of s.split('\n')) {
    if (para === '') {
      out.push('');
      continue;
    }
    let line = '';
    let w = 0;
    for (const ch of para) {
      const adv = jpAdvance(ch, size);
      if (w + adv > maxWidth && line !== '') {
        if (NO_LINE_START.includes(ch)) {
          // 行頭に置けない文字は、前の行の末尾にぶら下げる
          out.push(line + ch);
          line = '';
          w = 0;
          continue;
        }
        out.push(line);
        line = '';
        w = 0;
      }
      line += ch;
      w += adv;
    }
    if (line !== '') out.push(line);
  }
  return out;
}

/** テーマ切替やデバッグ用 */
export function clearJpFontCache(): void {
  cache.clear();
}
