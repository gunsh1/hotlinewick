/**
 * 経路探索。敵に壁を認識させる。
 *
 * それまでの敵は「目標の方へ進み、塞がっていたら左右にずらす」だけだった。
 * 角で永久に止まることは防げるが、**部屋を回り込むことができない**。
 * 隣の部屋で銃声が鳴っても壁に張り付いたままになり、
 * こちらは壁一枚を挟んで立っているだけで安全になってしまう。
 *
 * 方式は「格子 + 目標からの距離場」。
 *
 *   1. 通れるセルの格子を作る（障害物を敵の半径ぶん膨らませて塗る）
 *   2. 目標セルから幅優先で距離を配る
 *   3. 各敵は、隣接セルのうち距離が最も小さいものへ向かう
 *
 * A* を敵ごとに走らせるのではなく距離場にしてあるのは、
 * **敵の目標はほぼ全員同じ（プレイヤーの現在位置）**だから。
 * 一度配れば何体でも同じ場を読める。
 *
 * 三段の歯止めで計算量を押さえてある。
 *   - 目標まで一直線に見通せるなら、場を作らずその方向を返す（同じ部屋なら常にこれ）
 *   - 距離場は目標セルごとにキャッシュし、地形が変わるまで使い回す
 *   - 1 フレームに作り直す場は 2 つまで。溢れたら古い場をそのまま使う
 */

import { circleRectOverlap, lineOfSight } from '../../world/collision';
import type { Rect } from '../../world/types';
import type { World } from '../../world/world';

/** 格子の目。細かいほど正確だが、距離場を配る費用が二乗で増える */
const STEP = 12;
/** 覚えておく距離場の数 */
const MAX_FIELDS = 12;
/** 1 フレームに新しく作る距離場の上限 */
const MAX_BUILDS_PER_FRAME = 2;
/** 距離場の未到達値 */
const FAR = 0x3fffffff;

interface Grid {
  step: number;
  ox: number;
  oy: number;
  cols: number;
  rows: number;
  /** 1 = 通れる */
  open: Uint8Array;
  version: number;
  radius: number;
}

interface Field {
  goal: number;
  dist: Int32Array;
  /** 最後に使われた時刻。溢れた時にどれを捨てるか決める */
  used: number;
}

let grid: Grid | null = null;
let gridFor: World | null = null;
const fields = new Map<number, Field>();
let builds = 0;
let clock = 0;

/** 1 フレームの頭で呼ぶ。作り直しの回数制限をここで戻す */
export function beginNavFrame(): void {
  builds = 0;
  clock++;
}

/** テストと場面の切り替えで使う */
export function resetNav(): void {
  grid = null;
  gridFor = null;
  fields.clear();
  builds = 0;
}

function blockersOf(world: World): readonly Rect[] {
  return world.moveBlockers;
}

function buildGrid(world: World, radius: number): Grid {
  const b = world.bounds;
  const cols = Math.max(1, Math.ceil(b.w / STEP));
  const rows = Math.max(1, Math.ceil(b.h / STEP));
  const open = new Uint8Array(cols * rows).fill(1);

  // 障害物の周辺セルだけを見る。全セル × 全矩形では無駄が大きい
  for (const rect of blockersOf(world)) {
    const x0 = Math.max(0, Math.floor((rect.x - radius - b.x) / STEP) - 1);
    const x1 = Math.min(cols - 1, Math.ceil((rect.x + rect.w + radius - b.x) / STEP) + 1);
    const y0 = Math.max(0, Math.floor((rect.y - radius - b.y) / STEP) - 1);
    const y1 = Math.min(rows - 1, Math.ceil((rect.y + rect.h + radius - b.y) / STEP) + 1);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const i = cy * cols + cx;
        if (!open[i]) continue;
        const px = b.x + cx * STEP + STEP / 2;
        const py = b.y + cy * STEP + STEP / 2;
        if (circleRectOverlap(px, py, radius, rect)) open[i] = 0;
      }
    }
  }

  return { step: STEP, ox: b.x, oy: b.y, cols, rows, open, version: world.geometryVersion, radius };
}

function ensureGrid(world: World, radius: number): Grid {
  if (
    grid &&
    gridFor === world &&
    grid.version === world.geometryVersion &&
    grid.ox === world.bounds.x &&
    grid.oy === world.bounds.y &&
    grid.cols === Math.max(1, Math.ceil(world.bounds.w / STEP))
  ) {
    return grid;
  }
  grid = buildGrid(world, radius);
  gridFor = world;
  // 地形が変われば通れる場所も変わる。距離場は全部捨てる
  fields.clear();
  return grid;
}

function cellOf(g: Grid, x: number, y: number): number {
  const cx = Math.max(0, Math.min(g.cols - 1, Math.floor((x - g.ox) / g.step)));
  const cy = Math.max(0, Math.min(g.rows - 1, Math.floor((y - g.oy) / g.step)));
  return cy * g.cols + cx;
}

