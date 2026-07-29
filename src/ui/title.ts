/**
 * タイトルとメニュー。
 *
 * 画は Hotline Miami のピンクとヤシではなく、**John Wick 側の世界**に寄せてある。
 *
 *   黒 / 濡れた舗道 / 遠い街の灯 / コンチネンタルの金 / 血の赤
 *
 * ネオンで飾らない。光源はふたつだけで、上から降る雨と、
 * 下から差すホテルの金色の光。その間に真っ黒な帯があり、
 * 文字はその上に置く。傾けない。整った直線のまま置くことが、
 * 「高い店」と「決まった手順」の register になる。
 *
 * 文字は太らせる。二値化した 1px のグリフをそのまま拡大しても
 * 線は細いままで、大きいのに弱い字になる。
 *
 * 画面は 3 枚ある：メインメニュー / チャプター選択 / 操作説明。
 * 7 章あるので、続きから始められないと通しで遊べない。
 */

import { CAMPAIGN } from '../levels/campaign';
import { drawJpText, drawJpTextBold, jpTextWidth } from '../render/jpfont';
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
  /** 選べない項目は沈めて出す（未到達など） */
  enabled: boolean;
  /** 右端に出す補足 */
  note?: string;
}

// ---- 配色。ネオンを使わず、金と血と鋼だけで組む ----
const INK = '#050509';
const STEEL = '#dfe4ee';
const STEEL_DIM = '#5d6472';
const STEEL_OFF = '#2e323c';
const GOLD = '#d2a044';
const GOLD_HI = '#ffdc96';
const BLOOD = '#8e1220';

