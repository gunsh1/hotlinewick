/**
 * 到達可能範囲の計算。
 *
 * 「どの部屋にもドアか開口部がある」は目視では保証できない。
 * 壁の矩形をひとつ書き間違えるだけで部屋が密閉され、
 * しかも見た目では気づけない（床は描かれるので部屋があるように見える）。
 *
 * そこでプレイヤーの開始位置から実際に歩ける範囲を塗りつぶし、
 * 部屋・敵・武器・脱出地点がその中に入っているかを検査する。
 *
 * 通行の扱い：
 *   壁 / 家具 / ガラス … 塞ぐ
 *   ドア              … 通れる（歩いてぶつかれば蹴り開くため）
 *
 * ガラスを「塞ぐ」側に入れているのが要点。ガラスは撃たないと割れないので、
 * ガラスしか出入口が無い部屋は「開口部がある」とは言えない。
 */

import { circleRectOverlap } from './collision';
import type { Rect } from './types';
import type { World } from './world';

/** 塗りつぶしの解像度。細かすぎると遅く、粗すぎると細い通路を見落とす */
export const REACH_STEP = 8;

export interface Reachability {
  step: number;
  originX: number;
  originY: number;
  cols: number;
  rows: number;
  /** 1 = プレイヤーが立てる */
  walkable: Uint8Array;
  /** 1 = 開始位置から歩いて辿り着ける */
  reached: Uint8Array;

  index(cx: number, cy: number): number;
  cellOf(x: number, y: number): { cx: number; cy: number };
  isWalkable(x: number, y: number): boolean;
  isReached(x: number, y: number): boolean;
  /** 立てるのに辿り着けないセルの塊を、大きい順に返す */
  isolatedComponents(): { cells: number; x: number; y: number }[];
}

function blockersOf(world: World): Rect[] {
  const out: Rect[] = [];
  for (const w of world.walls) out.push(w);
  for (const f of world.furniture) out.push(f.rect);
  for (const g of world.glass) if (!g.broken) out.push(g.rect);
  return out;
}

export function computeReachability(world: World, radius?: number): Reachability {
  const r = radius ?? world.player?.radius ?? 11;
  const b = world.bounds;
  const step = REACH_STEP;
  const originX = b.x;
  const originY = b.y;
  const cols = Math.max(1, Math.ceil(b.w / step));
  const rows = Math.max(1, Math.ceil(b.h / step));

  const walkable = new Uint8Array(cols * rows).fill(1);
  const reached = new Uint8Array(cols * rows);
  const index = (cx: number, cy: number) => cy * cols + cx;

  // 障害物の周辺セルだけを見る。全セル × 全矩形だと無駄が大きい
  for (const rect of blockersOf(world)) {
    const x0 = Math.max(0, Math.floor((rect.x - r - originX) / step) - 1);
    const x1 = Math.min(cols - 1, Math.ceil((rect.x + rect.w + r - originX) / step) + 1);
    const y0 = Math.max(0, Math.floor((rect.y - r - originY) / step) - 1);
    const y1 = Math.min(rows - 1, Math.ceil((rect.y + rect.h + r - originY) / step) + 1);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const i = index(cx, cy);
        if (!walkable[i]) continue;
        const px = originX + cx * step + step / 2;
        const py = originY + cy * step + step / 2;
        if (circleRectOverlap(px, py, r, rect)) walkable[i] = 0;
      }
    }
  }

  const cellOf = (x: number, y: number) => ({
    cx: Math.max(0, Math.min(cols - 1, Math.floor((x - originX) / step))),
    cy: Math.max(0, Math.min(rows - 1, Math.floor((y - originY) / step))),
  });

  // 開始位置から塗りつぶす。開始セルが塞がっていたら近傍を探す
  const startCells: number[] = [];
  if (world.player) {
    const s = cellOf(world.player.x, world.player.y);
    if (walkable[index(s.cx, s.cy)]) {
      startCells.push(index(s.cx, s.cy));
    } else {
      let best = -1;
      let bestD = Infinity;
      for (let cy = 0; cy < rows; cy++) {
        for (let cx = 0; cx < cols; cx++) {
          if (!walkable[index(cx, cy)]) continue;
          const d = (cx - s.cx) ** 2 + (cy - s.cy) ** 2;
          if (d < bestD) {
            bestD = d;
            best = index(cx, cy);
          }
        }
      }
      if (best >= 0) startCells.push(best);
    }
  }

  const stack = [...startCells];
  for (const i of stack) reached[i] = 1;
  while (stack.length > 0) {
    const i = stack.pop()!;
    const cx = i % cols;
    const cy = (i / cols) | 0;
    if (cx > 0) push(cx - 1, cy);
    if (cx < cols - 1) push(cx + 1, cy);
    if (cy > 0) push(cx, cy - 1);
    if (cy < rows - 1) push(cx, cy + 1);
  }
  function push(cx: number, cy: number): void {
    const j = index(cx, cy);
    if (reached[j] || !walkable[j]) return;
    reached[j] = 1;
    stack.push(j);
  }

  const isWalkable = (x: number, y: number): boolean => {
    const c = cellOf(x, y);
    return walkable[index(c.cx, c.cy)] === 1;
  };
  const isReached = (x: number, y: number): boolean => {
    const c = cellOf(x, y);
    return reached[index(c.cx, c.cy)] === 1;
  };

  function isolatedComponents(): { cells: number; x: number; y: number }[] {
    const seen = new Uint8Array(cols * rows);
    const out: { cells: number; x: number; y: number }[] = [];
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const i = index(cx, cy);
        if (seen[i] || !walkable[i] || reached[i]) continue;
        let n = 0;
        const st = [i];
        seen[i] = 1;
        while (st.length > 0) {
          const k = st.pop()!;
          n++;
          const kx = k % cols;
          const ky = (k / cols) | 0;
          const nb = [
            [kx - 1, ky],
            [kx + 1, ky],
            [kx, ky - 1],
            [kx, ky + 1],
          ];
          for (const [nx, ny] of nb) {
            if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
            const j = index(nx, ny);
            if (seen[j] || !walkable[j] || reached[j]) continue;
            seen[j] = 1;
            st.push(j);
          }
        }
        out.push({
          cells: n,
          x: Math.round(originX + cx * step),
          y: Math.round(originY + cy * step),
        });
      }
    }
    out.sort((p, q) => q.cells - p.cells);
    return out;
  }

  return {
    step,
    originX,
    originY,
    cols,
    rows,
    walkable,
    reached,
    index,
    cellOf,
    isWalkable,
    isReached,
    isolatedComponents,
  };
}

/**
 * 矩形の中で「立てて、かつ辿り着ける」セルの割合を返す。
 * 部屋がドアも開口部も持たない場合はここが 0 になる。
 */
export function reachableFractionIn(reach: Reachability, rect: Rect): { walkable: number; reached: number } {
  const x0 = Math.max(0, Math.floor((rect.x - reach.originX) / reach.step));
  const x1 = Math.min(reach.cols - 1, Math.ceil((rect.x + rect.w - reach.originX) / reach.step));
  const y0 = Math.max(0, Math.floor((rect.y - reach.originY) / reach.step));
  const y1 = Math.min(reach.rows - 1, Math.ceil((rect.y + rect.h - reach.originY) / reach.step));

  let w = 0;
  let r = 0;
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const i = reach.index(cx, cy);
      if (!reach.walkable[i]) continue;
      w++;
      if (reach.reached[i]) r++;
    }
  }
  return { walkable: w, reached: r };
}
