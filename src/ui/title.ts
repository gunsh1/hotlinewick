/**
 * タイトルとメニュー。
 *
 * 見た目は Hotline Miami のタイトル画面に寄せてある。
 *
 *   - 上がショッキングピンク、下が黒へ落ちる縦のグラデーション
 *   - ヤシの木のシルエットが数本、奥行き違いで並ぶ
 *   - ロゴは傾けて、シアンと赤にずらした三重描き（色ずれ）
 *   - 項目はカタカナで縦に並べ、選択中だけ明滅する
 *
 * 色ずれは「安いブラウン管に映したビデオ」の記憶そのもので、
 * この一手だけで画面全体がレトロゲームの側に寄る。
 * ロゴを水平のまま置くと途端に整って見えてしまうので、必ず傾ける。
 *
 * 画面は 3 枚ある：メインメニュー / チャプター選択 / 操作説明。
 * 7 章あるので、続きから始められないと通しで遊べない。
 */

import { CAMPAIGN } from '../levels/campaign';
import { drawJpText, jpTextWidth } from '../render/jpfont';
import { drawText, textWidth } from '../render/font';
import type { Input } from '../core/input';
import type { Theme } from '../levels/schema';

export type TitleResult =
  | { kind: 'none' }
  | { kind: 'start'; mission: number }
  | { kind: 'toggleAudio' };

type Page = 'main' | 'chapters' | 'controls';

interface MenuItem {
  label: string;
  /** 選べない項目は灰色で出す（未到達など） */
  enabled: boolean;
  /** 右端に出す補足 */
  note?: string;
}

const CONTROLS: [string, string][] = [
  ['いどう', 'WASD'],
  ['しょうじゅん', 'マウス'],
  ['なぐる / ふる / うつ / はなす', 'ひだりクリック'],
  ['といつめる / うばう / ひろう / なげる', 'みぎクリック'],
  ['おとす', 'みぎクリックながおし'],
  ['とどめ / にんげんだて', 'SPACE'],
  ['ぶきのもちかえ', '1 / 2'],
  ['ドアキック', 'ドアにあるいてぶつかる'],
  ['とおくをみる / かいわをとばす', 'SHIFT'],
  ['スーツガード', 'Q ながおし'],
  ['リロード / サービス', 'E'],
  ['やりなおす / ポーズ', 'R / ESC'],
];

export class TitleScreen {
  active = true;
  index = 0;
  private page: Page = 'main';
  private unlocked = 0;
  private age = 0;
  /** 開いた直後の入力を食わせない */
  private guard = 0;
  /** 音が鳴っているか。表示にだけ使う */
  audioOn = true;

  open(unlocked: number): void {
    this.active = true;
    this.unlocked = Math.max(0, Math.min(CAMPAIGN.length - 1, unlocked));
    this.page = 'main';
    this.index = this.unlocked > 0 ? 1 : 0;
    this.age = 0;
    this.guard = 3;
  }

  private items(): MenuItem[] {
    if (this.page === 'main') {
      const cont = this.unlocked > 0;
      return [
        { label: 'ニューゲーム', enabled: true },
        {
          label: 'コンティニュー',
          enabled: cont,
          note: cont ? CAMPAIGN[this.unlocked].name : '― なし ―',
        },
        { label: 'チャプター', enabled: true, note: `${this.unlocked + 1} / ${CAMPAIGN.length}` },
        { label: 'そうさせつめい', enabled: true },
        { label: 'サウンド', enabled: true, note: this.audioOn ? 'ON' : 'OFF' },
      ];
    }
    if (this.page === 'chapters') {
      const list: MenuItem[] = CAMPAIGN.map((m, i) => ({
        label: m.name,
        enabled: i <= this.unlocked,
        note: i <= this.unlocked ? m.subtitle : '― みとうたつ ―',
      }));
      list.push({ label: 'もどる', enabled: true });
      return list;
    }
    return [{ label: 'もどる', enabled: true }];
  }

  update(input: Input, dt: number): TitleResult {
    if (!this.active) return { kind: 'none' };
    this.age += dt;
    if (this.guard > 0) {
      this.guard--;
      return { kind: 'none' };
    }

    const items = this.items();

    if (input.wasPressed('pause') || input.wasPressed('restart')) {
      if (this.page !== 'main') {
        this.page = 'main';
        this.index = 2;
        return { kind: 'none' };
      }
    }

    // 選べない項目は飛ばして移動する。止まれない場所で止まると壊れて見える
    if (input.wasPressed('up')) this.index = step(items, this.index, -1);
    if (input.wasPressed('down')) this.index = step(items, this.index, +1);
    this.index = Math.max(0, Math.min(items.length - 1, this.index));

    if (input.wasPressed('attack') || input.wasPressed('action')) {
      const it = items[this.index];
      if (!it || !it.enabled) return { kind: 'none' };
      return this.choose(this.index);
    }
    return { kind: 'none' };
  }

