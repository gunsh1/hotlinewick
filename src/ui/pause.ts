/**
 * ポーズ画面。
 *
 * 以前は操作一覧を出すだけで、Esc は「一覧を見る」以上の意味を持たなかった。
 * 実際に途中で欲しくなるのは、やり直す・難易度を変える・音を切る・
 * 章を選び直す、といった判断で、そのどれもがキーを覚えていないと届かない。
 *
 * ここは**画面の外側の道具置き場**なので、タイトルと同じ組み方にする。
 * 黒地・金・鋼、太い字、↑↓ で選んでクリックで決める。
 *
 * キーの割り当て変更は作らない。
 * 6 ボタンしか無い上に状況で意味が変わる設計なので、
 * 割り当てを動かせるようにしても、変えた本人が覚えていられない。
 */

import { drawJpText, drawJpTextBold, jpTextWidth } from '../render/jpfont';
import { drawText, textWidth } from '../render/font';
import type { Input } from '../core/input';

export type PauseResult =
  | { kind: 'none' }
  | { kind: 'resume' }
  | { kind: 'restart' }
  | { kind: 'difficulty' }
  | { kind: 'audio' }
  | { kind: 'title' };

type Page = 'menu' | 'controls';

const INK = '#050509';
const STEEL = '#dfe4ee';
const STEEL_DIM = '#5d6472';
const GOLD = '#d2a044';
const GOLD_HI = '#ffdc96';
const BLOOD = '#8e1220';

const CONTROLS: [string, string][] = [
  ['移動', 'WASD'],
  ['照準', 'マウス'],
  ['殴る / 振る / 撃つ / 話す', '左クリック'],
  ['問い詰める / 奪う / 拾う / 投げる', '右クリック'],
  ['落とす', '右クリック長押し'],
  ['とどめ / 人間盾', 'SPACE'],
  ['武器の持ち替え', '1 / 2'],
  ['リロード', 'R / E'],
  ['スーツガード', 'Q 長押し'],
  ['ドアキック', 'ドアに歩いてぶつかる'],
  ['遠くを見る / 会話を飛ばす', 'SHIFT'],
  ['やり直す', 'BACKSPACE'],
  ['ロビーのサービス', 'E'],
  ['デバッグ表示 / チート', '右 ALT'],
  ['エディタ', 'F2'],
  ['前後のエリア', '[  ]'],
];

/**
 * 表に収まらない仕掛け。
 * どちらも「押せるキー」ではなく「そのキーが何を起こすか」なので、
 * 割り当ての一覧に混ぜると読み落とされる。
 */
const NOTES: string[] = [
  'とどめは持ち物で変わる。素手は連打、刃物と鈍器は一発、銃は弾 1 発',
  '投げた物の音に敵は寄る。しばらくすると忘れて持ち場へ帰る',
];

export interface PauseInfo {
  /** 章とエリアの名前 */
  missionName: string;
  areaName: string;
  areaIndex: number;
  areaCount: number;
  difficultyName: string;
  audioOn: boolean;
  retries: number;
  kills: number;
  score: number;
  coins: number;
}

interface Item {
  label: string;
  note?: string;
  kind: PauseResult['kind'] | 'controls';
}

export class PauseMenu {
  open = false;
  index = 0;
  private page: Page = 'menu';
  private age = 0;
  private guard = 0;

  show(): void {
    this.open = true;
    this.page = 'menu';
    this.index = 0;
    this.age = 0;
    this.guard = 2;
  }

  hide(): void {
    this.open = false;
  }

  private items(info: PauseInfo): Item[] {
    if (this.page === 'controls') return [{ label: 'もどる', kind: 'controls' }];
    return [
      { label: 'つづける', kind: 'resume' },
      { label: 'このエリアをやり直す', kind: 'restart' },
      { label: '操作説明', kind: 'controls' },
      { label: '難易度', note: info.difficultyName, kind: 'difficulty' },
      { label: 'サウンド', note: info.audioOn ? 'ON' : 'OFF', kind: 'audio' },
      { label: 'チャプター選択へ', kind: 'title' },
    ];
  }

  update(input: Input, dt: number, info: PauseInfo): PauseResult {
    if (!this.open) return { kind: 'none' };
    this.age += dt;
    if (this.guard > 0) {
      this.guard--;
      return { kind: 'none' };
    }

    const items = this.items(info);
    if (input.wasPressed('up')) this.index = (this.index - 1 + items.length) % items.length;
    if (input.wasPressed('down')) this.index = (this.index + 1) % items.length;

    if (input.wasPressed('attack') || input.wasPressed('action')) {
      const it = items[this.index];
      if (it.kind === 'controls') {
        // 難易度と音は開いたまま変えたい。それ以外は Game 側が閉じる
        this.page = this.page === 'controls' ? 'menu' : 'controls';
        this.index = this.page === 'controls' ? 0 : 2;
        return { kind: 'none' };
      }
      return { kind: it.kind } as PauseResult;
    }
    return { kind: 'none' };
  }

  // ---------------------------------------------------------------- 描画