const CONTROLS: [string, string][] = [
  ['いどう', 'WASD'],
  ['しょうじゅん', 'マウス'],
  ['なぐる / ふる / うつ / はなす', 'ひだりクリック'],
  ['といつめる / うばう / ひろう / なげる', 'みぎクリック'],
  ['おとす', 'みぎクリックながおし'],
  ['とどめ / にんげんだて', 'SPACE'],
  ['ぶきのもちかえ', '1 / 2'],
  ['リロード', 'R / E'],
  ['スーツガード', 'Q ながおし'],
  ['ドアキック', 'ドアにあるいてぶつかる'],
  ['とおくをみる / かいわをとばす', 'SHIFT'],
  ['やりなおす / ポーズ', 'BACKSPACE / ESC'],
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

    if (this.page === 'controls') this.drawControls(ctx, W, H);
    else this.drawMenu(ctx, W, H);

    void theme;
    ctx.restore();
  }

  /**
   * 夜、雨、遠い街、そして下から差すホテルの光。
   * 上下から光が来て、真ん中が最も暗い。文字はその暗い帯に置く。
   */
  private drawBackdrop(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, W, H);

    // 上：夜空。冷たい青がわずかに残っている
    const bands = 22;
    for (let i = 0; i < bands; i++) {
      const t = i / (bands - 1);
      const k = Math.max(0, 1 - t * 2.4);
      ctx.fillStyle = `rgb(${Math.round(10 + 14 * k)},${Math.round(14 + 22 * k)},${Math.round(24 + 40 * k)})`;
      ctx.fillRect(0, Math.floor((H * 0.55 * i) / bands), W, Math.ceil((H * 0.55) / bands) + 1);
    }

    // 遠い街の輪郭。窓の灯りだけが金色に残る
    this.drawSkyline(ctx, W, Math.round(H * 0.5));

    // 下：コンチネンタルの光が濡れた舗道に落ちている
    const floorY = Math.round(H * 0.6);
    for (let y = floorY; y < H; y++) {
      const t = (y - floorY) / (H - floorY);
      const g = Math.pow(t, 1.6);
      ctx.fillStyle = `rgb(${Math.round(8 + 78 * g)},${Math.round(7 + 54 * g)},${Math.round(10 + 20 * g)})`;
      ctx.fillRect(0, y, W, 1);
    }
    // 舗道の反射。横に伸びた金の帯を疎らに置く
    for (let i = 0; i < 26; i++) {
      const y = floorY + Math.floor(((i * 37) % 100) / 100 * (H - floorY));
      const t = (y - floorY) / (H - floorY);
      const w = Math.round(20 + ((i * 53) % 90) * t);
      const x = (i * 97) % W;
      ctx.globalAlpha = 0.05 + 0.11 * t;
      ctx.fillStyle = i % 5 === 0 ? BLOOD : GOLD;
      ctx.fillRect(x, y, w, 1);
    }
    ctx.globalAlpha = 1;

    // 雨。斜めに、細く、途切れながら
    ctx.fillStyle = '#9fb4cc';
    for (let i = 0; i < 130; i++) {
      const speed = 300 + (i % 9) * 60;
      const x = (i * 89) % (W + 40);
      const y = ((i * 47 + this.age * speed) % (H + 40)) - 20;
      const len = 4 + (i % 4) * 3;
      ctx.globalAlpha = 0.1 + (i % 3) * 0.07;
      for (let k = 0; k < len; k++) {
        ctx.fillRect(Math.round(x - k * 0.5), Math.round(y - k * 2), 1, 1);
      }
    }
    ctx.globalAlpha = 1;

    // 中央の暗い帯。ここに文字が乗る
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(3,3,6,0)');
    g.addColorStop(0.42, 'rgba(3,3,6,0.82)');
    g.addColorStop(0.72, 'rgba(3,3,6,0.72)');
    g.addColorStop(1, 'rgba(3,3,6,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  /** 遠景のビル。窓は数えるほどしか点いていない */
  private drawSkyline(ctx: CanvasRenderingContext2D, W: number, baseY: number): void {
    let x = -10;
    let i = 0;
    while (x < W + 10) {
      const w = 16 + ((i * 31) % 26);
      const h = 24 + ((i * 53) % 78);
      ctx.fillStyle = '#0a0d16';
      ctx.fillRect(x, baseY - h, w, h);
      ctx.fillStyle = '#141a28';
      ctx.fillRect(x, baseY - h, w, 1);
      // 窓
      for (let wy = baseY - h + 4; wy < baseY - 4; wy += 6) {
        for (let wx = x + 3; wx < x + w - 3; wx += 5) {
          if ((wx * 7 + wy * 13 + i * 29) % 11 > 8) {
            ctx.fillStyle = (wx + wy) % 3 === 0 ? '#8a6a28' : '#3a3f52';
            ctx.fillRect(wx, wy, 2, 2);
          }
        }
      }
      x += w + 3;
      i++;
    }
  }

  /**
   * ロゴ。
   * HOTLINE は鋼、WICK は金。どちらも太らせ、真っ黒の縁で締める。
   * 上下に細い金の罫を一本ずつ入れると、そこで画が「店」になる。
   */
  private drawLogo(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    const big = this.page === 'main';
    const scale = big ? (W >= 420 ? 5 : 4) : 3;
    const cx = Math.round(W / 2);
    const top = Math.round(H * (big ? 0.09 : 0.04));

    const w1 = textWidth('HOTLINE', scale);
    const w2 = textWidth('WICK', scale);
    const wide = Math.max(w1, w2);
    const h1 = 7 * scale;

    // 上下の罫
    const ruleW = wide + scale * 8;
    ctx.fillStyle = GOLD;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(cx - ruleW / 2, top - scale - 2, ruleW, 1);
    ctx.fillRect(cx - ruleW / 2, top + h1 * 2 + scale + 4, ruleW, 1);
    ctx.globalAlpha = 1;

    heavy(ctx, 'HOTLINE', cx, top, STEEL, scale);
    heavy(ctx, 'WICK', cx, top + h1 + scale, GOLD_HI, scale, GOLD);

    void w2;

    if (big) {
      const sub = 'ガンフー・アクション';
      drawJpTextBold(ctx, sub, cx, top + h1 * 2 + scale + 10, STEEL_DIM, 10, 'center');
    }
  }

  private drawMenu(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    const items = this.items();
    const chapters = this.page === 'chapters';
    const lh = chapters ? 17 : 19;
    const size = chapters ? 12 : 15;

    // 一覧が画面に収まらないと選べない章が出るので、
    // 下端から積み上げて上限を決める
    const bottom = H - 20;
    const top = Math.min(Math.round(H * 0.52), bottom - items.length * lh);
    const cx = Math.round(W / 2);

    if (chapters) {
      drawJpTextBold(ctx, 'チャプターせんたく', cx, top - 22, GOLD, 12, 'center');
    }

    items.forEach((it, i) => {
      const y = top + i * lh;
      const sel = i === this.index;
      const w = jpTextWidth(it.label, size);

      let col = STEEL_DIM;
      if (!it.enabled) col = STEEL_OFF;
      else if (sel) col = GOLD_HI;

      if (sel && it.enabled) {
        // 選択中の帯。黒く沈めてから金の目印を左右に置く
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(cx - w / 2 - 20, y - 3, w + 40, size + 6);
        ctx.fillStyle = GOLD;
        const blink = 0.55 + 0.45 * Math.sin(this.age * 6);
        ctx.globalAlpha = blink;
        ctx.fillRect(cx - w / 2 - 14, y + 3, 5, 5);
        ctx.fillRect(cx + w / 2 + 9, y + 3, 5, 5);
        ctx.globalAlpha = 1;
        // 影を落としてから本体を置く。太い字ほど下に影が要る
        drawJpTextBold(ctx, it.label, cx + 1, y + 2, INK, size, 'center', 1);
      }
      drawJpTextBold(ctx, it.label, cx, y, col, size, 'center', 1);

      if (it.note) {
        const nx = cx + Math.round(w / 2) + 22;
        drawJpText(ctx, it.note, nx, y + 4, it.enabled ? GOLD : STEEL_OFF, 10);
      }
    });

    const hint = '↑↓ でえらぶ    クリックできめる';
    ctx.globalAlpha = 0.45 + 0.3 * Math.sin(this.age * 2.6);
    drawJpText(ctx, hint, cx, H - 16, STEEL_DIM, 10, 'center');
    ctx.globalAlpha = 1;
  }

  private drawControls(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    const bw = Math.min(W - 40, 350);
    const bh = CONTROLS.length * 14 + 34;
    const x = Math.round(W / 2 - bw / 2);
    const y = Math.round(H * 0.36);

    ctx.fillStyle = 'rgba(3,3,7,0.94)';
    ctx.fillRect(x, y, bw, bh);
    ctx.fillStyle = GOLD;
    ctx.globalAlpha = 0.7;
    ctx.fillRect(x, y, bw, 1);
    ctx.fillRect(x, y + bh - 1, bw, 1);
    ctx.globalAlpha = 1;

    CONTROLS.forEach(([k, v], i) => {
      const ly = y + 9 + i * 14;
      drawJpText(ctx, k, x + 10, ly, STEEL, 10);
      drawJpText(ctx, v, x + bw - 10 - jpTextWidth(v, 10), ly, GOLD, 10);
    });

    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(this.age * 6);
    drawJpTextBold(ctx, 'もどる', W / 2, y + bh + 10, GOLD_HI, 13, 'center');
    ctx.globalAlpha = 1;
  }
}

