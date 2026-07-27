/**
 * ゲーム進行の統括。
 *
 * 更新順序がそのまま挙動の仕様になるので、ここを読めば
 * 「何がどの順に決まるか」が分かるようにしてある。
 */

import { T } from './config/tuning';
import { cycleDifficulty, getDifficulty, loadDifficulty } from './config/difficulty';
import { audio } from './audio/engine';
import { music } from './audio/music';
import { playEventSounds } from './audio/bridge';
import { sfx } from './audio/sfx';
import type { Input } from './core/input';
import { CAMPAIGN, type Mission } from './levels/campaign';
import { loadLevel } from './levels/loader';
import { getTheme, type LevelData, type Theme } from './levels/schema';
import { Renderer } from './render/renderer';
import { drawHud } from './render/hud';
import { drawDebugPanel, drawDebugWorld, recordSoundEchoes, updateEchoes } from './render/debug';
import { warmupSprites } from './render/spritegen';
import { updateDoors, updateKnockdownSlide, updateThrown } from './systems/actions';
import { updateEnemies } from './systems/ai/brain';
import { updateBullets } from './systems/bullets';
import { updatePickups, updatePlayer } from './systems/player';
import { World } from './world/world';
import { dist2 } from './core/math';

export type GameMode = 'playing' | 'editor';

export class Game {
  world = new World();
  renderer: Renderer;
  input: Input;

  missionIndex = 0;
  areaIndex = 0;
  mode: GameMode = 'playing';

  showDebug = false;
  showHelp = false;
  paused = false;

  /** ヒットストップ残り */
  private hitStop = 0;
  /** クリア後、次エリアへ進めるまでの待ち */
  private clearDelay = 0;
  private deathDelay = 0;

  /** リトライ回数（同じエリアで死んだ回数） */
  retries = 0;

  /** エディタが差し込む一時レベル。null ならキャンペーン */
  overrideLevel: LevelData | null = null;

  private aimX = 0;
  private aimY = 0;

  constructor(canvas: HTMLCanvasElement, input: Input) {
    this.renderer = new Renderer(canvas);
    this.input = input;
    loadDifficulty();
    // 全方向ぶんのスプライトを先に焼いておく（初回描画のカクつきを避ける）
    warmupSprites();
  }

  get mission(): Mission {
    return CAMPAIGN[this.missionIndex];
  }

  get level(): LevelData {
    if (this.overrideLevel) return this.overrideLevel;
    return this.mission.areas[this.areaIndex];
  }

  get theme(): Theme {
    return getTheme(this.level.theme);
  }

  // ---------------------------------------------------------------- 進行

  startArea(resetRetries = true): void {
    const data = this.level;
    // 同じエリアは同じ乱数で始める。「さっきと同じことをしたのに結果が違う」を減らす
    loadLevel(this.world, data, 1000 + this.areaIndex * 37 + this.missionIndex * 911);

    this.renderer.effects.clear();
    this.renderer.effects.initDecals(data.w, data.h);
    this.renderer.camera.snapTo(this.world.player.x, this.world.player.y);
    // 開始時は前を向かせる（前回の照準を引きずらない）
    this.input.aimX = Math.cos(this.world.player.angle);
    this.input.aimY = Math.sin(this.world.player.angle);

    this.hitStop = 0;
    this.clearDelay = 0;
    this.deathDelay = 0;
    if (resetRetries) this.retries = 0;

    music.setTheme(this.theme);
    music.restore();
    music.setIntensity(0);
  }

  restartArea(): void {
    this.retries++;
    this.startArea(false);
  }

  nextArea(): void {
    if (this.overrideLevel) {
      // エディタのテストプレイは同じレベルを繰り返す
      this.startArea();
      return;
    }
    this.areaIndex++;
    if (this.areaIndex >= this.mission.areas.length) {
      this.areaIndex = 0;
      this.missionIndex = (this.missionIndex + 1) % CAMPAIGN.length;
    }
    this.startArea();
  }

  prevArea(): void {
    if (this.overrideLevel) return;
    this.areaIndex--;
    if (this.areaIndex < 0) {
      this.missionIndex = (this.missionIndex - 1 + CAMPAIGN.length) % CAMPAIGN.length;
      this.areaIndex = this.mission.areas.length - 1;
    }
    this.startArea();
  }

  // ---------------------------------------------------------------- 更新

  update(dt: number): void {
    this.input.beginFrame();

    // ---- 常時受け付けるキー ----
    if (this.input.wasPressed('debug')) this.showDebug = !this.showDebug;
    if (this.input.wasPressed('pause')) this.showHelp = !this.showHelp;

    if (this.mode === 'editor') return;

    const w = this.world;

    // ---- 照準 ----
    // ポインタロック中は入力側が持っている向きをそのまま使う。
    // ロックできていない場合だけ、カーソル位置から向きを求め直す。
    this.input.sensitivity = T.aim.sensitivity;
    if (!this.input.locked) {
      const sp = this.renderer.camera.worldToScreen(w.player.x, w.player.y);
      const m = this.renderer.displayToBuffer(this.input.mouseX, this.input.mouseY);
      this.input.syncAimFromCursor(m.x, m.y, sp.x, sp.y);
    }
    // 照準は常に「プレイヤーを中心とした円周上の一点」
    this.aimX = w.player.x + this.input.aimX * T.aim.radius;
    this.aimY = w.player.y + this.input.aimY * T.aim.radius;

    // ---- リトライ ----
    if (this.input.wasPressed('restart')) {
      this.restartArea();
      return;
    }
    if (!w.player.alive) {
      this.deathDelay += dt;
      if (this.deathDelay >= T.player.deathInputDelay) {
        if (this.input.wasPressed('restart') || this.input.wasPressed('reload') || this.input.wasPressed('attack')) {
          this.restartArea();
          return;
        }
      }
    }

    // ---- クリア後 ----
    if (w.cleared) {
      this.clearDelay += dt;
      if (this.clearDelay > 0.8 && (this.input.wasPressed('attack') || this.input.wasPressed('interact'))) {
        this.nextArea();
        return;
      }
      if (this.clearDelay > 6) {
        this.nextArea();
        return;
      }
    }

    // ---- ヒットストップ ----
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      this.renderer.effects.update(dt * 0.25);
      return;
    }

