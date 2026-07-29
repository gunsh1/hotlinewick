/**
 * ブラウン管の質感。
 *
 * ドット絵にしただけでは「解像度の低い今のゲーム」に見える。
 * 当時のゲームの記憶に効いているのは解像度そのものより、
 *
 *   走査線 / 粒子 / 蛍光灯の明滅 / 端の色ずれ
 *
 * の 4 つなので、それを後段で足す。
 *
 * 走査線だけは**表示キャンバス側**に描く。内部バッファ（高さ 270）へ
 * 1px おきに線を引くと、ゲームの絵の半分が消えてしまうため。
 * 粒子と明滅は内部バッファ側でよく、そのほうがドットに乗って馴染む。
 */

let scanCanvas: HTMLCanvasElement | null = null;
let scanPattern: CanvasPattern | null = null;
let scanPeriod = 0;
let scanAlpha = 0;

/**
 * 走査線。period 表示ピクセルごとに 1 本の暗い線を引く。
 * パターンを作り直すのは period が変わった時だけ。
 */
export function drawScanlines(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  period: number,
  alpha: number,
): void {
  if (alpha <= 0 || period < 2) return;
  if (!scanCanvas || scanPeriod !== period || scanAlpha !== alpha) {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = period;
    const cc = c.getContext('2d');
    if (!cc) return;
    cc.fillStyle = `rgba(0,0,0,${alpha})`;
    cc.fillRect(0, period - 1, 1, 1);
    scanCanvas = c;
    scanPeriod = period;
    scanAlpha = alpha;
    scanPattern = ctx.createPattern(c, 'repeat');
  }
  if (!scanPattern) scanPattern = ctx.createPattern(scanCanvas, 'repeat');
  if (!scanPattern) return;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = scanPattern;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** 決定的なハッシュ。フレームごとに散り方が変わる */
function hash(i: number, f: number): number {
  let n = (i * 374761393 + f * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177) | 0;
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

/**
 * フィルムの粒子。明るい点と暗い点を同数まく。
 * 暗い点だけだと画面が汚れて見え、明るい点だけだと霞んで見える。
 */
export function drawGrain(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  time: number,
  amount: number,
): void {
  if (amount <= 0) return;
  const frame = Math.floor(time * 24);
  const n = Math.round(W * H * 0.006 * amount);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 0.1 + 0.12 * amount;
  for (let i = 0; i < n; i++) {
    const x = Math.floor(hash(i * 2, frame) * W);
    const y = Math.floor(hash(i * 2 + 1, frame) * H);
    ctx.fillStyle = (i & 1) === 0 ? '#ffffff' : '#000000';
    ctx.fillRect(x, y, 1, 1);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/**
 * 蛍光灯の明滅。
 *
 * 明るい場所ほど強く掛ける。等間隔で明滅させると呼吸のように見えるので、
 * 「たまに一瞬だけ落ちて、すぐ戻る」不規則な形にする。
 * 落ちる瞬間には一段暗い帯も走らせる。
 */
export function drawFlicker(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  time: number,
  amount: number,
): void {
  if (amount <= 0) return;

  // 3 つの周期の合成。どれも素数比なので同じ形が繰り返さない
  const s =
    Math.sin(time * 11.3) * 0.5 + Math.sin(time * 27.7) * 0.3 + Math.sin(time * 3.1) * 0.2;
  // 上側に張り付き、たまに深く落ちる
  const dip = Math.max(0, -s - 0.35) * 1.6;
  const lift = Math.max(0, s - 0.2) * 0.5;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (lift > 0.001) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(0.3, lift * amount);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
  }
  if (dip > 0.001) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = Math.min(0.6, dip * amount);
    ctx.fillStyle = '#6a7080';
    ctx.fillRect(0, 0, W, H);
    // 落ちた瞬間に走る帯
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = Math.min(0.35, dip * amount * 0.6);
    ctx.fillStyle = '#000000';
    const y = Math.floor(((time * 320) % (H + 40)) - 20);
    ctx.fillRect(0, y, W, 6);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.restore();
}
