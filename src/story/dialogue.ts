/**
 * 会話の進行。
 *
 *   送る   … 左クリック / Space
 *   飛ばす … Shift 長押し（0.35 秒）
 *
 * このゲームは「死んで即やり直す」のが生命線なので、会話が流れを
 * 止めるのは致命的になる。だから
 *   - 一度見た会話は二度と出さない（seen で覚える）
 *   - いつでも Shift 長押しで丸ごと飛ばせる
 *   - 送りの途中で押すと、まず全文が一気に出る
 * の 3 つを必ず守る。
 */

import type { Input } from '../core/input';

export interface DialogueLine {
  /** 顔グラの参照名。'narrator' なら顔なし */
  who: string;
  /** 表示する名前 */
  name: string;
  text: string;
}

export type Dialogue = DialogueLine[];

/** 1 文字あたりの表示間隔（秒） */
const CHAR_TIME = 0.022;
/** Shift をこれだけ押し続けると丸ごと飛ばす */
const SKIP_HOLD = 0.35;

export class DialogueRunner {
  lines: Dialogue = [];
  index = 0;
  /** 今の行の表示済み文字数 */
  shown = 0;
  active = false;
  /** 飛ばし中の進み具合 0..1（画面に出す） */
  skipProgress = 0;

  private charTimer = 0;
  private skipHold = 0;
  /** 開いた直後の 1 フレームは入力を無視する（開くのに使った押下で送らない） */
  private guard = 0;

  /** 既に見た会話の id */
  readonly seen = new Set<string>();

  /**
   * 会話を開始する。既に見たものは開かずに false を返す。
   * @param force タイトルからの再生など、必ず見せたい時
   */
  start(id: string, lines: Dialogue | undefined, force = false): boolean {
    if (!lines || lines.length === 0) return false;
    if (!force && this.seen.has(id)) return false;
    this.seen.add(id);
    this.lines = lines;
    this.index = 0;
    this.shown = 0;
    this.charTimer = 0;
    this.skipHold = 0;
    this.skipProgress = 0;
    this.guard = 2;
    this.active = true;
    return true;
  }

  stop(): void {
    this.active = false;
    this.lines = [];
    this.index = 0;
    this.shown = 0;
    this.skipHold = 0;
    this.skipProgress = 0;
  }

  get current(): DialogueLine | null {
    return this.lines[this.index] ?? null;
  }

  /** 今の行が全部出ているか */
  get lineComplete(): boolean {
    const c = this.current;
    return !c || this.shown >= c.text.length;
  }

  update(dt: number, input: Input): void {
    if (!this.active) return;
    if (this.guard > 0) {
      this.guard--;
      return;
    }

    // ---- 丸ごと飛ばす ----
    if (input.isDown('look')) {
      this.skipHold += dt;
      this.skipProgress = Math.min(1, this.skipHold / SKIP_HOLD);
      if (this.skipHold >= SKIP_HOLD) {
        this.stop();
        return;
      }
    } else {
      this.skipHold = 0;
      this.skipProgress = 0;
    }

    const line = this.current;
    if (!line) {
      this.stop();
      return;
    }

    // ---- 文字送り ----
    if (this.shown < line.text.length) {
      this.charTimer += dt;
      while (this.charTimer >= CHAR_TIME && this.shown < line.text.length) {
        this.charTimer -= CHAR_TIME;
        this.shown++;
      }
    }

    // ---- 進める ----
    if (input.wasPressed('attack') || input.wasPressed('action')) {
      if (this.shown < line.text.length) {
        // まず全文を出す
        this.shown = line.text.length;
      } else {
        this.index++;
        this.shown = 0;
        this.charTimer = 0;
        if (this.index >= this.lines.length) this.stop();
      }
    }
  }

  /** セーブから復元する */
  loadSeen(ids: string[]): void {
    this.seen.clear();
    for (const id of ids) this.seen.add(id);
  }

  savedSeen(): string[] {
    return [...this.seen];
  }
}

// ---------------------------------------------------------------- 字幕

/**
 * 画面中央に出す文章。幕間のカードと、台本中の説明に使う。
 * 会話と違って話者がいない。
 */
export class CardRunner {
  lines: string[] = [];
  active = false;
  /** 表示開始からの経過。行が順に浮かび上がる */
  age = 0;
  private guard = 0;
  private skipHold = 0;
  skipProgress = 0;

  start(lines: string[]): void {
    this.lines = lines;
    this.active = lines.length > 0;
    this.age = 0;
    this.guard = 2;
    this.skipHold = 0;
    this.skipProgress = 0;
  }

  stop(): void {
    this.active = false;
    this.lines = [];
  }

  /** 全行が出きるまでの時間 */
  get revealDone(): boolean {
    return this.age >= this.lines.length * 0.45 + 0.5;
  }

  update(dt: number, input: Input): void {
    if (!this.active) return;
    this.age += dt;
    if (this.guard > 0) {
      this.guard--;
      return;
    }

    if (input.isDown('look')) {
      this.skipHold += dt;
      this.skipProgress = Math.min(1, this.skipHold / SKIP_HOLD);
      if (this.skipHold >= SKIP_HOLD) {
        this.stop();
        return;
      }
    } else {
      this.skipHold = 0;
      this.skipProgress = 0;
    }

    if (input.wasPressed('attack') || input.wasPressed('action')) {
      if (!this.revealDone) this.age = this.lines.length * 0.45 + 0.5;
      else this.stop();
    }
  }
}
