/**
 * 会話用の顔グラフィック。64x64 のドット絵をコードで焼く。
 *
 * 参考にしているのは Hotline Miami の顔グラで、特徴は
 *
 *   - 背景を持たず、太い黒の輪郭だけで抜けている
 *   - 肌は 4 階調まで。中間色を作らず、境界を硬いまま残す
 *   - 目だけが極端に明るい（白目 + 蛍光緑の虹彩）
 *   - 皺・鼻唇溝・歯を黒い線で直接描き込む
 *
 * 前の版は背景を塗り潰していたため outline が一切効かず、
 * 顔が暗い塊に見えていた。ここでは背景を透明のまま残し、
 * 最後に 2px の黒縁を回すことで、拡大しても輪郭が崩れないようにする。
 *
 * 会話中は 2〜3 倍に拡大して画面右へ大きく置く。基準を 64 にしてあるのは
 * 3 倍で 192px になり、内部バッファ（高さ 270）のちょうど 7 割に収まるため。
 */

import { PixelBuf, shade } from './pixel';

export const PORTRAIT = 64;

/** 輪郭。完全な黒にすると硬すぎるので、わずかに赤紫を混ぜる */
const INK = '#140a12';

type HairStyle = 'long' | 'short' | 'slick' | 'bald' | 'bob' | 'crop' | 'dread';
type MouthKind = 'flat' | 'grim' | 'teeth' | 'open' | 'smirk';

interface FaceSpec {
  skin: string;
  hair: string;
  style: HairStyle;
  /** 髭。無ければ省略 */
  beard?: string;
  /** 襟元 */
  cloth: string;
  /** 目の虹彩。既定は蛍光緑 */
  eye?: string;
  /** 口 */
  mouth?: MouthKind;
  /** 皺の量 0..2。老けているほど大きく */
  age?: number;
  /** 眼鏡 */
  glasses?: string;
  /** 頬のこけ */
  gaunt?: boolean;
}

/**
 * 登場人物。
 * 肌と髪の色だけで見分けが付くよう、隣り合う人物の色は必ずずらしてある。
 */
const FACES: Record<string, FaceSpec> = {
  john: {
    skin: '#e8a074',
    hair: '#1c1410',
    style: 'long',
    beard: '#2a1c14',
    cloth: '#1a1828',
    mouth: 'flat',
    age: 1,
    gaunt: true,
  },
  helen: {
    skin: '#f4c098',
    hair: '#c08840',
    style: 'bob',
    cloth: '#c8a878',
    mouth: 'smirk',
    age: 0,
  },
  winston: {
    skin: '#e8b088',
    hair: '#d8d4cc',
    style: 'slick',
    beard: '#c0bcb0',
    cloth: '#2c2838',
    mouth: 'smirk',
    age: 2,
  },
  charon: {
    skin: '#8a5a38',
    hair: '#141010',
    style: 'crop',
    cloth: '#20202c',
    mouth: 'flat',
    age: 0,
  },
  marcus: {
    skin: '#e0a878',
    hair: '#e0dcd4',
    style: 'short',
    beard: '#c8c4bc',
    cloth: '#343c42',
    mouth: 'grim',
    age: 2,
    gaunt: true,
  },
  viggo: {
    skin: '#dc9c70',
    hair: '#8a8078',
    style: 'bald',
    beard: '#7a7068',
    cloth: '#281e26',
    mouth: 'teeth',
    age: 2,
    gaunt: true,
  },
  iosef: {
    skin: '#f0b488',
    hair: '#d8b060',
    style: 'crop',
    cloth: '#2a2438',
    mouth: 'open',
    age: 0,
  },
  perkins: {
    skin: '#eeb490',
    hair: '#3a2820',
    style: 'bob',
    cloth: '#222c2a',
    mouth: 'smirk',
    age: 0,
  },
  aurelio: {
    skin: '#c88850',
    hair: '#221a12',
    style: 'crop',
    beard: '#2c2018',
    cloth: '#3a3a42',
    mouth: 'grim',
    age: 1,
  },
  thug: {
    skin: '#dc9868',
    hair: '#2a2018',
    style: 'crop',
    cloth: '#24242c',
    mouth: 'teeth',
    age: 0,
  },
  bouncer: {
    skin: '#c8925e',
    hair: '#1e1a16',
    style: 'bald',
    beard: '#2a221c',
    cloth: '#1e1e26',
    mouth: 'open',
    age: 1,
  },
  /** レッド・サークルの客。悲鳴を上げて逃げる側 */
  guest: {
    skin: '#f0bc98',
    hair: '#5a3a28',
    style: 'dread',
    cloth: '#8a3a5a',
    mouth: 'open',
    age: 0,
  },
  guest2: {
    skin: '#a06a42',
    hair: '#241a14',
    style: 'crop',
    cloth: '#207a68',
    mouth: 'open',
    age: 0,
  },
  guest3: {
    skin: '#f4c8a0',
    hair: '#3a2c22',
    style: 'bob',
    cloth: '#8a7020',
    mouth: 'open',
    age: 0,
  },
  /** 動物病院の獣医 */
  vet: {
    skin: '#e8b894',
    hair: '#8a6a48',
    style: 'bob',
    cloth: '#d8e4dc',
    mouth: 'smirk',
    age: 1,
    glasses: '#3a4a52',
  },
};