function centerOf(g: Grid, i: number): [number, number] {
  const cx = i % g.cols;
  const cy = (i / g.cols) | 0;
  return [g.ox + cx * g.step + g.step / 2, g.oy + cy * g.step + g.step / 2];
}

/**
 * そのセルが塞がっていたら、近くの通れるセルを返す。
 * 壁際に立っている相手を目標にした時、目標セルが塞がっていることは普通に起きる。
 */
function nearestOpen(g: Grid, i: number): number {
  if (g.open[i]) return i;
  const cx = i % g.cols;
  const cy = (i / g.cols) | 0;
  for (let r = 1; r <= 4; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= g.cols || ny >= g.rows) continue;
        const j = ny * g.cols + nx;
        if (g.open[j]) return j;
      }
    }
  }
  return -1;
}

/** 目標セルからの幅優先。4 近傍で配る */
function buildField(g: Grid, goal: number): Field {
  const dist = new Int32Array(g.cols * g.rows).fill(FAR);
  dist[goal] = 0;
  // 使い回す配列で待ち行列を作る。shift() は要素数ぶん遅い
  const queue = new Int32Array(g.cols * g.rows);
  queue[0] = goal;
  let head = 0;
  let tail = 1;

  while (head < tail) {
    const i = queue[head++];
    const d = dist[i] + 1;
    const cx = i % g.cols;
    const cy = (i / g.cols) | 0;

    if (cx > 0) visit(i - 1);
    if (cx < g.cols - 1) visit(i + 1);
    if (cy > 0) visit(i - g.cols);
    if (cy < g.rows - 1) visit(i + g.cols);

    function visit(j: number): void {
      if (!g.open[j] || dist[j] <= d) return;
      dist[j] = d;
      queue[tail++] = j;
    }
  }

  return { goal, dist, used: clock };
}

function getField(g: Grid, goal: number): Field | null {
  const hit = fields.get(goal);
  if (hit) {
    hit.used = clock;
    return hit;
  }
  if (builds >= MAX_BUILDS_PER_FRAME) {
    // 予算を使い切った。今フレームは既にある場のどれかで我慢する
    return null;
  }
  builds++;
  const f = buildField(g, goal);
  if (fields.size >= MAX_FIELDS) {
    // 一番長く使われていない場を捨てる
    let oldest = -1;
    let oldestUsed = Infinity;
    for (const [k, v] of fields) {
      if (v.used < oldestUsed) {
        oldestUsed = v.used;
        oldest = k;
      }
    }
    if (oldest >= 0) fields.delete(oldest);
  }
  fields.set(goal, f);
  return f;
}

/**
 * (x, y) から (tx, ty) へ向かうべき方向。
 * 経路が無ければ null を返し、呼び出し側は従来の局所回避に落ちる。
 */
export function navigate(
  world: World,
  x: number,
  y: number,
  tx: number,
  ty: number,
  radius: number,
): number | null {
  // 一直線に見通せるなら格子は要らない。
  // 同じ部屋での追跡はほぼ全部ここで終わるので、費用が掛からない
  if (lineOfSight(x, y, tx, ty, blockersOf(world))) {
    return Math.atan2(ty - y, tx - x);
  }

  const g = ensureGrid(world, radius);
  const goal = nearestOpen(g, cellOf(g, tx, ty));
  if (goal < 0) return null;

  const field = getField(g, goal);
  if (!field) return null;

  const from = nearestOpen(g, cellOf(g, x, y));
  if (from < 0) return null;

  // 自分のセルが目標に届いていない＝壁で隔てられている
  if (field.dist[from] >= FAR) return null;
  if (field.dist[from] === 0) return Math.atan2(ty - y, tx - x);

  // 8 近傍のうち距離が最も小さいセルへ。斜めを許すと経路が滑らかになる
  const cx = from % g.cols;
  const cy = (from / g.cols) | 0;
  let best = -1;
  let bestD = field.dist[from];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= g.cols || ny >= g.rows) continue;
      const j = ny * g.cols + nx;
      if (!g.open[j]) continue;
      // 斜めは角を抜けないようにする。両隣が塞がっていたら通さない
      if (dx !== 0 && dy !== 0) {
        if (!g.open[cy * g.cols + nx] || !g.open[ny * g.cols + cx]) continue;
      }
      if (field.dist[j] < bestD) {
        bestD = field.dist[j];
        best = j;
      }
    }
  }
  if (best < 0) return null;

  const [bx, by] = centerOf(g, best);
  return Math.atan2(by - y, bx - x);
}

/** デバッグ表示用。今持っている距離場の数 */
export function navStats(): { fields: number; cells: number } {
  return { fields: fields.size, cells: grid ? grid.cols * grid.rows : 0 };
}
