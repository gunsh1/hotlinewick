/**
 * 会話用の顔グラフィック。48x48 のドット絵をコードで焼く。
 *
 * キャラクターのスプライトと同じ [pixel.ts](pixel.ts) の PixelBuf を使い、
 * 同じ輪郭・縁光・落ち影を掛けている。ここだけ別の道具で描くと、
 * 会話ウィンドウが出た瞬間に画面の質感が変わってしまう。
 *
 * 顔は真正面。ゲーム本編が真上からの見下ろしで顔が一切見えないので、
 * 会話の時だけ顔が見えるという落差自体が演出になる。
 */

import { mix, PixelBuf, shade } from './pixel';

export const PORTRAIT = 48;

const OUTLINE = '#0a0812';
const WARM_RIM = '#ffcf8a';
const COOL_RIM = '#3f5f9e';

type HairStyle = 'long' | 'short' | 'slick' | 'bald' | 'bob' | 'crop';

interface FaceSpec {
  skin: string;
  hair: string;
  style: HairStyle;
  /** 髭。無ければ省略 */
  beard?: string;
  /** 上着 */
  cloth: string;
  /** シャツ・襟元 */
  shirt: string;
  /** ネクタイ */
  tie?: string;
  /** 背景。人物ごとに変えると誰が喋っているか一目で分かる */
  bg: string;
  /** 目の色 */
  eye?: string;
  /** 頬のこけ具合。1 でくっきり */
  gaunt?: number;
}

/**
 * 登場人物。
 * 背景色は「その人物が属する場所の色」に寄せてある。
 *   ジョン … 黒とわずかな青   ウィンストン … 金
 *   マーカス … 冷たい灰       ヴィゴ … 赤
 *   ヨセフ … 毒々しい紫       パーキンス … 深い緑
 */
const FACES: Record<string, FaceSpec> = {
  john: {
    skin: '#c99878',
    hair: '#1a1410',
    style: 'long',
    beard: '#241a14',
    cloth: '#22203c',
    shirt: '#e8e4f4',
    tie: '#14121f',
    bg: '#1b2340',
    gaunt: 1,
  },
  helen: {
    skin: '#e0b494',
    hair: '#b08a52',
    style: 'bob',
    cloth: '#c8b090',
    shirt: '#f4ece0',
    bg: '#5a4a3a',
  },
  winston: {
    skin: '#d8ae8c',
    hair: '#c8c4bc',
    style: 'slick',
    beard: '#b0aca4',
    cloth: '#2e2a3a',
    shirt: '#f0ecdc',
    tie: '#8a6a20',
    bg: '#4a3a18',
  },
  charon: {
    skin: '#7a5236',
    hair: '#161210',
    style: 'crop',
    cloth: '#22222e',
    shirt: '#eef0f4',
    tie: '#2a2a34',
    bg: '#3a3020',
  },
  marcus: {
    skin: '#cfa284',
    hair: '#d8d4cc',
    style: 'short',
    beard: '#c0bcb4',
    cloth: '#333a40',
    shirt: '#b8bcc0',
    bg: '#2c3844',
    gaunt: 1,
  },
  viggo: {
    skin: '#c49070',
    hair: '#8a8078',
    style: 'bald',
    beard: '#7a7068',
    cloth: '#2a2028',
    shirt: '#e0d8d0',
    tie: '#6a1a22',
    bg: '#4a1a20',
    gaunt: 1,
  },
  iosef: {
    skin: '#dcae8a',
    hair: '#c8a860',
    style: 'crop',
    cloth: '#2a2438',
    shirt: '#d8d4e0',
    bg: '#3a1c4a',
  },
  perkins: {
    skin: '#d8a684',
    hair: '#3a2a24',
    style: 'bob',
    cloth: '#232c2a',
    shirt: '#c8ccc4',
    bg: '#1e3a30',
  },
  aurelio: {
    skin: '#b8825a',
    hair: '#241a14',
    style: 'crop',
    beard: '#2e2018',
    cloth: '#3a3a42',
    shirt: '#d0c8b8',
    bg: '#3a3428',
  },
  thug: {
    skin: '#c08a66',
    hair: '#2a2018',
    style: 'crop',
    cloth: '#24242c',
    shirt: '#c8c4cc',
    bg: '#2a2430',
  },
  // レッド・サークルの用心棒。尋問される相手
  bouncer: {
    skin: '#b8845e',
    hair: '#1e1a16',
    style: 'bald',
    beard: '#2a221c',
    cloth: '#1e1e26',
    shirt: '#8a8894',
    bg: '#3a1420',
  },
};