  private choose(i: number): TitleResult {
    if (this.page === 'controls') {
      this.page = 'main';
      this.index = 3;
      return { kind: 'none' };
    }
    if (this.page === 'chapters') {
      if (i >= CAMPAIGN.length) {
        this.page = 'main';
        this.index = 2;
        return { kind: 'none' };
      }
      this.active = false;
      return { kind: 'start', mission: i };
    }
    switch (i) {
      case 0:
        this.active = false;
        return { kind: 'start', mission: 0 };
      case 1:
        this.active = false;
        return { kind: 'start', mission: this.unlocked };
      case 2:
        this.page = 'chapters';
        this.index = this.unlocked;
        return { kind: 'none' };
      case 3:
        this.page = 'controls';
        this.index = 0;
        return { kind: 'none' };
      default:
        this.audioOn = !this.audioOn;
        return { kind: 'toggleAudio' };
    }
  }

  // ---------------------------------------------------------------- 描画

  draw(ctx: CanvasRenderingContext2D, theme: Theme): void {
    if (!this.active) return;
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;

    this.drawBackdrop(ctx, W, H);
    this.drawLogo(ctx, W, H);

    if (this.page === 'controls') this.drawControls(ctx, W, H, theme);
    else this.drawMenu(ctx, W, H);

    ctx.restore();
  }

  /** ピンクから黒へ落ちる空と、ヤシの木 */
  private drawBackdrop(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    // グラデーションは帯で置く。滑らかにするとドット絵から浮く
    const bands = 26;
    for (let i = 0; i < bands; i++) {
      const t = i / (bands - 1);
      const r = Math.round(214 - 200 * t * t);
      const g = Math.round(20 - 18 * t);
      const b = Math.round(96 - 84 * t * t);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(0, Math.floor((H * i) / bands), W, Math.ceil(H / bands) + 1);
    }

    // ヤシの木。
    // 背が高いものほど手前で明るい。中央付近は文字が乗るので必ず暗く落とす
    const trees: [number, number, string][] = [
      [0.04, 0.95, 'rgba(255,110,190,0.26)'],
      [0.17, 0.72, 'rgba(255,80,175,0.17)'],
      [0.3, 0.88, 'rgba(255,100,185,0.13)'],
      [0.48, 0.62, 'rgba(255,70,165,0.1)'],
      [0.63, 0.8, 'rgba(255,90,180,0.12)'],
      [0.82, 0.7, 'rgba(255,80,175,0.18)'],
      [0.97, 0.98, 'rgba(255,120,200,0.28)'],
    ];
    for (const [fx, fh, col] of trees) {
      palm(ctx, Math.round(W * fx), H + 6, Math.round(H * fh), col);
    }

    // 走査帯。ゆっくり下から上へ流れる
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 5; i++) {
      const y = (H + 60 - ((this.age * 26 + i * 74) % (H + 120))) | 0;
      ctx.fillRect(0, y, W, 10);
    }
    ctx.globalAlpha = 1;
  }

  /**
   * 傾けた色ずれロゴ。
   * 一覧を出している間は小さくする。7 章ぶんの行が入らなくなるため
   */
  private drawLogo(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    const big = this.page === 'main';
    const scale = big ? (W >= 420 ? 5 : 4) : 3;
    const cx = W / 2;
    const cy = Math.round(H * (big ? 0.22 : 0.11));

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.05);

    const w1 = textWidth('HOTLINE', scale);
    // ずらした三重描き。赤 → シアン → 白の順で重ねる
    const layers: [number, number, string][] = [
      [4, 5, '#12060f'],
      [3, 3, '#ff1f4a'],
      [-2, -2, '#22d8e0'],
      [0, 0, '#4ff0f4'],
    ];
    for (const [dx, dy, col] of layers) {
      drawText(ctx, 'HOTLINE', dx - w1 / 2, dy - scale * 7, col, scale);
    }
    const w2 = textWidth('WICK', scale);
    for (const [dx, dy, col] of layers) {
      drawText(ctx, 'WICK', dx - w2 / 2 + Math.round(w1 * 0.24), dy + 2, col, scale);
    }
    ctx.restore();

    if (big) {
      const sub = 'ガンフー・アクション';
      drawJpText(ctx, sub, cx, cy + scale * 8 + 4, 'rgba(255,220,240,0.75)', 10, 'center');
    }
  }

  private drawMenu(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    const items = this.items();
    const chapters = this.page === 'chapters';
    const lh = chapters ? 16 : 19;
    const size = chapters ? 12 : 15;

    // 一覧が画面に収まらないと選べない章が出るので、
    // 下端から積み上げて上限を決める
    const bottom = H - 28;
    const top = Math.min(Math.round(H * 0.48), bottom - items.length * lh);

    if (chapters) {
      drawJpText(ctx, 'チャプターせんたく', W / 2, top - 20, '#ffd24a', 12, 'center');
    }

    items.forEach((it, i) => {
      const y = top + i * lh;
      const sel = i === this.index;
      const blink = sel ? 0.62 + 0.38 * Math.sin(this.age * 7) : 1;

      let col = '#4ff0f4';
      if (!it.enabled) col = '#7a4a6a';
      else if (sel) col = '#ffffff';

      ctx.globalAlpha = blink;
      // 選択中は色ずれの影を厚くして、視線が必ずそこに行くようにする
      if (sel && it.enabled) {
        drawJpText(ctx, it.label, W / 2 + 2, y + 2, '#ff1f4a', size, 'center');
      }
      drawJpText(ctx, it.label, W / 2, y, col, size, 'center');
      ctx.globalAlpha = 1;

      if (it.note) {
        const nx = W / 2 + Math.round(jpTextWidth(it.label, size) / 2) + 10;
        drawJpText(ctx, it.note, nx, y + 3, it.enabled ? '#ffb0d8' : '#6a3a58', 10);
      }
    });

    const hint = '↑↓ でえらぶ    クリックできめる';
    ctx.globalAlpha = 0.55 + 0.35 * Math.sin(this.age * 3);
    drawJpText(ctx, hint, W / 2, H - 18, '#ffd0e8', 10, 'center');
    ctx.globalAlpha = 1;
  }

  private drawControls(ctx: CanvasRenderingContext2D, W: number, H: number, theme: Theme): void {
    const bw = Math.min(W - 40, 340);
    const bh = CONTROLS.length * 13 + 34;
    const x = Math.round(W / 2 - bw / 2);
    const y = Math.round(H * 0.4);

    ctx.fillStyle = 'rgba(8,4,12,0.9)';
    ctx.fillRect(x, y, bw, bh);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(x, y, bw, 1);
    ctx.fillRect(x, y + bh - 1, bw, 1);

    CONTROLS.forEach(([k, v], i) => {
      const ly = y + 8 + i * 13;
      drawJpText(ctx, k, x + 8, ly, '#f0ecf8', 10);
      drawJpText(ctx, v, x + bw - 8 - jpTextWidth(v, 10), ly, '#4ff0f4', 10);
    });

    ctx.globalAlpha = 0.62 + 0.38 * Math.sin(this.age * 7);
    drawJpText(ctx, 'もどる', W / 2, y + bh + 8, '#ffffff', 13, 'center');
    ctx.globalAlpha = 1;
  }
}

