/**
 * ドット絵ラスタライザ。
 *
 * Canvas の描画 API は必ずアンチエイリアスが掛かるため、
 * そのまま縮小しても「ドット絵」にはならない。
 * ピクセルを 1 個ずつ直接置くことで、輪郭が完全に硬いスプライトを作る。
 *
 * 生成は起動時に一度だけ行い、以降は出来上がったキャンバスを貼るだけ。
 */

export type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [255, 0, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(c: RGB): string {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${f(c[0])}${f(c[1])}${f(c[2])}`;
}

/** 明度倍率。1 より大きいと明るく、小さいと暗く */
export function shade(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex([r * factor, g * factor, b * factor]);
}

/** 2 色の線形補間 */
export function mix(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return rgbToHex([
    ca[0] + (cb[0] - ca[0]) * t,
    ca[1] + (cb[1] - ca[1]) * t,
    ca[2] + (cb[2] - ca[2]) * t,
  ]);
}

export class PixelBuf {
  readonly w: number;
  readonly h: number;
  // ImageData に直接渡すため、ArrayBuffer backed であることを型でも固定する
  readonly data: Uint8ClampedArray<ArrayBuffer>;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(new ArrayBuffer(w * h * 4));
  }

  private i(x: number, y: number): number {
    return (y * this.w + x) * 4;
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  /** 不透明度を返す */
  alphaAt(x: number, y: number): number {
    if (!this.inside(x, y)) return 0;
    return this.data[this.i(x, y) + 3];
  }

  set(x: number, y: number, c: RGB, a = 255): void {
    if (!this.inside(x, y)) return;
    const p = this.i(x, y);
    this.data[p] = c[0];
    this.data[p + 1] = c[1];
    this.data[p + 2] = c[2];
    this.data[p + 3] = a;
  }

  setHex(x: number, y: number, hex: string, a = 255): void {
    this.set(x, y, hexToRgb(hex), a);
  }

  /** 既にある色の上に乗算的に重ねる（陰影付け用） */
  tint(x: number, y: number, factor: number): void {
    if (!this.inside(x, y)) return;
    const p = this.i(x, y);
    if (this.data[p + 3] === 0) return;
    this.data[p] = this.data[p] * factor;
    this.data[p + 1] = this.data[p + 1] * factor;
    this.data[p + 2] = this.data[p + 2] * factor;
  }

  rect(x: number, y: number, w: number, h: number, hex: string, a = 255): void {
    const c = hexToRgb(hex);
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    for (let yy = y0; yy < y0 + h; yy++) {
      for (let xx = x0; xx < x0 + w; xx++) this.set(xx, yy, c, a);
    }
  }

  circle(cx: number, cy: number, r: number, hex: string, a = 255): void {
    const c = hexToRgb(hex);
    const r2 = r * r;
    const x0 = Math.floor(cx - r);
    const x1 = Math.ceil(cx + r);
    const y0 = Math.floor(cy - r);
    const y1 = Math.ceil(cy + r);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r2) this.set(x, y, c, a);
      }
    }
  }

  /** 回転した楕円。胴体や肩に使う */
  ellipse(cx: number, cy: number, rx: number, ry: number, angle: number, hex: string, a = 255): void {
    const c = hexToRgb(hex);
    const cos = Math.cos(-angle);
    const sin = Math.sin(-angle);
    const rr = Math.ceil(Math.max(rx, ry)) + 1;
    for (let y = Math.floor(cy - rr); y <= Math.ceil(cy + rr); y++) {
      for (let x = Math.floor(cx - rr); x <= Math.ceil(cx + rr); x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const lx = dx * cos - dy * sin;
        const ly = dx * sin + dy * cos;
        if ((lx * lx) / (rx * rx) + (ly * ly) / (ry * ry) <= 1) this.set(x, y, c, a);
      }
    }
  }

  /**
   * 向きを持った矩形。銃身や腕をここで描く。
   * 画像を回転させるのではなく方向ごとに直接ラスタライズすることで、
   * どの角度でもドットが崩れない。
   */
  oriented(
    cx: number,
    cy: number,
    halfLen: number,
    halfWid: number,
    angle: number,
    hex: string,
    a = 255,
  ): void {
    const c = hexToRgb(hex);
    const cos = Math.cos(-angle);
    const sin = Math.sin(-angle);
    const rr = Math.ceil(Math.hypot(halfLen, halfWid)) + 1;
    for (let y = Math.floor(cy - rr); y <= Math.ceil(cy + rr); y++) {
      for (let x = Math.floor(cx - rr); x <= Math.ceil(cx + rr); x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const lx = dx * cos - dy * sin;
        const ly = dx * sin + dy * cos;
        if (Math.abs(lx) <= halfLen && Math.abs(ly) <= halfWid) this.set(x, y, c, a);
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, hex: string, a = 255): void {
    const c = hexToRgb(hex);
    let x = Math.round(x0);
    let y = Math.round(y0);
    const ex = Math.round(x1);
    const ey = Math.round(y1);
    const dx = Math.abs(ex - x);
    const dy = -Math.abs(ey - y);
    const sx = x < ex ? 1 : -1;
    const sy = y < ey ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x, y, c, a);
      if (x === ex && y === ey) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
  }

  /**
   * シルエットの外側に 1px の輪郭を足す。
   * 企画書 9 章「シルエットで人物を識別する」を成立させる要。
   * 暗い床の上でもキャラクターの形が必ず読める。
   */
  outline(hex: string, a = 255): void {
    const c = hexToRgb(hex);
    const snapshot = new Uint8ClampedArray(this.data);
    const op = (x: number, y: number): boolean =>
      x >= 0 && y >= 0 && x < this.w && y < this.h && snapshot[(y * this.w + x) * 4 + 3] > 0;

    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (op(x, y)) continue;
        if (op(x - 1, y) || op(x + 1, y) || op(x, y - 1) || op(x, y + 1)) {
          this.set(x, y, c, a);
        }
      }
    }
  }

  /**
   * 光の当たる側の縁を明るくする。
   * 上から光が来ている想定で、上端のドットだけを持ち上げる。
   */
  rimLight(lx: number, ly: number, factor = 1.35): void {
    const snapshot = new Uint8ClampedArray(this.data);
    const op = (x: number, y: number): boolean =>
      x >= 0 && y >= 0 && x < this.w && y < this.h && snapshot[(y * this.w + x) * 4 + 3] > 0;

    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (!op(x, y)) continue;
        if (!op(x + lx, y + ly)) this.tint(x, y, factor);
      }
    }
  }

  /** 下端に影を落とす */
  dropShade(factor = 0.72): void {
    this.rimLight(0, 1, factor);
  }

  /**
   * 縁を指定した色へ寄せる。
   *
   * 明るさを上下させる rimLight と違い、色相ごと引っ張る。
   * 上端を暖色、下端を寒色に振ると、部屋の色が何であっても
   * 人物に映画的な二色の陰影が乗る。
   */
  rimTint(lx: number, ly: number, color: string, amount: number): void {
    const [tr, tg, tb] = hexToRgb(color);
    const snapshot = new Uint8ClampedArray(this.data);
    const op = (x: number, y: number): boolean =>
      x >= 0 && y >= 0 && x < this.w && y < this.h && snapshot[(y * this.w + x) * 4 + 3] > 0;

    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (!op(x, y)) continue;
        if (op(x + lx, y + ly)) continue;
        const p = this.i(x, y);
        this.data[p] = this.data[p] + (tr - this.data[p]) * amount;
        this.data[p + 1] = this.data[p + 1] + (tg - this.data[p + 1]) * amount;
        this.data[p + 2] = this.data[p + 2] + (tb - this.data[p + 2]) * amount;
      }
    }
  }

  /**
   * シルエットをずらした位置に落とし影として敷く。
   * 既に何か描かれている場所は塗らないので、輪郭より外側にだけ影が出る。
   * これがあるとキャラクターが床の上に立って見え、
   * 暗い場所でも位置を見失わない。
   */
  dropShadow(dx: number, dy: number, alpha = 90, color = '#000000'): void {
    const c = hexToRgb(color);
    const snapshot = new Uint8ClampedArray(this.data);
    const op = (x: number, y: number): boolean =>
      x >= 0 && y >= 0 && x < this.w && y < this.h && snapshot[(y * this.w + x) * 4 + 3] > 0;

    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (op(x, y)) continue;
        if (this.alphaAt(x, y) > 0) continue;
        if (op(x - dx, y - dy)) this.set(x, y, c, alpha);
      }
    }
  }

  toCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      ctx.putImageData(new ImageData(this.data, this.w, this.h), 0, 0);
    }
    return c;
  }
}

/** 決定的なノイズ。テクスチャの斑に使う（毎回同じ模様になる） */
export function noise2(x: number, y: number, seed = 0): number {
  let n = (x * 374761393 + y * 668265263 + seed * 1274126177) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177) | 0;
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}