// ---------------------------------------------------------------- 描画

function drawFace(buf: PixelBuf, f: FaceSpec): void {
  const cx = PORTRAIT / 2;
  const skinD = shade(f.skin, 0.76);
  const skinL = shade(f.skin, 1.14);
  const hairL = shade(f.hair, 1.35);
  const hairD = shade(f.hair, 0.65);

  // 背景。上が明るく下が暗いだけの単純な段。
  // 顔より明らかに暗くしておかないと、輪郭が背景に溶ける
  for (let y = 0; y < PORTRAIT; y++) {
    const t = y / PORTRAIT;
    const c = mix(shade(f.bg, 1.1), shade(f.bg, 0.45), t);
    buf.rect(0, y, PORTRAIT, 1, c);
  }

  // ---- 肩と胴 ----
  const shoulderY = 39;
  buf.ellipse(cx, shoulderY + 8, 20, 11, 0, f.cloth);
  buf.ellipse(cx, shoulderY + 7, 19, 9, 0, shade(f.cloth, 1.16));
  // 襟元のシャツ
  buf.oriented(cx, shoulderY + 5, 5, 4, Math.PI / 2, f.shirt);
  // 襟。上着の V
  buf.line(cx - 7, shoulderY + 1, cx - 2, shoulderY + 10, shade(f.cloth, 0.6));
  buf.line(cx - 6, shoulderY + 1, cx - 1, shoulderY + 10, shade(f.cloth, 0.6));
  buf.line(cx + 7, shoulderY + 1, cx + 2, shoulderY + 10, shade(f.cloth, 0.6));
  buf.line(cx + 6, shoulderY + 1, cx + 1, shoulderY + 10, shade(f.cloth, 0.6));
  if (f.tie) {
    buf.rect(cx - 1, shoulderY + 4, 3, 2, f.tie);
    buf.oriented(cx + 0.5, shoulderY + 9, 4, 2, Math.PI / 2, f.tie);
  }

  // ---- 首 ----
  buf.rect(cx - 4, 32, 8, 8, skinD);

  const fy = 24;

  // ---- 髪の後ろ側 ----
  // 顔より先に置く。後から置くと顔が髪で埋まって表情が消える
  switch (f.style) {
    case 'long':
      // 肩まで落ちる。左右に太い房
      buf.ellipse(cx, fy - 4, 15, 15, 0, f.hair);
      buf.ellipse(cx - 13, fy + 6, 4, 14, 0, f.hair);
      buf.ellipse(cx + 13, fy + 6, 4, 14, 0, f.hair);
      break;
    case 'bob':
      buf.ellipse(cx, fy - 4, 15, 14, 0, f.hair);
      buf.ellipse(cx - 13, fy + 2, 4, 10, 0, f.hair);
      buf.ellipse(cx + 13, fy + 2, 4, 10, 0, f.hair);
      break;
    default:
      buf.ellipse(cx, fy - 4, 14, 13, 0, f.hair);
      break;
  }

  // ---- 顔 ----
  buf.ellipse(cx, fy, 12, 14, 0, f.skin);
  // 顎を少し細く
  buf.ellipse(cx, fy + 9, 8, 6, 0, f.skin);
  // 頬のこけ
  if (f.gaunt) {
    buf.ellipse(cx - 9, fy + 3, 3, 5, 0, skinD);
    buf.ellipse(cx + 9, fy + 3, 3, 5, 0, skinD);
  }
  // 額のハイライト
  buf.ellipse(cx, fy - 6, 8, 4, 0, skinL);

  // ---- 髪の手前側。生え際と前髪だけ ----
  switch (f.style) {
    case 'long':
      buf.ellipse(cx, fy - 10, 12, 5, 0, f.hair);
      buf.ellipse(cx, fy - 11, 10, 3, 0, hairL);
      // 額に斜めに落ちる前髪
      buf.ellipse(cx - 6, fy - 6, 5, 3, -0.35, f.hair);
      break;
    case 'bob':
      buf.ellipse(cx, fy - 10, 12, 5, 0, f.hair);
      buf.ellipse(cx, fy - 11, 10, 3, 0, hairL);
      break;
    case 'slick':
      // 撫でつけ。分け目を 1px 入れる
      buf.ellipse(cx, fy - 10, 12, 5, 0, f.hair);
      buf.ellipse(cx, fy - 11, 11, 3, 0, hairL);
      buf.line(cx - 4, fy - 14, cx - 6, fy - 7, hairD);
      break;
    case 'short':
      buf.ellipse(cx, fy - 10, 12, 5, 0, f.hair);
      buf.ellipse(cx, fy - 12, 10, 3, 0, hairL);
      break;
    case 'crop':
      buf.ellipse(cx, fy - 11, 11, 4, 0, f.hair);
      break;
    case 'bald':
      // 生え際が後退している。側頭部だけ残る
      buf.ellipse(cx, fy - 11, 11, 3, 0, f.skin);
      buf.ellipse(cx - 11, fy - 5, 3, 6, 0, f.hair);
      buf.ellipse(cx + 11, fy - 5, 3, 6, 0, f.hair);
      break;
  }

  // ---- 眉 ----
  const brow = shade(f.hair, 0.85);
  buf.oriented(cx - 5.5, fy - 3, 3.2, 1, -0.12, brow);
  buf.oriented(cx + 5.5, fy - 3, 3.2, 1, 0.12, brow);

  // ---- 目 ----
  const eye = f.eye ?? '#241c18';
  buf.rect(cx - 7, fy, 4, 2, '#efe6dc');
  buf.rect(cx + 3, fy, 4, 2, '#efe6dc');
  buf.rect(cx - 6, fy, 2, 2, eye);
  buf.rect(cx + 4, fy, 2, 2, eye);
  // 目の下の影。これがあるだけで顔が引き締まる
  buf.rect(cx - 7, fy + 2, 4, 1, skinD);
  buf.rect(cx + 3, fy + 2, 4, 1, skinD);

  // ---- 鼻 ----
  buf.rect(cx - 1, fy + 3, 2, 3, skinD);
  buf.rect(cx - 1, fy + 6, 3, 1, shade(f.skin, 0.6));

  // ---- 口と髭 ----
  if (f.beard) {
    // 顎鬚。輪郭に沿って
    buf.ellipse(cx, fy + 9, 8, 5, 0, f.beard);
    buf.ellipse(cx, fy + 7, 5, 2, 0, shade(f.beard, 1.2));
    buf.rect(cx - 2, fy + 8, 5, 1, shade(f.skin, 0.45));
    // 頬の生え際
    buf.ellipse(cx - 9, fy + 4, 2, 4, 0, f.beard);
    buf.ellipse(cx + 9, fy + 4, 2, 4, 0, f.beard);
  } else {
    buf.rect(cx - 2, fy + 9, 5, 1, shade(f.skin, 0.5));
  }

  finishPortrait(buf);
}

