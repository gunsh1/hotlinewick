/**
 * 幾何演算。視界判定・弾・移動・音の遮蔽がすべてここに乗るため、
 * ここが正しくないとゲーム全体が理不尽になる。テストを tests/collision.test.ts に置く。
 */

import type { Rect } from './types';

export function rectContains(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** 円が矩形と重なっているか */
export function circleRectOverlap(cx: number, cy: number, r: number, rect: Rect): boolean {
  const nx = cx < rect.x ? rect.x : cx > rect.x + rect.w ? rect.x + rect.w : cx;
  const ny = cy < rect.y ? rect.y : cy > rect.y + rect.h ? rect.y + rect.h : cy;
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

/**
 * 円を矩形の外へ押し出す。最小移動量（MTV）で押す。
 * 戻り値は補正後の座標。
 */
export function pushCircleOutOfRect(
  cx: number,
  cy: number,
  r: number,
  rect: Rect,
): { x: number; y: number; hit: boolean } {
  const nx = cx < rect.x ? rect.x : cx > rect.x + rect.w ? rect.x + rect.w : cx;
  const ny = cy < rect.y ? rect.y : cy > rect.y + rect.h ? rect.y + rect.h : cy;
  let dx = cx - nx;
  let dy = cy - ny;
  const d2 = dx * dx + dy * dy;

  if (d2 >= r * r) return { x: cx, y: cy, hit: false };

  if (d2 > 1e-9) {
    // 矩形の外側にいる（辺または角に近い）
    const d = Math.sqrt(d2);
    const push = r - d;
    return { x: cx + (dx / d) * push, y: cy + (dy / d) * push, hit: true };
  }

  // 中心が矩形の内部にある。最も近い辺へ押し出す
  const left = cx - rect.x;
  const right = rect.x + rect.w - cx;
  const top = cy - rect.y;
  const bottom = rect.y + rect.h - cy;
  const m = Math.min(left, right, top, bottom);
  dx = 0;
  dy = 0;
  if (m === left) dx = -(left + r);
  else if (m === right) dx = right + r;
  else if (m === top) dy = -(top + r);
  else dy = bottom + r;
  return { x: cx + dx, y: cy + dy, hit: true };
}

/**
 * レイ（原点 + 方向）と AABB の交差。
 * 返り値は交差までの距離 t（>= 0）。交差しなければ Infinity。
 * dir は正規化されている前提。
 */
export function rayAABB(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  r: Rect,
): number {
  const invDx = dx !== 0 ? 1 / dx : Infinity;
  const invDy = dy !== 0 ? 1 / dy : Infinity;

  let tmin: number;
  let tmax: number;

  if (dx !== 0) {
    const t1 = (r.x - ox) * invDx;
    const t2 = (r.x + r.w - ox) * invDx;
    tmin = Math.min(t1, t2);
    tmax = Math.max(t1, t2);
  } else {
    if (ox < r.x || ox > r.x + r.w) return Infinity;
    tmin = -Infinity;
    tmax = Infinity;
  }

  if (dy !== 0) {
    const t1 = (r.y - oy) * invDy;
    const t2 = (r.y + r.h - oy) * invDy;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
  } else {
    if (oy < r.y || oy > r.y + r.h) return Infinity;
  }

  if (tmax < 0 || tmin > tmax) return Infinity;
  return tmin < 0 ? 0 : tmin;
}

/** 線分 AB が AABB と交差するか */
export function segmentAABB(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  r: Rect,
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return rectContains(r, ax, ay);
  const t = rayAABB(ax, ay, dx / len, dy / len, r);
  return t <= len;
}

/**
 * 線分 AB と円の交差。最初に当たる位置のパラメータ t (0..1) を返す。
 * 当たらなければ -1。
 */
export function segmentCircle(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  rad: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const fx = ax - cx;
  const fy = ay - cy;

  const a = dx * dx + dy * dy;
  const c = fx * fx + fy * fy - rad * rad;

  // 始点が既に円の内側なら即命中。
  // 至近距離の射撃で銃口が相手の体内に入る場合があるため、ここを先に判定しないと
  // 「貫通した先の出口」を命中点として返してしまう。
  if (c <= 0) return 0;

  if (a < 1e-12) return -1;

  const b = 2 * (fx * dx + fy * dy);
  let disc = b * b - 4 * a * c;
  if (disc < 0) return -1;
  disc = Math.sqrt(disc);

  const t1 = (-b - disc) / (2 * a);
  const t2 = (-b + disc) / (2 * a);
  if (t1 >= 0 && t1 <= 1) return t1;
  if (t2 >= 0 && t2 <= 1) return t2;
  return -1;
}

/**
 * 円を矩形群の中で移動させる。軸ごとに分けて解決することで
 * 壁沿いに滑る挙動になる（角に引っかかって止まらない）。
 *
 * 1 ステップの移動量が半径を超えると薄い壁をすり抜けるため、
 * 移動距離に応じてサブステップに割る。通常速度では 1 ステップで済む。
 */
export function moveCircle(
  x: number,
  y: number,
  r: number,
  dx: number,
  dy: number,
  rects: readonly Rect[],
): { x: number; y: number; hitX: boolean; hitY: boolean } {
  const dist = Math.hypot(dx, dy);
  const maxStep = Math.max(1, r * 0.75);
  const steps = dist > maxStep ? Math.ceil(dist / maxStep) : 1;
  const sx = dx / steps;
  const sy = dy / steps;

  let hitX = false;
  let hitY = false;

  for (let i = 0; i < steps; i++) {
    x += sx;
    for (const rect of rects) {
      if (!circleRectOverlap(x, y, r, rect)) continue;
      const res = pushCircleOutOfRect(x, y, r, rect);
      if (res.hit) {
        // Y はまだ動かしていないので、押し出しの X 成分だけを採用する
        x = res.x;
        hitX = true;
      }
    }

    y += sy;
    for (const rect of rects) {
      if (!circleRectOverlap(x, y, r, rect)) continue;
      const res = pushCircleOutOfRect(x, y, r, rect);
      if (res.hit) {
        y = res.y;
        x = res.x;
        hitY = true;
      }
    }
  }

  return { x, y, hitX, hitY };
}

/**
 * 矩形群に対するレイキャスト。最も近い交差までの距離を返す。
 * 交差しなければ Infinity。
 */
export function raycastRects(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxDist: number,
  rects: readonly Rect[],
): number {
  let best = maxDist;
  for (const r of rects) {
    const t = rayAABB(ox, oy, dx, dy, r);
    if (t < best) best = t;
  }
  return best >= maxDist ? Infinity : best;
}

/** A から B へ矩形群に遮られずに直線が通るか */
export function lineOfSight(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  rects: readonly Rect[],
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return true;
  const nx = dx / len;
  const ny = dy / len;
  for (const r of rects) {
    const t = rayAABB(ax, ay, nx, ny, r);
    // 端点ぴったりで自分自身の壁に当たる誤判定を避けるため僅かに内側で判定
    if (t < len - 0.5) return false;
  }
  return true;
}

/** A から B の間にある遮蔽物の枚数（音の減衰に使う） */
export function countBlockers(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  rects: readonly Rect[],
): number {
  let n = 0;
  for (const r of rects) {
    if (segmentAABB(ax, ay, bx, by, r)) n++;
  }
  return n;
}

/** 点が扇形（中心・向き・半角・半径）の中にあるか */
export function inCone(
  cx: number,
  cy: number,
  facing: number,
  halfArc: number,
  radius: number,
  px: number,
  py: number,
): boolean {
  const dx = px - cx;
  const dy = py - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 > radius * radius) return false;
  if (d2 < 1e-9) return true;
  const a = Math.atan2(dy, dx);
  let diff = a - facing;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff) <= halfArc;
}