  draw(ctx: CanvasRenderingContext2D, info: PauseInfo): void {
    if (!this.open) return;
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // 世界を完全には隠さない。止まっている画がうっすら見えているほうが、
    // 「一時停止している」ことがそのまま伝わる。
    // ただし HUD の文字が透けると項目と混ざって読めなくなるので、深めに落とす
    ctx.fillStyle = 'rgba(3,3,7,0.93)';
    ctx.fillRect(0, 0, W, H);

    // 上の帯：今どこにいるか
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, 30);
    ctx.fillStyle = GOLD;
    ctx.globalAlpha = 0.6;
    ctx.fillRect(0, 30, W, 1);
    ctx.globalAlpha = 1;
    drawJpText(ctx, info.missionName, 10, 4, STEEL_DIM, 10);
    drawJpTextBold(ctx, info.areaName, 10, 15, GOLD_HI, 12);
    const at = `${info.areaIndex + 1} / ${info.areaCount}`;
    drawJpText(ctx, at, W - 10 - jpTextWidth(at, 10), 15, STEEL_DIM, 10);

    // 下の帯：この試行の記録
    const stat = `KILLS ${info.kills}   PTS ${info.score}   COINS ${info.coins}   RETRY ${info.retries}`;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, H - 18, W, 18);
    drawText(ctx, stat, W / 2 - textWidth(stat, 1) / 2, H - 12, STEEL_DIM, 1);

    if (this.page === 'controls') this.drawControls(ctx, W, H);
    else this.drawItems(ctx, W, H, info);

    ctx.restore();
  }

  private drawItems(ctx: CanvasRenderingContext2D, W: number, H: number, info: PauseInfo): void {
    const items = this.items(info);
    const lh = 20;
    const cx = Math.round(W / 2);
    const top = Math.round(H / 2 - (items.length * lh) / 2) + 6;

    drawJpTextBold(ctx, 'ポーズ', cx, top - 30, STEEL, 14, 'center');

    items.forEach((it, i) => {
      const y = top + i * lh;
      const sel = i === this.index;
      const w = jpTextWidth(it.label, 14);
      if (sel) {
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.fillRect(cx - w / 2 - 20, y - 3, w + 40, 20);
        ctx.fillStyle = GOLD;
        ctx.globalAlpha = 0.55 + 0.45 * Math.sin(this.age * 6);
        ctx.fillRect(cx - w / 2 - 14, y + 4, 5, 5);
        ctx.fillRect(cx + w / 2 + 9, y + 4, 5, 5);
        ctx.globalAlpha = 1;
        drawJpTextBold(ctx, it.label, cx + 1, y + 2, BLOOD, 14, 'center');
      }
      drawJpTextBold(ctx, it.label, cx, y, sel ? GOLD_HI : STEEL_DIM, 14, 'center');
      if (it.note) {
        drawJpText(ctx, it.note, cx + Math.round(w / 2) + 22, y + 3, GOLD, 10);
      }
    });

    ctx.globalAlpha = 0.5 + 0.3 * Math.sin(this.age * 2.6);
    drawJpText(ctx, '↑↓ で選ぶ    クリックで決める    ESC で戻る', cx, H - 34, STEEL_DIM, 10, 'center');
    ctx.globalAlpha = 1;
  }

  private drawControls(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    // 注釈のぶんも含めて高さを決める。行の高さから逆算しないと、
    // 画面の低い環境で下の行が枠の外へ落ちる
    const rows = CONTROLS.length + NOTES.length + 1;
    const lh = Math.max(8, Math.min(13, Math.floor((H - 74) / rows)));
    const nh = Math.max(8, lh - 1);
    const bw = Math.min(W - 24, 342);
    const bh = CONTROLS.length * lh + NOTES.length * nh + 26;
    const x = Math.round(W / 2 - bw / 2);
    const y = Math.round(H / 2 - bh / 2);

    ctx.fillStyle = 'rgba(0,0,0,0.9)';
    ctx.fillRect(x, y, bw, bh);
    ctx.fillStyle = GOLD;
    ctx.globalAlpha = 0.6;
    ctx.fillRect(x, y, bw, 1);
    ctx.fillRect(x, y + bh - 1, bw, 1);
    ctx.globalAlpha = 1;

    // 行間より大きい字は出さない。溢れると全部が重なって読めなくなる
    const ts = Math.min(10, lh);
    CONTROLS.forEach(([k, v], i) => {
      const ly = y + 9 + i * lh;
      drawJpText(ctx, k, x + 9, ly, STEEL, ts);
      drawJpText(ctx, v, x + bw - 9 - jpTextWidth(v, ts), ly, GOLD, ts);
    });

    const ny = y + 12 + CONTROLS.length * lh;
    ctx.fillStyle = GOLD;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(x + 9, ny - 3, bw - 18, 1);
    ctx.globalAlpha = 1;
    NOTES.forEach((t, i) => {
      drawJpText(ctx, t, x + 9, ny + 3 + i * nh, STEEL_DIM, 9);
    });

    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(this.age * 6);
    drawJpTextBold(ctx, 'もどる', W / 2, y + bh + 6, GOLD_HI, 12, 'center');
    ctx.globalAlpha = 1;
    void INK;
  }
}