/**
 * 仕上げ。
 *
 * 背景まで塗り潰してあるので、スプライト側で使っている outline や rimLight
 * （＝透明な縁を探す処理）はここでは何も起こらない。
 * 代わりに「左上から暖色、右下は寒色に沈む」を直接掛けて、
 * キャラクターのスプライトと同じ二色の陰影に揃える。
 */
function finishPortrait(buf: PixelBuf): void {
  const warm = hexOf(WARM_RIM);
  const cool = hexOf(COOL_RIM);
  for (let y = 0; y < PORTRAIT; y++) {
    for (let x = 0; x < PORTRAIT; x++) {
      // 左上ほど 1、右下ほど -1
      const t = 1 - (x / PORTRAIT + y / PORTRAIT);
      const c = t > 0 ? warm : cool;
      const amt = Math.min(0.16, Math.abs(t) * 0.16);
      const p = (y * PORTRAIT + x) * 4;
      buf.data[p] = buf.data[p] + (c[0] - buf.data[p]) * amt;
      buf.data[p + 1] = buf.data[p + 1] + (c[1] - buf.data[p + 1]) * amt;
      buf.data[p + 2] = buf.data[p + 2] + (c[2] - buf.data[p + 2]) * amt;
    }
  }
  // 外周 1px を暗く締める。枠の中に収まって見える
  for (let i = 0; i < PORTRAIT; i++) {
    buf.setHex(i, 0, OUTLINE);
    buf.setHex(i, PORTRAIT - 1, OUTLINE);
    buf.setHex(0, i, OUTLINE);
    buf.setHex(PORTRAIT - 1, i, OUTLINE);
  }
}