/** 選べる項目まで dir 方向へ進む */
function step(items: MenuItem[], from: number, dir: number): number {
  for (let i = 1; i <= items.length; i++) {
    const j = from + dir * i;
    if (j < 0 || j >= items.length) break;
    if (items[j].enabled) return j;
  }
  return from;
}

/**
 * ヤシの木のシルエット。
 *
 * 葉は付け根から扇状に出したあと、**全部の葉を必ず垂らす**。
 * 真上へ伸びる葉を一本でも残すと、木ではなく蜘蛛の脚に見える。
 * 垂れ幅は葉の長さに比例させ、向きには依存させない。
 */
function palm(ctx: CanvasRenderingContext2D, x: number, baseY: number, h: number, color: string): void {
  ctx.fillStyle = color;
  const trunk = h * 0.8;
  const bend = h * 0.09;

  for (let i = 0; i < trunk; i++) {
    const t = i / trunk;
    const tx = x + Math.sin(t * 1.5) * bend;
    const w = Math.max(2, Math.round(6 * (1 - t * 0.5)));
    ctx.fillRect(Math.round(tx), Math.round(baseY - i), w, 1);
  }

  const topX = x + Math.sin(1.5) * bend + 1;
  const topY = baseY - trunk;
  const fronds = 9;
  const len = h * 0.2;

  for (let f = 0; f < fronds; f++) {
    // 真横と真上は避ける。両端を少し内側に寄せると房らしくなる
    const t = f / (fronds - 1);
    // 長さと角度を葉ごとにずらす。全部同じだと傘に見える
    const jitter = Math.sin(f * 2.7) * 0.18;
    const a = Math.PI + 0.28 + t * (Math.PI - 0.56) + jitter;
    const fl = len * (0.72 + 0.28 * Math.abs(Math.sin(f * 1.9)));
    for (let s = 2; s < fl; s++) {
      const p = s / fl;
      const px = topX + Math.cos(a) * s;
      // 出るときは上向き、先へ行くほど自重で落ちる
      const py = topY + Math.sin(a) * s * 0.55 + p * p * fl * 1.25;
      // 先端ほど細い
      ctx.fillRect(Math.round(px), Math.round(py), p > 0.7 ? 1 : 2, 1);
      // 葉のぎざぎざ
      if (s % 4 === 0) ctx.fillRect(Math.round(px), Math.round(py) - 2, 1, 2);
    }
  }
  // 実の房
  ctx.fillRect(Math.round(topX) - 2, Math.round(topY) + 1, 5, 4);
}
