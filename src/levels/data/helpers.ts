/**
 * ステージ記述の補助。
 *
 * 壁を矩形の羅列で書くと、開口部は「書かなかった隙間」として現れる。
 * これが最悪で、ひとつ書き間違えるだけで部屋が密閉されるのに
 * 床は描かれるので見た目では気づけない（前回これで 13 エリア中 9 つが
 * 到達不能になった）。
 *
 * そこで壁は「1 本の線 + 空ける区間」として書く。
 * 開口部が消えることが構造的に起きなくなる。
 */

import type { RectTuple } from '../schema';

export const WALL_T = 20;

/** 外周の壁 */
export function box(w: number, h: number, t = WALL_T): RectTuple[] {
  return [
    [0, 0, w, t],
    [0, h - t, w, t],
    [0, 0, t, h],
    [w - t, 0, t, h],
  ];
}

type Gap = [number, number];

function segments(from: number, to: number, gaps: Gap[]): Gap[] {
  const sorted = [...gaps].sort((a, b) => a[0] - b[0]);
  const out: Gap[] = [];
  let cur = from;
  for (const [g0, g1] of sorted) {
    const a = Math.max(from, g0);
    const b = Math.min(to, g1);
    if (b <= cur) continue;
    if (a > cur) out.push([cur, a]);
    cur = Math.max(cur, b);
  }
  if (cur < to) out.push([cur, to]);
  return out;
}

/**
 * 縦の壁。x が左端、y0..y1 の範囲に立てる。
 * gaps に書いた y 区間だけ開ける。
 */
export function vWall(x: number, y0: number, y1: number, gaps: Gap[] = [], t = WALL_T): RectTuple[] {
  return segments(y0, y1, gaps).map(([a, b]) => [x, a, t, b - a] as RectTuple);
}

/**
 * 横の壁。y が上端、x0..x1 の範囲に立てる。
 * gaps に書いた x 区間だけ開ける。
 */
export function hWall(y: number, x0: number, x1: number, gaps: Gap[] = [], t = WALL_T): RectTuple[] {
  return segments(x0, x1, gaps).map(([a, b]) => [a, y, b - a, t] as RectTuple);
}
