/**
 * ブラウザ実機スモークテスト。
 *
 * 実際にキーとマウスを入力してゲームを動かし、
 * 例外ゼロ・描画あり・物語が進むことを確認する。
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
// 前回の進行が残っていると章選択の状態が変わる。毎回まっさらから
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(1200);

const canvas = await page.$('#game');
if (!canvas) throw new Error('canvas #game not found');
const box = await canvas.boundingBox();
const cx = box.x + box.width / 2;
const cy = box.y + box.height / 2;

const shot = (n) => page.screenshot({ path: `${OUT}-${n}.png` });
const click = async () => {
  await page.mouse.down();
  await page.waitForTimeout(60);
  await page.mouse.up();
  await page.waitForTimeout(220);
};
/** 会話・カードを送りきる */
const advance = async (n = 12) => {
  for (let i = 0; i < n; i++) await click();
};

await page.mouse.move(cx, cy);

// ---- タイトルとチャプター選択 ----
await shot('01-title');
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(150);
await page.keyboard.press('ArrowUp');
await page.waitForTimeout(150);
await shot('02-chapters');

// 最初のクリックはポインタロックの取得に使われることがある
await click();
await page.waitForTimeout(600);
await click();
await page.waitForTimeout(600);

// ---- 第一章：幕間のカード → 自宅を歩く ----
await shot('03-card');
await advance(10);
await page.waitForTimeout(400);
await shot('04-house');

// 犬に話しかける（左クリック）
await page.keyboard.down('KeyA');
await page.keyboard.down('KeyW');
await page.waitForTimeout(500);
await page.keyboard.up('KeyA');
await page.keyboard.up('KeyW');
await page.waitForTimeout(200);
await click();
await page.waitForTimeout(400);
await shot('05-dialogue');
await advance(8);

// 寝室へ向かう
await page.keyboard.down('KeyW');
await page.waitForTimeout(1400);
await page.keyboard.up('KeyW');
await page.keyboard.down('KeyD');
await page.waitForTimeout(2600);
await page.keyboard.up('KeyD');
await page.waitForTimeout(400);
await shot('06-walk');

// ---- 章を送りながら各場面を見る ----
// カットシーン・ロビー・戦闘を順に踏む
const TOUR = [
  ['07-cutscene', 1],
  ['08-cellar', 1],
  ['09-defense', 1],
  ['10-defense2', 1],
  ['11-garage', 1],
  ['12-lobby', 1],
  ['13-club', 1],
  ['14-bath', 1],
  ['15-dance', 1],
  ['16-vip', 1],
  ['17-lobby2', 1],
  ['18-suite', 1],
  ['19-corridor', 1],
  ['20-lobby3', 1],
  ['21-nave', 1],
  ['22-vault', 1],
  ['23-street', 1],
  ['24-warehouse', 1],
  ['25-iosef', 1],
  ['26-marcus', 1],
  ['27-rain', 1],
  ['28-duel', 1],
  ['29-clinic', 1],
];
for (const [name] of TOUR) {
  await page.keyboard.press('BracketRight');
  await page.waitForTimeout(500);
  // カードや会話が出ていれば送る
  await advance(6);
  await page.waitForTimeout(300);
  await shot(name);
}

// ---- 戦闘の中身を確かめる ----
// 戦いのある章へ跳ぶ
await page.keyboard.press('F5');
await page.waitForTimeout(400);
await page.keyboard.press('ArrowDown');
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(200);
await click();
await page.waitForTimeout(500);
await advance(10);

await page.mouse.move(cx + 240, cy - 60);
await page.waitForTimeout(150);
await page.keyboard.down('KeyW');
await page.mouse.down();
await page.waitForTimeout(1800);
await page.mouse.up();
await page.keyboard.up('KeyW');
await page.waitForTimeout(400);
await shot('30-firefight');

// 右クリック長押し = 落とす / タップ = 拾う
await page.mouse.down({ button: 'right' });
await page.waitForTimeout(500);
await page.mouse.up({ button: 'right' });
await page.waitForTimeout(300);
await page.mouse.click(cx, cy, { button: 'right' });
await page.waitForTimeout(300);
await shot('31-pickup');

// Q 長押し = スーツガード
await page.keyboard.down('KeyQ');
await page.waitForTimeout(600);
await shot('32-guard');
await page.keyboard.up('KeyQ');

// Shift = 見渡す
await page.keyboard.down('ShiftLeft');
await page.waitForTimeout(800);
await shot('33-look');
await page.keyboard.up('ShiftLeft');

// F1 デバッグ表示
await page.keyboard.press('F1');
await page.waitForTimeout(500);
await shot('34-debug');
await page.keyboard.press('F1');

// Esc = ポーズ（操作一覧）
await page.keyboard.press('Escape');
await page.waitForTimeout(500);
await shot('35-pause');
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
await click();

