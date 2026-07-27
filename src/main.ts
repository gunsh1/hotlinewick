/** エントリポイント。ループ・入力・エディタを繋ぐ。 */

import { audio } from './audio/engine';
import { music } from './audio/music';
import { cycleDifficulty, getDifficulty } from './config/difficulty';
import { Input } from './core/input';
import { GameLoop } from './core/loop';
import { Editor } from './editor/editor';
import { Game } from './game';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const editorUi = document.getElementById('editor-ui') as HTMLElement;
if (!canvas || !editorUi) throw new Error('DOM not ready');

const input = new Input(canvas);
const game = new Game(canvas, input);
game.renderer.resize();
game.startArea();

const editor = new Editor(game.world, game.renderer.camera, canvas, editorUi);
editor.onTestPlay = (data) => {
  game.overrideLevel = data;
  game.mode = 'playing';
  game.startArea();
};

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

// ---- ゲーム側で拾わない開発用キー ----
window.addEventListener('keydown', (e) => {
  if (e.code === 'F2') {
    e.preventDefault();
    if (editor.active) {
      editor.close();
      game.mode = 'playing';
      game.startArea();
    } else {
      game.mode = 'editor';
      editor.open(game.level);
      editor.fitCamera();
    }
    return;
  }
  if (editor.active) return;

  // エリア移動（デバッグ用）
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
  // 難易度
  if (e.code === 'F3') {
    e.preventDefault();
    cycleDifficulty();
    game.startArea();
  }
  // 音のオン・オフ
  if (e.code === 'F4') {
    e.preventDefault();
    game.toggleAudio();
  }
});

window.addEventListener('resize', () => game.renderer.resize());

const loop = new GameLoop({
  update(dt) {
    game.update(dt);
  },
  render(_alpha, frameDt) {
    if (editor.active) {
      // エディタ中は世界を止めたまま描画する
      game.renderer.resize();
      game.renderer.draw(game.world, game.theme, game.world.time);
      const ctx = game.renderer.ctx;
      ctx.save();
      game.renderer.camera.apply(ctx);
      editor.draw(ctx);
      ctx.restore();
      drawEditorBanner(ctx);
      return;
    }
    game.render(frameDt);
    game.drawDebugOverlay(loop.fps);
  },
});

function drawEditorBanner(ctx: CanvasRenderingContext2D): void {
  const cam = game.renderer.camera;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const s = Math.max(1, Math.min(cam.viewW / 1280, cam.viewH / 720));
  ctx.font = `bold ${16 * s}px Consolas, monospace`;
  ctx.fillStyle = '#ff3c78';
  ctx.textAlign = 'right';
  ctx.fillText('EDITOR  [F2 to play]', cam.viewW - 20 * s, 30 * s);
  ctx.font = `${12 * s}px Consolas, monospace`;
  ctx.fillStyle = '#8a8598';
  ctx.fillText(editor.currentData.name, cam.viewW - 20 * s, 50 * s);
  ctx.restore();
}

loop.start();

// 起動時にコンソールへ操作を出しておく
console.info(
  [
    'HOTLINE WICK',
    '  WASD move / mouse aim',
    '  LMB attack (auto: fire / deflect / swing / finish)',
    '  RMB hold: suit guard',
    '  E pick up / disarm / grab',
    '  F throw    SPACE dash or door kick    R reload',
    '  TAB overview   Q restart area   ESC controls',
    '  F1 debug   F2 editor   F3 difficulty   F4 audio   [ ] change area',
    `  difficulty: ${getDifficulty().name}`,
  ].join('\n'),
);