// ---------------------------------------------------------------- 描画

const CX = 32;
/** 頭頂と顎。この 2 つで全部の比率が決まる */
const TOP = 6;
const CHIN = 54;
const HH = CHIN - TOP;

const BROW_Y = Math.round(TOP + HH * 0.42);
const EYE_Y = Math.round(TOP + HH * 0.48);
const NOSE_Y = Math.round(TOP + HH * 0.68);
const MOUTH_Y = Math.round(TOP + HH * 0.8);

function drawFace(buf: PixelBuf, f: FaceSpec): void {
  const skin = f.skin;
  const skinL = shade(skin, 1.14);
  const skinD = shade(skin, 0.8);
  const skinDD = shade(skin, 0.62);
  const hairL = shade(f.hair, 1.4);
  const hairD = shade(f.hair, 0.6);
  const headCY = TOP + HH * 0.44;

  // ---- 首と襟 ----
  // 顔より必ず暗くする。顎の輪郭が首に溶けると顔が四角く見える
  buf.rect(CX - 9, CHIN - 8, 18, 12, skinDD);
  buf.ellipse(CX, 63, 24, 9, 0, f.cloth);
  buf.ellipse(CX, 62, 20, 6, 0, shade(f.cloth, 1.25));

  // ---- 髪の後ろ側。顔より先に置く ----
  switch (f.style) {
    case 'long':
      buf.ellipse(CX, headCY - 2, 21, 22, 0, f.hair);
      buf.ellipse(CX - 18, headCY + 12, 6, 18, 0, f.hair);
      buf.ellipse(CX + 18, headCY + 12, 6, 18, 0, f.hair);
      break;
    case 'dread':
      buf.ellipse(CX, headCY - 2, 22, 22, 0, f.hair);
      for (let i = -3; i <= 3; i++) {
        buf.ellipse(CX + i * 6, headCY + 16, 3, 14, i * 0.06, f.hair);
      }
      break;
    case 'bob':
      buf.ellipse(CX, headCY - 2, 21, 21, 0, f.hair);
      buf.ellipse(CX - 18, headCY + 6, 5, 13, 0, f.hair);
      buf.ellipse(CX + 18, headCY + 6, 5, 13, 0, f.hair);
      break;
    case 'bald':
      // 側頭部だけ残す
      buf.ellipse(CX - 17, headCY + 4, 4, 9, 0, f.hair);
      buf.ellipse(CX + 17, headCY + 4, 4, 9, 0, f.hair);
      break;
    default:
      buf.ellipse(CX, headCY - 3, 20, 20, 0, f.hair);
      break;
  }

  // ---- 耳 ----
  buf.ellipse(CX - 19, EYE_Y + 4, 3.5, 6, 0, skinD);
  buf.ellipse(CX + 19, EYE_Y + 4, 3.5, 6, 0, skinD);
  buf.setHex(CX - 19, EYE_Y + 4, skinDD);
  buf.setHex(CX + 19, EYE_Y + 4, skinDD);

  // ---- 頭蓋と顎 ----
  buf.ellipse(CX, TOP + 20, 19, 20, 0, skin);
  buf.ellipse(CX, TOP + 32, 16, 15, 0, skin);
  buf.ellipse(CX, CHIN - 7, 9.5, 7, 0, skin);

  // ---- 陰。右下へ落とす。中間色を作らず塊で置く ----
  buf.ellipse(CX + 12, TOP + 26, 8, 15, 0, skinD);
  buf.ellipse(CX + 15, TOP + 20, 5, 9, 0, skinDD);
  buf.ellipse(CX, CHIN - 3, 11, 4, 0, skinD);
  if (f.gaunt) {
    buf.ellipse(CX - 12, NOSE_Y - 3, 4, 7, 0.2, skinD);
    buf.ellipse(CX + 12, NOSE_Y - 3, 4, 7, -0.2, skinDD);
  }

  // ---- 明。左上から。額と鼻梁と頬骨 ----
  buf.ellipse(CX - 4, TOP + 11, 11, 6, 0, skinL);
  buf.oriented(CX - 1, NOSE_Y - 7, 8, 2, Math.PI / 2, skinL);
  buf.ellipse(CX - 11, EYE_Y + 7, 5, 4, 0, skinL);

  // ---- 髪の手前側。生え際と前髪 ----
  switch (f.style) {
    case 'long':
      buf.ellipse(CX, TOP + 6, 18, 7, 0, f.hair);
      buf.ellipse(CX - 6, TOP + 9, 10, 5, -0.4, f.hair);
      buf.ellipse(CX - 2, TOP + 4, 13, 3, 0, hairL);
      buf.line(CX + 8, TOP + 3, CX + 15, TOP + 12, hairD);
      break;
    case 'dread':
      buf.ellipse(CX, TOP + 5, 19, 7, 0, f.hair);
      buf.ellipse(CX - 3, TOP + 3, 14, 3, 0, hairL);
      break;
    case 'bob':
      buf.ellipse(CX, TOP + 6, 18, 7, 0, f.hair);
      buf.ellipse(CX - 2, TOP + 4, 14, 3, 0, hairL);
      break;
    case 'slick':
      buf.ellipse(CX, TOP + 5, 18, 6, 0, f.hair);
      buf.ellipse(CX, TOP + 3, 16, 3, 0, hairL);
      // 撫でつけの筋。本数を絞らないと縞模様に見える
      for (let i = -2; i <= 2; i++) buf.line(CX + i * 7, TOP + 1, CX + i * 8, TOP + 8, hairD);
      break;
    case 'short':
      buf.ellipse(CX, TOP + 6, 18, 6, 0, f.hair);
      buf.ellipse(CX - 2, TOP + 3, 13, 3, 0, hairL);
      break;
    case 'crop':
      buf.ellipse(CX, TOP + 5, 18, 5, 0, f.hair);
      buf.ellipse(CX - 3, TOP + 3, 11, 2, 0, hairL);
      break;
    case 'bald':
      // 生え際が後退している。額が広い
      buf.ellipse(CX, TOP + 8, 18, 8, 0, skin);
      buf.ellipse(CX - 4, TOP + 8, 10, 5, 0, skinL);
      break;
  }

  // ---- 額の皺 ----
  // 拡大して見るので、暗い色で引くと縞模様になってしまう。
  // 肌より一段だけ暗い色で、間隔を空けて引く
  const age = f.age ?? 0;
  const wrinkle = shade(skin, 0.76);
  if (age >= 1) {
    for (let i = 0; i < age; i++) {
      const y = TOP + 15 + i * 4;
      buf.line(CX - 9, y, CX - 3, y - 1, wrinkle);
      buf.line(CX - 2, y - 1, CX + 8, y, wrinkle);
    }
  }

  // ---- 眉。太く、目にかぶさるくらい低く ----
  const brow = shade(f.hair, 0.7);
  for (let i = 0; i < 3; i++) {
    buf.oriented(CX - 9, BROW_Y + i, 7, 0.6, -0.14, brow);
    buf.oriented(CX + 9, BROW_Y + i, 7, 0.6, 0.14, brow);
  }
  // 眉間の縦皺。これがあるだけで表情が険しくなる
  if (age >= 1) {
    buf.rect(CX - 2, BROW_Y - 1, 1, 4, skinDD);
    buf.rect(CX + 1, BROW_Y - 1, 1, 4, skinDD);
  }

  // ---- 目 ----
  const iris = f.eye ?? '#2ee04a';
  const irisD = shade(iris, 0.55);
  for (const s of [-1, 1]) {
    const ex = CX + s * 9;
    // 眼窩の影
    buf.ellipse(ex, EYE_Y + 1, 7, 5, 0, skinDD);
    // 白目
    buf.ellipse(ex, EYE_Y + 1, 6, 3.4, 0, '#f4ece0');
    // 虹彩と瞳
    buf.circle(ex, EYE_Y + 1, 3.0, irisD);
    buf.circle(ex, EYE_Y + 1, 2.2, iris);
    buf.rect(ex - 1, EYE_Y, 2, 2, '#100c14');
    buf.setHex(ex - 2, EYE_Y - 1, '#ffffff');
    // 上瞼。黒く太く落とす
    buf.oriented(ex, EYE_Y - 2, 6.5, 1, s * 0.1, INK);
    // 下瞼のたるみ
    buf.oriented(ex, EYE_Y + 5, 5, 0.6, s * -0.08, skinDD);
  }

  if (f.glasses) {
    for (const s of [-1, 1]) {
      const ex = CX + s * 9;
      buf.ellipse(ex, EYE_Y + 1, 8, 6, 0, f.glasses);
      buf.ellipse(ex, EYE_Y + 1, 6.5, 4.6, 0, '#dff0f8');
      buf.circle(ex, EYE_Y + 1, 2.2, iris);
      buf.rect(ex - 1, EYE_Y, 2, 2, '#100c14');
    }
    buf.rect(CX - 2, EYE_Y, 4, 2, f.glasses);
    buf.rect(CX - 19, EYE_Y - 1, 4, 2, f.glasses);
    buf.rect(CX + 15, EYE_Y - 1, 4, 2, f.glasses);
  }

  // ---- 鼻 ----
  buf.oriented(CX + 2, NOSE_Y - 6, 7, 1.4, Math.PI / 2, skinD);
  buf.ellipse(CX, NOSE_Y, 4, 3, 0, skinL);
  buf.rect(CX - 4, NOSE_Y + 1, 2, 2, skinDD);
  buf.rect(CX + 3, NOSE_Y + 1, 2, 2, skinDD);
  buf.rect(CX - 3, NOSE_Y + 3, 7, 1, shade(skin, 0.5));

  // ---- 鼻唇溝。老けているほど深い ----
  if (age >= 1) {
    buf.line(CX - 6, NOSE_Y + 1, CX - 8, MOUTH_Y + 2, skinDD);
    buf.line(CX + 6, NOSE_Y + 1, CX + 8, MOUTH_Y + 2, skinDD);
  }

  // ---- 口 ----
  drawMouth(buf, f.mouth ?? 'flat', skinDD);

  // ---- 髭 ----
  if (f.beard) {
    const b = f.beard;
    // 顎から頬へ。口の周りは抜く
    buf.ellipse(CX, MOUTH_Y + 5, 11, 7, 0, b);
    buf.ellipse(CX - 12, MOUTH_Y - 2, 3, 7, 0, b);
    buf.ellipse(CX + 12, MOUTH_Y - 2, 3, 7, 0, b);
    buf.ellipse(CX, MOUTH_Y + 3, 6, 2, 0, shade(b, 1.25));
    // 口髭
    buf.ellipse(CX, MOUTH_Y - 2, 7, 2, 0, b);
    drawMouth(buf, f.mouth ?? 'flat', skinDD);
  }

  // ---- 輪郭。2 回回して 2px にする ----
  buf.outline(INK);
  buf.outline(INK);
}