    w.time += dt;

    // 前フレームまでに発生した音を「今フレームで聞こえる音」に確定させる
    w.events.flushSounds();
    if (this.showDebug) recordSoundEchoes(w);

    // ---- 論理更新 ----
    updatePlayer(w, this.input, dt, this.aimX, this.aimY);
    updateEnemies(w, dt);
    updateBullets(w, dt);
    updateThrown(w, dt);
    updateKnockdownSlide(w);
    updateDoors(w, dt);
    updatePickups(w, dt);

    // コンボ
    if (w.comboTimer > 0) {
      w.comboTimer -= dt;
      if (w.comboTimer <= 0) w.combo = 0;
    }

    // 死体の経過
    for (const c of w.corpses) c.age += dt;
    for (const g of w.glass) if (g.broken) g.breakTimer += dt;

    this.checkClear(dt);

    // ---- 演出 ----
    const theme = this.theme;
    for (const fx of w.events.fx) {
      this.renderer.effects.spawn(fx, theme);
    }
    this.renderer.camera.addShake(this.renderer.effects.shake);
    if (this.renderer.effects.hitStop > 0) this.hitStop = this.renderer.effects.hitStop;

    playEventSounds(w);
    this.renderer.effects.update(dt);
    updateEchoes(dt);
    w.events.clearFx();

    this.updateMusic(dt);
  }

  private checkClear(dt: number): void {
    const w = this.world;
    if (w.cleared || !w.player.alive) return;
    if (w.aliveEnemies() > 0) return;

    if (w.exit) {
      if (dist2(w.player.x, w.player.y, w.exit.x, w.exit.y) > w.exit.r * w.exit.r) return;
    }

    w.cleared = true;
    this.clearDelay = 0;
    // 企画書 14 章：クリア時に音楽を急激に落として静けさとの対比を作る
    music.duck();
    sfx.clear();
    void dt;
  }

  private updateMusic(dt: number): void {
    const w = this.world;
    if (w.cleared) return;

    let alerted = 0;
    let searching = 0;
    for (const e of w.enemies) {
      if (!e.alive) continue;
      if (e.state === 'combat') alerted++;
      else if (e.state === 'investigate' || e.state === 'search') searching++;
    }

    // 戦闘開始と同時に強くなる（企画書 14 章）
    let target = 0.12;
    if (searching > 0) target = 0.4;
    if (alerted > 0) target = Math.min(1, 0.65 + alerted * 0.12);
    if (!w.player.alive) target = 0.05;
    music.setIntensity(target);
    void dt;
  }

  // ---------------------------------------------------------------- 描画

  render(frameDt: number): void {
    this.renderer.resize();
    const w = this.world;
    const cam = this.renderer.camera;

    if (this.mode !== 'editor') {
      const overview = this.input.isDown('overview');
      cam.follow(w.player.x, w.player.y, this.aimX, this.aimY, overview, w.bounds, frameDt);
    }

    const theme = this.theme;
    this.renderer.draw(w, theme, w.time, this.input.aimAngle);

    if (this.showDebug) {
      const ctx = this.renderer.ctx;
      ctx.save();
      cam.apply(ctx);
      drawDebugWorld(ctx, w);
      ctx.restore();
    }

    drawHud(
      this.renderer.ctx,
      w,
      theme,
      {
        areaName: this.level.name,
        areaIndex: this.overrideLevel ? 0 : this.areaIndex,
        areaCount: this.overrideLevel ? 1 : this.mission.areas.length,
        missionName: this.overrideLevel ? 'EDITOR TEST' : this.mission.name,
        difficultyName: getDifficulty().name,
        showHelp: this.showHelp,
        needsClick: !this.input.locked && !this.input.lockFailed,
        retries: this.retries,
      },
      w.time,
    );
  }

  /** 内部バッファへのデバッグ描画。present() の前に呼ぶ */
  drawDebugOverlay(fps: number): void {
    if (!this.showDebug) return;
    drawDebugPanel(this.renderer.ctx, this.world, this.renderer.camera, fps, this.input.locked);
  }

  // ---------------------------------------------------------------- その他

  cycleDifficultyAndRestart(): void {
    cycleDifficulty();
    this.startArea();
  }

  toggleAudio(): void {
    audio.enabled = !audio.enabled;
    if (audio.enabled) {
      audio.resume();
      music.start();
    } else {
      music.stop();
    }
  }
}