// R = リスタート
await page.keyboard.press('KeyR');
await page.waitForTimeout(500);
await shot('36-restart');

// F2 エディタ
await page.keyboard.press('F2');
await page.waitForTimeout(800);
await shot('37-editor');
await page.keyboard.press('F2');
await page.waitForTimeout(400);

// ---- 入力の干渉 ----
// 左クリックは撃つ・会話を送る・やり直す、と場面によって意味が変わる。
// ある画面が使い切った一押しが、次の画面へ漏れて発砲にならないことを見る。
const setSmg = () =>
  page.evaluate(() => {
    const w = window.HW.game.world;
    w.player.weapon = { id: 'smg', ammo: 26, spareMags: 1 };
    return w.player.weapon.ammo;
  });
const ammo = () => page.evaluate(() => window.HW.game.world.player.weapon.ammo);

// 第二章の玄関ホール。最初に撃てるようになる場面
await page.evaluate(() => window.HW.game.startMission(1));
await page.waitForTimeout(300);
await advance(12);
await page.waitForTimeout(300);

await setSmg();
// 押しっぱなしで連射されることをまず確かめる（前提の確認）
await page.mouse.down();
await page.waitForTimeout(400);
const firing = await ammo();

// 押したまま、やり直す
await page.keyboard.press('Backspace');
await page.waitForTimeout(400);
await setSmg();
await page.waitForTimeout(400);
const heldAfterRestart = await ammo();

// 指を離してから押し直せば、また撃てる
await page.mouse.up();
await page.waitForTimeout(120);
await page.mouse.down();
await page.waitForTimeout(400);
const afterRelease = await ammo();
await page.mouse.up();
await shot('39-input');

// ---- クリアはクリックを要求せず、勝手に次へ行く ----
const areaBefore = await page.evaluate(() => window.HW.game.areaIndex);
await page.evaluate(() => {
  window.HW.game.world.cleared = true;
});
await page.waitForTimeout(2600);
const areaAfter = await page.evaluate(() => window.HW.game.areaIndex);

// ---- チート ----
// デバッグ表示を出している間だけ効く。閉じている間に押しても何も起きないこと、
// 開けば効くこと、無敵が実際に死を止めることを見る。
const cheatState = () => page.evaluate(() => window.HW.game.world.player.alive);

// 表示を閉じたまま G を押す（効いてはいけない）
await page.keyboard.press('KeyG');
await page.waitForTimeout(120);
const godWhileClosed = await page.evaluate(() => window.HW.game.showDebug);

// 右 Alt でデバッグ表示 → G で無敵
await page.keyboard.press('AltRight');
await page.waitForTimeout(150);
await page.keyboard.press('KeyG');
await page.waitForTimeout(150);
await shot('40-cheats');

// 無敵のまま、実際の死亡経路を踏ませる
const godOn = await page.evaluate(() => window.HW.cheats.god);
const aliveBefore = await cheatState();
await page.evaluate(() => window.HW.killPlayerForTest());
await page.waitForTimeout(150);
const aliveAfterGod = await cheatState();

// チートを全部戻す
await page.evaluate(() => window.HW.cheats.reset());
await page.keyboard.press('AltRight');
await page.waitForTimeout(150);

// ---- 血が壁に散るか ----
// 壁の手前で噴かせて、壁の層に何か残ることを見る。
// 「壁が近ければ壁にも散る」を距離で判定していないので、
// 実際に粒子が飛んで当たるところまで通らないと 0 のままになる
const wallBloodPixels = () =>
  page.evaluate(() => {
    const c = window.HW.game.renderer.effects.wallDecals;
    if (!c) return -1;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
    return n;
  });

// 第二章の玄関ホールへ。壁も敵もいることが分かっている場面を明示して選ぶ
// （章選択の並びは進行状況で変わるので、ここで当てにすると場面が揺れる）
const enterHall = async () => {
  await page.evaluate(() => window.HW.game.startMission(1));
  await page.waitForTimeout(400);
  await advance(12);
  await page.waitForTimeout(300);
  return page.evaluate(() => {
    const w = window.HW.game.world;
    return { walls: w.walls.length, enemies: w.enemies.filter((e) => e.alive).length };
  });
};

const scene = await enterHall();
const wallBloodBefore = await wallBloodPixels();
await page.evaluate(() => {
  const w = window.HW.game.world;
  const p = w.player;
  // 一番近い壁を探し、その手前から壁へ向けて噴かせる
  let best = null;
  let bd = 1e9;
  for (const r of w.walls) {
    const wx = r.x + r.w / 2;
    const wy = r.y + r.h / 2;
    const d = Math.hypot(wx - p.x, wy - p.y);
    if (d < bd) {
      bd = d;
      best = { x: wx, y: wy };
    }
  }
  if (!best) return;
  const a = Math.atan2(best.y - p.y, best.x - p.x);
  const sx = best.x - Math.cos(a) * 26;
  const sy = best.y - Math.sin(a) * 26;
  w.events.emitFx('blood', sx, sy, a, 1.6);
  w.events.emitFx('gore', sx, sy, a, 1.4);
});
await page.waitForTimeout(900);
const wallBloodAfter = await wallBloodPixels();
await shot('41-wallblood');