function drawMouth(buf: PixelBuf, kind: MouthKind, dark: string): void {
  const y = MOUTH_Y;
  switch (kind) {
    case 'flat':
      buf.rect(CX - 6, y, 12, 1, INK);
      buf.rect(CX - 5, y + 1, 10, 1, dark);
      break;
    case 'grim':
      buf.line(CX - 7, y - 1, CX, y + 1, INK);
      buf.line(CX, y + 1, CX + 7, y - 1, INK);
      buf.rect(CX - 5, y + 2, 10, 1, dark);
      break;
    case 'smirk':
      buf.line(CX - 7, y + 1, CX + 1, y, INK);
      buf.line(CX + 1, y, CX + 7, y - 2, INK);
      buf.rect(CX + 5, y - 3, 2, 2, dark);
      break;
    case 'teeth':
      // 食いしばり。歯を白い列で描く
      buf.rect(CX - 8, y - 2, 16, 6, INK);
      for (let i = 0; i < 6; i++) buf.rect(CX - 7 + i * 3, y - 1, 2, 4, '#e8e4d8');
      buf.rect(CX - 8, y + 4, 16, 1, dark);
      break;
    case 'open':
      // 叫んでいる
      buf.ellipse(CX, y + 2, 7, 5, 0, INK);
      buf.rect(CX - 5, y - 1, 10, 2, '#e8e4d8');
      buf.ellipse(CX, y + 5, 3, 2, 0, '#7a2030');
      break;
  }
}

