/**
 * ブラウザ実機スモークテスト。
 * 実際にキーとマウスを入力してゲームを動かし、
 * 例外ゼロ・描画あり・戦闘が成立することを確認する。
 *
 *   node smoke.mjs <出力パスの接頭辞>
 * 事前に `npm run dev` が :5173 で動いていること。
 */
import { chromium } from 'playwright';
import fs from 'node:fs';

const OUT = process.argv[2] ?? 'shot';
const errors = [];
const logs = [];

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();

page.on('console', (m) => {
  logs.push(`[${m.type()}] ${m.text()}`);
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}\n${e.stack ?? ''}`));

await page.goto('http://localhost:5173/', { waitUntil: 'load' });
await page.waitForTimeout(1200);

const canvas = await page.$('#game');
if (!canvas) throw new Error('canvas #game not found');
const box = await canvas.boundingBox();
const cx = box.x + box.width / 2;
const cy = box.y + box.height / 2;

const shot = (n) => page.screenshot({ path: `${OUT}-${n}.png` });

// ---- 最初のクリックはポインタロックの取得に使われる ----
// ヘッドレスではロックが成立しないため、少し待って
// カーソル方式へフォールバックさせる
await page.mouse.move(cx + 200, cy);
await page.mouse.click(cx + 200, cy);
await page.waitForTimeout(1000);
await shot('01-start');

// 上へ移動してドアの高さまで行く
await page.keyboard.down('KeyW');
await page.waitForTimeout(1500);
await page.keyboard.up('KeyW');
// ドアへ寄る
await page.keyboard.down('KeyD');
await page.waitForTimeout(500);
await page.keyboard.up('KeyD');
await page.waitForTimeout(200);
await shot('02-at-door');
// ドアキック
await page.keyboard.press('Space');
await page.waitForTimeout(500);
await shot('03-door-kick');

// ---- 交戦の多いエリアへ飛ぶ（] でエリア送り）----
await page.keyboard.press('BracketRight');
await page.keyboard.press('BracketRight');
await page.keyboard.press('BracketRight');
await page.waitForTimeout(600);
await shot('04-main-floor');

// SMG を持って撃ちながら前進する
await page.mouse.move(cx + 260, cy - 120);
await page.keyboard.down('KeyW');
await page.mouse.down();
await page.waitForTimeout(1800);
await page.mouse.up();
await page.keyboard.up('KeyW');
await page.waitForTimeout(400);
await shot('05-firefight');

// スーツガード
await page.mouse.down({ button: 'right' });
await page.waitForTimeout(900);
await shot('06-guard');
await page.mouse.up({ button: 'right' });

// 俯瞰
await page.keyboard.down('Tab');
await page.waitForTimeout(900);
await shot('07-overview');
await page.keyboard.up('Tab');
await page.waitForTimeout(400);

// デバッグ表示
await page.keyboard.press('F1');
await page.waitForTimeout(600);
await shot('08-debug');
await page.keyboard.press('F1');
await page.waitForTimeout(200);

// さらに撃ち合う
await page.mouse.move(cx + 200, cy);
await page.mouse.down();
await page.waitForTimeout(2500);
await page.mouse.up();
await page.waitForTimeout(500);
await shot('09-aftermath');

// エディタ
await page.keyboard.press('F2');
await page.waitForTimeout(800);
await shot('10-editor');
await page.keyboard.press('F2');
await page.waitForTimeout(400);

// ---- 検証 ----
const stats = await page.evaluate(() => {
  const c = document.getElementById('game');
  const g = c.getContext('2d');
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let nonBlack = 0;
  let sum = 0;
  let n = 0;
  for (let i = 0; i < d.length; i += 4 * 97) {
    const v = d[i] + d[i + 1] + d[i + 2];
    sum += v;
    n++;
    if (v > 30) nonBlack++;
  }
  return { samples: n, litRatio: nonBlack / n, avg: sum / n };
});

fs.writeFileSync(`${OUT}-console.txt`, logs.join('\n'));
console.log('CANVAS   ', JSON.stringify(stats));
console.log('ERRORS   ', errors.length);
for (const e of errors) console.log('  ' + e);

let ok = errors.length === 0;
if (stats.litRatio < 0.3) {
  console.log('FAIL: 画面がほぼ真っ黒（描画されていない）');
  ok = false;
}

await browser.close();
process.exit(ok ? 0 : 1);