function hexOf(h: string): [number, number, number] {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** 犬。人間と同じ枠に収まるよう、正面から見た顔にする */
function drawDog(buf: PixelBuf): void {
  const cx = PORTRAIT / 2;
  const fy = 25;
  const fur = '#c08a4a';
  const furD = '#8a5c2c';
  const furL = '#e0b070';
  const ear = '#6a3c1c';

  for (let y = 0; y < PORTRAIT; y++) {
    buf.rect(0, y, PORTRAIT, 1, mix('#3a4a34', '#1a2418', y / PORTRAIT));
  }

  // 胴
  buf.ellipse(cx, 44, 16, 8, 0, furD);
  // 垂れ耳。ビーグルの特徴なので大きく
  buf.ellipse(cx - 12, fy + 4, 5, 10, 0.15, ear);
  buf.ellipse(cx + 12, fy + 4, 5, 10, -0.15, ear);
  // 頭
  buf.ellipse(cx, fy, 11, 10, 0, fur);
  buf.ellipse(cx, fy - 4, 9, 5, 0, furL);
  // 白い鼻筋
  buf.oriented(cx, fy + 2, 8, 2.5, Math.PI / 2, '#f0e4d0');
  // 鼻づら
  buf.ellipse(cx, fy + 8, 5, 4, 0, '#f0e4d0');
  buf.ellipse(cx, fy + 9, 2.6, 2, 0, '#241a16');
  buf.rect(cx - 1, fy + 11, 2, 2, '#241a16');
  // 目
  buf.circle(cx - 5, fy, 2.2, '#1a1210');
  buf.circle(cx + 5, fy, 2.2, '#1a1210');
  buf.setHex(cx - 6, fy - 1, '#ffffff');
  buf.setHex(cx + 4, fy - 1, '#ffffff');

  finishPortrait(buf);
}

const cache = new Map<string, HTMLCanvasElement>();

/** 顔グラを返す。未知の名前なら null（会話は名前だけで出す） */
export function portrait(who: string): HTMLCanvasElement | null {
  if (who === 'narrator' || who === '') return null;
  const hit = cache.get(who);
  if (hit) return hit;

  const buf = new PixelBuf(PORTRAIT, PORTRAIT);
  if (who === 'daisy' || who === 'dog') drawDog(buf);
  else {
    const spec = FACES[who];
    if (!spec) return null;
    drawFace(buf, spec);
  }
  const c = buf.toCanvas();
  cache.set(who, c);
  return c;
}

/** その名前の顔が用意されているか（tests/story.test.ts が使う） */
export function hasPortrait(who: string): boolean {
  return who === 'narrator' || who === 'daisy' || who === 'dog' || who in FACES;
}

export function clearPortraitCache(): void {
  cache.clear();
}
