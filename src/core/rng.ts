/**
 * シード付き乱数（mulberry32）。
 * リトライ時に同じシードから始めることで、弾のばらつきなどが再現し、
 * 「さっきと同じことをしたのに結果が違う」を減らす。
 */
export class Rng {
  private s: number;

  constructor(seed = 0x9e3779b9) {
    this.s = seed >>> 0;
  }

  reseed(seed: number): void {
    this.s = seed >>> 0;
  }

  /** 0..1 */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** lo..hi */
  range(lo: number, hi: number): number {
    return lo + this.next() * (hi - lo);
  }

  /** -spread..+spread */
  spread(spread: number): number {
    return (this.next() * 2 - 1) * spread;
  }

  int(lo: number, hi: number): number {
    return Math.floor(this.range(lo, hi + 1));
  }

  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }

  bool(p = 0.5): boolean {
    return this.next() < p;
  }
}
