/** ベクトル・角度ユーティリティ。全システムが依存する最下層。 */

export interface Vec2 {
  x: number;
  y: number;
}

export const TAU = Math.PI * 2;

export function vec(x = 0, y = 0): Vec2 {
  return { x, y };
}

export function len(x: number, y: number): number {
  return Math.hypot(x, y);
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

export function dist2(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** -PI..PI に正規化 */
export function normAngle(a: number): number {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

/** 2 つの角度の最短差分 (-PI..PI) */
export function angleDiff(from: number, to: number): number {
  return normAngle(to - from);
}

/** from から to へ最大 maxStep だけ回す */
export function rotateToward(from: number, to: number, maxStep: number): number {
  const d = angleDiff(from, to);
  if (Math.abs(d) <= maxStep) return normAngle(to);
  return normAngle(from + Math.sign(d) * maxStep);
}

/** 単位ベクトル化。長さ 0 の場合は fallback を返す */
export function normalize(x: number, y: number, fallback: Vec2 = { x: 1, y: 0 }): Vec2 {
  const l = Math.hypot(x, y);
  if (l < 1e-9) return { x: fallback.x, y: fallback.y };
  return { x: x / l, y: y / l };
}

/** 指数的な減衰補間。フレームレートに依存しない追従に使う */
export function damp(current: number, target: number, smoothing: number, dt: number): number {
  return lerp(current, target, 1 - Math.pow(smoothing, dt));
}

export function sign(v: number): number {
  return v < 0 ? -1 : v > 0 ? 1 : 0;
}

/** 度 → ラジアン */
export function deg(d: number): number {
  return (d * Math.PI) / 180;
}
