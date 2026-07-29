/** エントリポイント。ループ・入力・エディタを繋ぐ。 */

import { audio } from './audio/engine';
import { music } from './audio/music';
import { cycleDifficulty, getDifficulty } from './config/difficulty';
import { Input } from './core/input';
import { GameLoop } from './core/loop';
import { Editor } from './editor/editor';
import { Game } from './game';
import { drawText } from './render/font';
import { CHEATS } from './dev/cheats';
import { killPlayer } from './systems/damage';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const editorUi = document.getElementById('editor-ui') as HTMLElement;
if (!canvas || !editorUi) throw new Error('DOM not ready');

const input = new Input(canvas);
const game = new Game(canvas, input);
game.renderer.resize();
game.startArea();

const editor = new Editor(game, editorUi);
editor.onTestPlay = (data) => {
  game.overrideLevel = data;
  game.mode = 'playing';
  game.startArea();
};

function enterEditor(): void {
  game.mode = 'editor';
  // エディタではカーソルが要るのでポインタロックを外す
  input.suspendLock(true);
  canvas.style.cursor = 'crosshair';
  editor.open(game.level);
  editor.fitCamera();
}

function leaveEditor(): void {
  editor.close();
  game.mode = 'playing';
  input.suspendLock(false);
  canvas.style.cursor = 'none';
  game.startArea();
}

// ---- 音は最初のユーザー操作で開始する（ブラウザの自動再生制限）----
let audioStarted = false;
function ensureAudio(): void {
  if (audioStarted) return;
  audioStarted = true;
  audio.resume();
  music.setTheme(game.theme);
  music.start();
}
window.addEventListener('pointerdown', ensureAudio, { once: true });
window.addEventListener('keydown', ensureAudio, { once: true });

// ---- 開発用キー ----
window.addEventListener('keydown', (e) => {
  if (e.code === 'F2') {
    e.preventDefault();
    if (editor.active) leaveEditor();
    else enterEditor();
    return;
  }
  if (editor.active) return;

  if (e.code === 'BracketRight') {
    e.preventDefault();
    game.overrideLevel = null;
    game.nextArea();
  }
  if (e.code === 'BracketLeft') {
    e.preventDefault();
    game.overrideLevel = null;
    game.prevArea();
  }
  if (e.code === 'F3') {
    e.preventDefault();
    cycleDifficulty();
    game.startArea();
  }
  if (e.code === 'F4') {
    e.preventDefault();
    game.toggleAudio();
  }
  if (e.code === 'F5') {
    // タイトルへ戻る。章を選び直せる
    e.preventDefault();
    game.openTitle();
  }
});

window.addEventListener('resize', () => {
  game.renderer.resize();
  input.onResize();
});

const loop = new GameLoop({
  update(dt) {
    game.update(dt);
  },
  render(_alpha, frameDt) {
    game.renderer.resize();

    if (editor.active) {
      // エディタ中は世界を止めたまま描画する
      game.renderer.draw(game.world, game.theme, game.world.time, -100, -100);
      const ctx = game.renderer.ctx;
      ctx.save();
      game.renderer.camera.apply(ctx);
      editor.draw(ctx);
      ctx.restore();
      drawEditorBanner(ctx);
      game.renderer.present();
      return;
    }

    game.render(frameDt);
    game.drawDebugOverlay(loop.fps);
    game.renderer.present();
  },
});

function drawEditorBanner(ctx: CanvasRenderingContext2D): void {
  const cam = game.renderer.camera;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawText(ctx, 'EDITOR  [F2 TO PLAY]', cam.viewW - 6, 6, '#ff3c78', 1, 'right');
  drawText(ctx, editor.currentData.name, cam.viewW - 6, 16, '#8a8598', 1, 'right');
  ctx.restore();
}

loop.start();

console.info(
  [
    'HOTLINE WICK',
    '  click the canvas to lock the mouse (the cursor still moves freely)',
    '  MOVE ................. WASD',
    '  AIM .................. MOUSE',
    '  PUNCH / SWING / SHOOT / TALK   LEFT MOUSE BUTTON',
    '  INTERROGATE / DISARM / PICK UP / THROW  RIGHT MOUSE BUTTON',
    '  DROP ................. HOLD RIGHT MOUSE BUTTON',
    '  FINISH / HUMAN SHIELD  SPACE',
    '  DOOR KICK ............ walk into the door',
    '  LOOK / SKIP DIALOGUE   SHIFT',
    '  SWAP WEAPON .......... 1 / 2',
    '  RELOAD ............... R / E      LOBBY SERVICES  E',
    '  SUIT GUARD ........... HOLD Q',
    '  PAUSE ................ ESC        RESTART  BACKSPACE',
    '  F1 debug  F2 editor  F3 difficulty  F4 audio  F5 title  [ ] change area',
    `  difficulty: ${getDifficulty().name}`,
  ].join('\n'),
);

/**
 * スモークテストと手元のデバッグから中身を覗くための足がかり。
 * 読むためのもので、ここから状態を書き換えるのは試験の中だけにする。
 */
(window as unknown as { HW?: unknown }).HW = {
  game,
  input,
  loop,
  cheats: CHEATS,
  /** スモークテストが「実際の死亡経路」を踏むために使う */
  killPlayerForTest: () => killPlayer(game.world, 0),
};
