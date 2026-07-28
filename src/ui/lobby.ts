/**
 * コンチネンタルのサービス。金貨で買う。
 *
 * ロビーを三度訪れる構成なので、「今使うか、次まで貯めるか」の
 * 判断が生まれるようにしてある。安いものは即効性、
 * 高いものは恒久的な効果にする。
 *
 * 撃てない場所に来る理由がこれで、掟のルールと対になっている。
 */

import { drawJpText, jpTextWidth } from '../render/jpfont';
import type { Theme } from '../levels/schema';
import type { Input } from '../core/input';

export interface ServiceDef {
  id: string;
  name: string;
  desc: string;
  cost: number;
  /** 一度買えば以後ずっと効く */
  permanent: boolean;
}

export const SERVICES: ServiceDef[] = [
  {
    id: 'suit',
    name: '仕立て直し',
    desc: 'スーツの耐久を恒久的に 30 上げる',
    cost: 8,
    permanent: true,
  },
  {
    id: 'mags',
    name: '弾薬',
    desc: '各エリアの開始時に予備マガジンが 1 本増える',
    cost: 6,
    permanent: true,
  },
  {
    id: 'intel',
    name: '情報',
    desc: '見渡し（Shift）で敵の位置が常に見えるようになる',
    cost: 10,
    permanent: true,
  },
  {
    id: 'doctor',
    name: '医者',
    desc: '負傷の場面でも移動速度が落ちなくなる',
    cost: 12,
    permanent: true,
  },
];

/**
 * ロビーのサービス画面。
 * 上下で選び、Space で買う。世界は止めない（歩きながらは開けない）。
 */
export class LobbyMenu {
  open = false;
  index = 0;
  /** 直前の結果表示 */
  message = '';
  private messageTimer = 0;

  toggle(): void {
    this.open = !this.open;
    this.index = 0;
    this.message = '';
  }

  close(): void {
    this.open = false;
  }

  /**
   * @returns 購入したサービス。買っていなければ null
   */
  update(input: Input, dt: number, coins: number, bought: Set<string>): ServiceDef | null {
    if (this.messageTimer > 0) {
      this.messageTimer -= dt;
      if (this.messageTimer <= 0) this.message = '';
    }
    if (!this.open) return null;

    if (input.wasPressed('up')) this.index = (this.index - 1 + SERVICES.length) % SERVICES.length;
    if (input.wasPressed('down')) this.index = (this.index + 1) % SERVICES.length;

    if (input.wasPressed('action') || input.wasPressed('attack')) {
      const s = SERVICES[this.index];
      if (bought.has(s.id)) {
        this.say('もう持っている');
        return null;
      }
      if (coins < s.cost) {
        this.say('金貨が足りない');
        return null;
      }
      this.say(`${s.name}を頼んだ`);
      return s;
    }
    return null;
  }

  private say(m: string): void {
    this.message = m;
    this.messageTimer = 2;
  }

  draw(ctx: CanvasRenderingContext2D, theme: Theme, coins: number, bought: Set<string>): void {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;

    if (!this.open) {
      // 開き方だけは常に出す。右上はスコア表示が占めているので右下へ
      const hint = `金貨 ${coins}    E でサービス`;
      drawJpText(ctx, hint, W - 10 - jpTextWidth(hint, 12), H - 40, '#ffd24a', 12);
      if (this.message) drawJpText(ctx, this.message, W / 2, H - 56, theme.accent, 12, 'center');
      return;
    }

    const bw = 300;
    const bh = 44 + SERVICES.length * 34;
    const x = Math.round(W / 2 - bw / 2);
    const y = Math.round(H / 2 - bh / 2);

    ctx.fillStyle = 'rgba(8,6,12,0.95)';
    ctx.fillRect(x, y, bw, bh);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(x, y, bw, 1);
    ctx.fillRect(x, y + bh - 1, bw, 1);

    drawJpText(ctx, 'コンチネンタル', x + 12, y + 10, theme.accent, 12);
    const c = `金貨 ${coins}`;
    drawJpText(ctx, c, x + bw - 12 - jpTextWidth(c, 12), y + 10, '#ffd24a', 12);

    SERVICES.forEach((s, i) => {
      const ly = y + 34 + i * 34;
      const has = bought.has(s.id);
      const sel = i === this.index;
      if (sel) {
        ctx.fillStyle = 'rgba(255,190,58,0.14)';
        ctx.fillRect(x + 6, ly - 3, bw - 12, 30);
      }
      const col = has ? '#6a6a78' : sel ? '#ffffff' : '#c8c2d4';
      drawJpText(ctx, s.name, x + 14, ly, col, 12);
      const price = has ? '済' : `${s.cost}`;
      drawJpText(ctx, price, x + bw - 14 - jpTextWidth(price, 12), ly, has ? '#6a6a78' : '#ffd24a', 12);
      drawJpText(ctx, s.desc, x + 14, ly + 14, has ? '#55555f' : '#8f8a9c', 10);
    });

    drawJpText(ctx, '↑↓ 選ぶ / クリックで決定 / E で閉じる', W / 2, y + bh + 8, '#8a8498', 10, 'center');
    if (this.message) drawJpText(ctx, this.message, W / 2, y - 16, theme.accent, 12, 'center');
  }
}