/** 犬。人間と同じ枠に収める */
function drawDog(buf: PixelBuf): void {
  const fur = '#d08a44';
  const furD = '#8a5424';
  const furL = '#f0b870';
  const ear = '#5a3418';
  const cy = 30;

  // 胴
  buf.ellipse(CX, 60, 22, 10, 0, furD);
  // 垂れ耳
  buf.ellipse(CX - 17, cy + 6, 7, 15, 0.12, ear);
  buf.ellipse(CX + 17, cy + 6, 7, 15, -0.12, ear);
  buf.ellipse(CX - 17, cy + 2, 4, 8, 0.12, shade(ear, 1.3));
  // 頭
  buf.ellipse(CX, cy, 15, 14, 0, fur);
  buf.ellipse(CX - 3, cy - 6, 11, 6, 0, furL);
  buf.ellipse(CX + 9, cy + 2, 5, 9, 0, furD);
  // 白い鼻筋
  buf.oriented(CX, cy + 5, 11, 3.5, Math.PI / 2, '#f4e8d4');
  // 鼻づら
  buf.ellipse(CX, cy + 13, 7, 5, 0, '#f4e8d4');
  buf.ellipse(CX, cy + 15, 3.4, 2.6, 0, '#1c1412');
  buf.rect(CX - 1, cy + 18, 2, 3, '#1c1412');
  buf.line(CX - 5, cy + 20, CX, cy + 19, '#1c1412');
  buf.line(CX + 5, cy + 20, CX, cy + 19, '#1c1412');
  // 目。人間と同じ蛍光緑
  for (const s of [-1, 1]) {
    const ex = CX + s * 7;
    buf.circle(ex, cy, 3.6, '#1a1210');
    buf.circle(ex, cy, 2.4, '#3aa838');
    buf.rect(ex - 1, cy - 1, 2, 2, '#100c14');
    buf.setHex(ex - 2, cy - 2, '#ffffff');
  }
  buf.outline(INK);
  buf.outline(INK);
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
