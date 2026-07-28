/**
 * 進行の保存。localStorage に置くだけ。
 *
 * 7 ミッションあるので、毎回最初からやり直すのは辛い。
 * 到達した章と、持っている金貨と、見終わった会話を覚えておく。
 *
 * 会話を覚えるのが地味に効く。リトライのたびに同じ台詞を
 * 見せられると、このゲームの生命線である「即やり直し」が死ぬ。
 */

const KEY = 'hotline_wick_progress_v1';

export interface SaveData {
  /** 到達済みの最大ミッション index */
  unlocked: number;
  /** 所持金貨 */
  coins: number;
  /** 見終わった会話の id */
  seen: string[];
  /** ロビーで買った恒久的な効果 */
  bought: string[];
}

const EMPTY: SaveData = { unlocked: 0, coins: 0, seen: [], bought: [] };

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const d = JSON.parse(raw) as Partial<SaveData>;
    return {
      unlocked: clampInt(d.unlocked, 0, 0, 99),
      coins: clampInt(d.coins, 0, 0, 9999),
      seen: Array.isArray(d.seen) ? d.seen.filter((s) => typeof s === 'string') : [],
      bought: Array.isArray(d.bought) ? d.bought.filter((s) => typeof s === 'string') : [],
    };
  } catch {
    // 壊れていたら黙って初期値へ。ここで例外を上げるとゲームが起動しない
    return { ...EMPTY };
  }
}

export function writeSave(d: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    // 保存できない環境（プライベートモード等）でも遊べるようにする
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* 無視 */
  }
}

function clampInt(v: unknown, def: number, lo: number, hi: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : def;
  return Math.max(lo, Math.min(hi, n));
}
