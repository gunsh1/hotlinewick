/**
 * ゲーム進行の統括。
 *
 * 更新順序がそのまま挙動の仕様になるので、ここを読めば
 * 「何がどの順に決まるか」が分かるようにしてある。
 *
 * 物語が入ったことで、状態が「戦っている / 話している / 見ている」の
 * 三つに増えた。優先順位は上から
 *   タイトル > カード > 会話 > 台本（cutscene）> 通常の更新
 * で、上のものが動いている間は下を一切進めない。
 * ここを混ぜると、会話中に敵が動いて撃たれるような事故が起きる。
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
import { drawCard, drawChapterTitle, drawDialogue, drawFade, drawRuleBroken } from './render/storyui';
import { drawDebugPanel, drawDebugWorld, recordSoundEchoes, updateEchoes } from './render/debug';
import { warmupSprites } from './render/spritegen';
import { updateDoors, updateKnockdownSlide, updateThrown } from './systems/actions';
import { updateEnemies } from './systems/ai/brain';
import { updateBullets } from './systems/bullets';
import { updateActors, updateCoins, updatePickups, updatePlayer } from './systems/player';
import { World } from './world/world';
import { dist2 } from './core/math';
import { CardRunner, DialogueRunner } from './story/dialogue';
import { CARDS, DIALOGUES } from './story/chapters';
import { ScriptRunner, type ScriptHost } from './story/runner';
import { loadSave, writeSave, type SaveData } from './save';
import { TitleScreen } from './ui/title';
import { PauseMenu, type PauseInfo } from './ui/pause';
import { LobbyMenu, SERVICES } from './ui/lobby';
import { CHEATS, updateCheats } from './dev/cheats';

export type GameMode = 'playing' | 'editor';

export class Game {
  world = new World();
  renderer: Renderer;
  input: Input;

  missionIndex = 0;
  areaIndex = 0;
  mode: GameMode = 'playing';

  showDebug = false;
  /** Esc でポーズ。世界が止まり、操作一覧が出る */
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

  // ---- 物語 ----
  dialogue = new DialogueRunner();
  card = new CardRunner();
  script: ScriptRunner;
  title = new TitleScreen();
  pause = new PauseMenu();
  lobby = new LobbyMenu();
  save: SaveData;
  /** 持ち越しの金貨。エリアで拾った分はクリア時に加算する */
  coins = 0;
  bought = new Set<string>();

  /**
   * 章の見出しの経過時間。負なら出さない。
   * 説明カードを全部やめたので、「今どこの話か」だけはここで示す。
   * 止めない・押させない・勝手に消える、の 3 つを守る
   */
  private chapterTitleAge = -1;

  /** 暗転 0..1 */
  private fade = 0;
  private fadeTo = 0;
  private fadeSpeed = 0;
  /** 台本がカメラを預かっている間の目標 */
  private camTarget: { x: number; y: number; t: number; left: number } | null = null;

  private aimX = 0;
  private aimY = 0;

  constructor(canvas: HTMLCanvasElement, input: Input) {
    this.renderer = new Renderer(canvas);
    this.input = input;
    loadDifficulty();
    // 全方向ぶんのスプライトを先に焼いておく（初回描画のカクつきを避ける）
    warmupSprites();

    this.save = loadSave();
    this.coins = this.save.coins;
    this.bought = new Set(this.save.bought);
    this.dialogue.loadSeen(this.save.seen);
    this.script = new ScriptRunner(this.makeHost());
    this.title.open(this.save.unlocked);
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

  // ---------------------------------------------------------------- 物語の窓口

  private makeHost(): ScriptHost {
    return {
      startDialogue: (id, force) => this.startDialogue(id, force),
      dialogueActive: () => this.dialogue.active,
      startCard: (lines) => this.card.start(lines),
      cardActive: () => this.card.active,
      setCameraTarget: (x, y, t) => {
        this.camTarget = { x, y, t: Math.max(0.01, t), left: Math.max(0.01, t) };
      },
      setFade: (to, t) => {
        this.fadeTo = to;
        this.fadeSpeed = t <= 0 ? 999 : Math.abs(to - this.fade) / t;
      },
      shake: (p) => this.renderer.camera.addShake(p),
      playSound: (id) => {
        if (id === 'clear') sfx.clear();
      },
      endScene: () => {
        this.world.cleared = true;
        this.clearDelay = 0;
      },
    };
  }

  startDialogue(id: string, force: boolean): boolean {
    const started = this.dialogue.start(id, DIALOGUES[id], force);
    if (started) this.persist();
    return started;
  }

  private pauseInfo(): PauseInfo {
    const w = this.world;
    return {
      missionName: this.overrideLevel ? 'EDITOR TEST' : this.mission.name,
      areaName: this.level.name,
      areaIndex: this.overrideLevel ? 0 : this.areaIndex,
      areaCount: this.overrideLevel ? 1 : this.mission.areas.length,
      difficultyName: getDifficulty().name,
      audioOn: audio.enabled,
      retries: this.retries,
      kills: w.kills,
      score: w.score,
      coins: this.coins + w.coinsPicked,
    };
  }

  /**
   * やり直したいか。
   * 死亡中と掟破りの後だけ、R とクリックもやり直しに使える。
   * 生きている間は Backspace だけ（R はリロード）。
   */
  private wantsRetry(): boolean {
    return (
      this.input.wasPressed('restart') ||
      this.input.wasPressed('reload') ||
      this.input.wasPressed('attack')
    );
  }

  private persist(): void {
    this.save.unlocked = Math.max(this.save.unlocked, this.missionIndex);
    this.save.coins = this.coins;
    this.save.seen = this.dialogue.savedSeen();
    this.save.bought = [...this.bought];
    writeSave(this.save);
  }

  // ---------------------------------------------------------------- 進行

  startArea(resetRetries = true): void {
    const data = this.level;
    // 場面を始めるのに使った一押し（やり直しのクリック、メニューの決定）が
    // そのまま開始直後の発砲にならないようにする。
    // ここに一箇所置けば、やり直し・次のエリア・章の開始が全部通る
    this.input.swallow('attack', 'interact', 'action');
    // 同じエリアは同じ乱数で始める。「さっきと同じことをしたのに結果が違う」を減らす
    loadLevel(this.world, data, 1000 + this.areaIndex * 37 + this.missionIndex * 911);
    this.applyPurchases();

    this.renderer.effects.clear();
    this.renderer.effects.initDecals(data.w, data.h);
    this.renderer.camera.snapTo(this.world.player.x, this.world.player.y);

    this.hitStop = 0;
    this.clearDelay = 0;
    this.deathDelay = 0;
    if (resetRetries) this.retries = 0;

    this.dialogue.stop();
    this.card.stop();
    this.lobby.close();
    this.camTarget = null;
    // 台本のある場面は自前で明けるので、暗転から始める
    const hasTimeline = (data.script?.timeline?.length ?? 0) > 0;
    this.fade = hasTimeline ? 1 : 0;
    this.fadeTo = this.fade;
    this.fadeSpeed = 0;

    // 章の頭のエリアに初めて入った時だけ見出しを出す
    this.chapterTitleAge = resetRetries && this.areaIndex === 0 && !this.overrideLevel ? 0 : -1;

    this.script.load(data.script);
    // 幕間のカードはそのエリアへ初めて入った時だけ。
    // 死ぬたびに読まされると、このゲームの生命線である
    // 「死んで即やり直す」のテンポが丸ごと死ぬ
    if (data.card && resetRetries) this.card.start(data.card);
    if (data.introDialogue) this.startDialogue(data.introDialogue, false);

    // 場面ごとの曲。同じテーマでも入口の廊下とダンスフロアは別の音
    music.setTheme(this.theme, data.music);
    music.restore();
    music.setIntensity(0);
    this.persist();
  }

  /** ロビーで買ったものを反映する */
  private applyPurchases(): void {
    const p = this.world.player;
    if (this.bought.has('suit') && !p.noSuit) {
      p.suitMax += 30;
      p.suitIntegrity = p.suitMax;
    }
    if (this.bought.has('mags')) p.weapon.spareMags += 1;
    this.world.intel = this.bought.has('intel');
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
    // 拾った金貨を持ち越す
    this.coins += this.world.coinsPicked;
    this.areaIndex++;
    if (this.areaIndex >= this.mission.areas.length) {
      this.areaIndex = 0;
      this.missionIndex++;
      if (this.missionIndex >= CAMPAIGN.length) {
        // 全編クリア。エンディングのカードを出してタイトルへ戻す
        this.missionIndex = 0;
        this.persist();
        this.card.start(CARDS.ending);
        this.title.open(CAMPAIGN.length - 1);
        this.startArea();
        return;
      }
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

  startMission(index: number): void {
    this.missionIndex = Math.max(0, Math.min(CAMPAIGN.length - 1, index));
    this.areaIndex = 0;
    this.overrideLevel = null;
    this.startArea();
  }

  // ---------------------------------------------------------------- 更新

  update(rawDt: number): void {
    // チートの倍速・スロー。論理は固定ステップのままで、刻み幅だけ変える
    const dt = rawDt * CHEATS.timeScale;
    this.input.beginFrame();
    this.updateFade(dt);
    // 見出しは世界が止まっていても進める。ポーズで止まるほうが不自然
    if (this.chapterTitleAge >= 0) this.chapterTitleAge += dt;

    // ---- 常時受け付けるキー ----
    if (this.input.wasPressed('debug')) this.showDebug = !this.showDebug;
    // チートはデバッグ表示を出している間だけ。
    // 遊んでいる最中に押し間違えて無敵になると、そのあと何をしても
    // 手応えが無いのに理由が分からなくなる
    if (this.showDebug && this.mode === 'playing') updateCheats(this.world, this.input);

    // ---- タイトル ----
    if (this.title.active) {
      const r = this.title.update(this.input, dt);
      if (r.kind !== 'none') {
        // 決定に使った一押しを飲む。指を離すまで下へは届かない
        this.input.swallow('attack', 'action');
      }
      if (r.kind === 'start') this.startMission(r.mission);
      else if (r.kind === 'toggleAudio') this.toggleAudio();
      return;
    }

    if (this.input.wasPressed('pause')) {
      this.paused = !this.paused;
      // Esc はブラウザ側でポインタロックも外す。再開はクリックで
      if (this.paused) {
        this.input.exitLock();
        this.pause.show();
      } else {
        this.pause.hide();
      }
    }

    if (this.mode === 'editor') return;

    const w = this.world;
    this.input.sensitivity = T.aim.sensitivity;

    // ---- 照準はカーソルの位置 ----
    const c = this.renderer.displayToBuffer(this.input.cursorX, this.input.cursorY);
    const aim = this.renderer.camera.screenToWorld(c.x, c.y);
    this.aimX = aim.x;
    this.aimY = aim.y;

    // ---- ポーズ中は世界を止める ----
    if (this.paused) {
      const r = this.pause.update(this.input, dt, this.pauseInfo());
      if (r.kind !== 'none') this.input.swallow('attack', 'action');
      switch (r.kind) {
        case 'resume':
          this.paused = false;
          this.pause.hide();
          break;
        case 'restart':
          this.paused = false;
          this.pause.hide();
          this.restartArea();
          break;
        case 'difficulty':
          // 難易度を変えると敵の反応が変わるので、その場でエリアを組み直す
          this.paused = false;
          this.pause.hide();
          this.cycleDifficultyAndRestart();
          break;
        case 'audio':
          this.toggleAudio();
          break;
        case 'title':
          this.paused = false;
          this.pause.hide();
          this.openTitle();
          break;
        default:
          break;
      }
      return;
    }

    // ---- 幕間のカード。世界は完全に止まる ----
    if (this.card.active) {
      this.card.update(dt, this.input);
      // 閉じた一押しがそのまま射撃にならないようにする
      if (!this.card.active) this.input.swallow('attack', 'action');
      return;
    }

    // ---- 会話。世界は完全に止まる ----
    if (this.dialogue.active) {
      this.dialogue.update(dt, this.input);
      if (!this.dialogue.active) this.input.swallow('attack', 'action');
      return;
    }

    // ---- 掟を破った。失敗として扱う ----
    if (w.ruleBroken) {
      if (this.wantsRetry()) this.restartArea();
      return;
    }

    // ---- 自分からのやり直し（Backspace）----
    if (this.input.wasPressed('restart')) {
      this.restartArea();
      return;
    }
    if (!w.player.alive) {
      this.deathDelay += dt;
      // 死んだ後だけは R でもクリックでも戻れる。
      // ここは一秒でも早くやり直せることの方が大事
      if (this.deathDelay >= T.player.deathInputDelay && this.wantsRetry()) {
        this.restartArea();
        return;
      }
    }

    // ---- クリア後 ----
    // 「AREA CLEAR」を出してクリック待ちにはしない。
    // 全滅させて出口まで歩いた時点で意思は示されているので、
    // そこからもう一度クリックを要求するのは確認のための確認になる。
    // 暗転して勝手に次へ行く。
    if (w.cleared) {
      this.clearDelay += dt;
      const outro = this.level.outroDialogue;
      if (outro && this.clearDelay > 0.4 && this.startDialogue(outro, false)) return;
      if (this.fadeTo !== 1) {
        this.fadeTo = 1;
        this.fadeSpeed = 1 / 0.5;
      }
      if (this.clearDelay > 1.4) {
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
    w.playerFired = false;
    // 見渡しは足を止めて行うもの。描画と「情報」の表示が同じ値を読む
    w.looking = this.input.isDown('look') && w.kind !== 'cutscene';

    // 前フレームまでに発生した音を「今フレームで聞こえる音」に確定させる
    w.events.flushSounds();
    if (this.showDebug) recordSoundEchoes(w);

    // ---- 論理更新 ----
    const isCutscene = w.kind === 'cutscene';
    if (!isCutscene) {
      updatePlayer(w, this.input, dt, this.aimX, this.aimY);
      updateEnemies(w, dt);
      updateBullets(w, dt);
      updateThrown(w, dt);
      updateKnockdownSlide(w, dt);
      updatePickups(w, dt);
      updateCoins(w, dt);
    }
    updateDoors(w, dt);
    updateActors(w, dt);

    // ---- 場面のスクリプト ----
    this.script.update(w, dt);

    // ---- ロビーのサービス ----
    if (w.kind === 'lobby') this.updateLobby(dt);

    // ---- システムから上がってきた会話の要求 ----
    if (w.pendingDialogue) {
      const req = w.pendingDialogue;
      w.pendingDialogue = null;
      // 話しかけるのに使った一押しで、開いた会話がいきなり 1 行進まないように
      if (this.startDialogue(req.id, req.force)) this.input.swallow('attack', 'action');
    }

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
    // 血が当たって止まるもの。ドアが開けば変わるので毎フレーム渡す
    this.renderer.effects.setBlockers(w.bulletBlockers);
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

  private updateLobby(dt: number): void {
    if (this.input.wasPressed('reload')) this.lobby.toggle();
    const bought = this.lobby.update(this.input, dt, this.coins + this.world.coinsPicked, this.bought);
    if (bought) {
      // 先にこの場面で拾った分から使う
      let need = bought.cost;
      const fromArea = Math.min(this.world.coinsPicked, need);
      this.world.coinsPicked -= fromArea;
      need -= fromArea;
      this.coins -= need;
      this.bought.add(bought.id);
      this.applyOnePurchase(bought.id);
      this.persist();
    }
  }

  private applyOnePurchase(id: string): void {
    const p = this.world.player;
    if (id === 'suit' && !p.noSuit) {
      p.suitMax += 30;
      p.suitIntegrity = p.suitMax;
    }
    if (id === 'mags') p.weapon.spareMags += 1;
    if (id === 'intel') this.world.intel = true;
    void SERVICES;
  }

  private updateFade(dt: number): void {
    if (this.fade === this.fadeTo) return;
    const step = this.fadeSpeed * dt;
    if (Math.abs(this.fadeTo - this.fade) <= step) this.fade = this.fadeTo;
    else this.fade += Math.sign(this.fadeTo - this.fade) * step;
  }

  private checkClear(dt: number): void {
    const w = this.world;
    if (w.cleared || !w.player.alive) return;
    // cutscene は台本の end だけで終わる
    if (w.kind === 'cutscene') return;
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
    let target = w.combatEnabled ? 0.12 : 0.05;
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
    const theme = this.theme;

    if (this.title.active) {
      const ctx = this.renderer.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.title.draw(ctx, theme);
      return;
    }

    if (this.mode !== 'editor') {
      if (this.camTarget) {
        // 台本がカメラを預かっている間は、そちらへ寄る
        const t = this.camTarget;
        t.left = Math.max(0, t.left - frameDt);
        cam.follow(t.x, t.y, 0, 0, false, w.bounds, frameDt);
        if (t.left <= 0) this.camTarget = null;
      } else {
        // カーソルの画面中心からのずれ（ワールド単位）でカメラを寄せる
        const c = this.renderer.displayToBuffer(this.input.cursorX, this.input.cursorY);
        const offX = (c.x - cam.viewW / 2) / cam.zoom;
        const offY = (c.y - cam.viewH / 2) / cam.zoom;
        cam.follow(w.player.x, w.player.y, offX, offY, w.looking, w.bounds, frameDt);
      }
    }

    const cur = this.renderer.displayToBuffer(this.input.cursorX, this.input.cursorY);
    // カットシーンではレティクルも射線も出さない
    const showAim = w.kind !== 'cutscene';
    this.renderer.draw(w, theme, w.time, showAim ? cur.x : -999, showAim ? cur.y : -999);

    if (this.showDebug) {
      const ctx = this.renderer.ctx;
      ctx.save();
      cam.apply(ctx);
      drawDebugWorld(ctx, w);
      ctx.restore();
    }

    const ctx = this.renderer.ctx;

    if (w.kind !== 'cutscene') {
      drawHud(
        ctx,
        w,
        theme,
        {
          areaName: this.level.name,
          areaIndex: this.overrideLevel ? 0 : this.areaIndex,
          areaCount: this.overrideLevel ? 1 : this.mission.areas.length,
          missionName: this.overrideLevel ? 'EDITOR TEST' : this.mission.name,
          difficultyName: getDifficulty().name,
          needsClick: !this.paused && !this.input.locked && !this.input.lockFailed,
          retries: this.retries,
          coins: this.coins + w.coinsPicked,
          ruleText: w.noKilling ? w.ruleText : '',
        },
        w.time,
      );
    }

    if (w.kind === 'lobby') {
      this.lobby.draw(ctx, theme, this.coins + w.coinsPicked, this.bought);
    }

    drawFade(ctx, this.fade);
    drawDialogue(ctx, this.dialogue, theme, w.time);
    drawCard(ctx, this.card, theme);
    if (w.ruleBroken) drawRuleBroken(ctx, w.ruleText);
    if (!this.overrideLevel && w.kind !== 'cutscene') {
      drawChapterTitle(ctx, this.mission.name, this.mission.subtitle, this.chapterTitleAge);
    }
    this.pause.draw(ctx, this.pauseInfo());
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

  openTitle(): void {
    this.title.open(this.save.unlocked);
  }
}