/**
 * 太らせた英字。
 *
 * ビットマップフォントを拡大しただけでは、大きさのわりに線が細い。
 * 3x3 にずらして重ねて線を太らせ、その外側に黒を回して締める。
 * @param under 本体の下に敷く色。金の下に濃い金を敷くと厚みが出る
 */
function heavy(
  ctx: CanvasRenderingContext2D,
  s: string,
  cx: number,
  y: number,
  color: string,
  scale: number,
  under?: string,
): void {
  const w = textWidth(s, scale);
  const x = Math.round(cx - w / 2);
  const spread = 2;

  // 黒の縁。太らせる幅より 1px 外まで回す
  for (let dy = -1; dy <= spread + 1; dy++) {
    for (let dx = -1; dx <= spread + 1; dx++) {
      drawText(ctx, s, x + dx, y + dy, INK, scale);
    }
  }
  // 赤い落ち影。John Wick 側の画で唯一の彩度
  drawText(ctx, s, x + spread + 2, y + spread + 3, BLOOD, scale);

  if (under) {
    for (let dy = 0; dy <= spread; dy++) {
      for (let dx = 0; dx <= spread; dx++) drawText(ctx, s, x + dx, y + dy, under, scale);
    }
    // 上端だけ明るく残す
    for (let dx = 0; dx <= spread; dx++) drawText(ctx, s, x + dx, y, color, scale);
    return;
  }
  for (let dy = 0; dy <= spread; dy++) {
    for (let dx = 0; dx <= spread; dx++) drawText(ctx, s, x + dx, y + dy, color, scale);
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