// ---- 素手のとどめは連打で決まる ----
// 押さえ込んだまま動けず、クリックの回数だけ進む
const finishState = () =>
  page.evaluate(() => {
    const p = window.HW.game.world.player;
    const e = window.HW.game.world.enemies.find((q) => q.id === window.HW.pinnedId);
    return {
      finishId: p.finishId,
      mash: p.finishMash,
      hits: p.finishHits,
      x: Math.round(p.x),
      y: Math.round(p.y),
      enemyAlive: e ? e.alive : null,
    };
  });

await enterHall();
await page.evaluate(() => {
  const w = window.HW.game.world;
  const p = w.player;
  p.weapon = { id: 'fists', ammo: 0, spareMags: 0 };
  const e = w.enemies.find((q) => q.alive);
  if (!e) return;
  e.x = p.x + 16;
  e.y = p.y;
  e.knockdownTimer = 4;
  e.state = 'knockdown';
  e.vx = 0;
  e.vy = 0;
  window.HW.pinnedId = e.id;
});
await page.keyboard.press('Space');
await page.waitForTimeout(250);
const pinned = await finishState();
await shot('42-finisher');

// 動こうとしても動かない
await page.keyboard.down('KeyA');
await page.waitForTimeout(400);
await page.keyboard.up('KeyA');
const pinnedAfterMove = await finishState();

// 連打して殴り切る
for (let i = 0; i < 10; i++) await click();
const finished = await finishState();

// ---- ロビーのサービス ----
await page.keyboard.press('F5');
await page.waitForTimeout(400);
await page.keyboard.press('ArrowDown');
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(200);
await click();
await page.waitForTimeout(500);
await advance(10);
await page.keyboard.press('KeyE');
await page.waitForTimeout(400);
await shot('38-lobby-menu');
await page.keyboard.press('KeyE');
await page.waitForTimeout(200);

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

console.log('AMMO     ', JSON.stringify({ firing, heldAfterRestart, afterRelease }));
if (firing >= 26) {
  console.log('FAIL: 押しっぱなしで撃てていない（この試験の前提が崩れている）');
  ok = false;
}
if (heldAfterRestart < 26) {
  console.log('FAIL: やり直しに使ったクリックがそのまま発砲に化けている');
  ok = false;
}
if (afterRelease >= 26) {
  console.log('FAIL: 押し直しても撃てない（入力を飲みっぱなし）');
  ok = false;
}

console.log('CLEAR    ', JSON.stringify({ areaBefore, areaAfter }));
if (areaAfter === areaBefore) {
  console.log('FAIL: クリアしても次のエリアへ進まない');
  ok = false;
}

console.log('SCENE    ', JSON.stringify(scene));
if (scene.walls === 0 || scene.enemies === 0) {
  console.log('FAIL: 血と とどめ の試験に使う場面に壁か敵がいない（前提が崩れている）');
  ok = false;
}

console.log('WALLBLOOD', JSON.stringify({ wallBloodBefore, wallBloodAfter }));
if (wallBloodAfter < 0) {
  console.log('FAIL: 壁の血の層が作られていない');
  ok = false;
} else if (wallBloodAfter <= wallBloodBefore) {
  console.log('FAIL: 壁の手前で噴かせたのに壁が汚れていない');
  ok = false;
}

console.log('FINISH   ', JSON.stringify({ pinned, pinnedAfterMove, finished }));
if (pinned.finishId === 0 || !pinned.mash) {
  console.log('FAIL: 素手で SPACE を押しても連打のとどめに入らない');
  ok = false;
}
if (pinnedAfterMove.x !== pinned.x || pinnedAfterMove.y !== pinned.y) {
  console.log('FAIL: とどめの最中に動けている');
  ok = false;
}
if (finished.finishId !== 0 || finished.enemyAlive !== false) {
  console.log('FAIL: 連打してもとどめが決まらない');
  ok = false;
}

console.log('CHEATS   ', JSON.stringify({ godWhileClosed, godOn, aliveBefore, aliveAfterGod }));
if (godWhileClosed) {
  console.log('FAIL: デバッグ表示を閉じているのにチートのキーが通っている');
  ok = false;
}
if (!godOn) {
  console.log('FAIL: 右 ALT のあと G を押しても無敵にならない');
  ok = false;
}
if (!aliveBefore || !aliveAfterGod) {
  console.log('FAIL: 無敵なのに死んでいる');
  ok = false;
}

await browser.close();
process.exit(ok ? 0 : 1);
