/**
 * 固定タイムステップのゲームループ。
 *
 * 1 発即死のゲームで当たり判定や敵 AI が可変フレームで揺れると、
 * 同じ操作が同じ結果にならず理不尽に感じられる。論理は必ず 1/60 秒刻みで進め、
 * 描画側だけが可変フレームで動く。
 */

export const FIXED_DT = 1 / 60;
/** 1 フレームで消化する論理ステップの上限（タブ復帰時のスパイラルを防ぐ） */
const MAX_STEPS = 5;

export interface LoopCallbacks {
  /** 固定 dt での論理更新 */
  update(dt: number): void;
  /** 可変フレームでの描画。alpha は次ステップへの補間係数 0..1 */
  render(alpha: number, frameDt: number): void;
}

export class GameLoop {
  private accumulator = 0;
  private lastTime = 0;
  private rafId = 0;
  private running = false;
  private cb: LoopCallbacks;

  /** 直近 1 秒の実 FPS（デバッグ表示用） */
  fps = 0;
  private fpsFrames = 0;
  private fpsTimer = 0;

  constructor(cb: LoopCallbacks) {
    this.cb = cb;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.accumulator = 0;
    const tick = (now: number) => {
      if (!this.running) return;
      this.rafId = requestAnimationFrame(tick);

      let frameDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      // タブ非表示から戻った直後の巨大 dt を切り捨てる
      if (frameDt > 0.25) frameDt = 0.25;

      this.accumulator += frameDt;
      let steps = 0;
      while (this.accumulator >= FIXED_DT && steps < MAX_STEPS) {
        this.cb.update(FIXED_DT);
        this.accumulator -= FIXED_DT;
        steps++;
      }
      // 上限に達した場合は余りを捨てる（次フレームで追いつこうとしない）
      if (steps >= MAX_STEPS) this.accumulator = 0;

      this.fpsFrames++;
      this.fpsTimer += frameDt;
      if (this.fpsTimer >= 0.5) {
        this.fps = this.fpsFrames / this.fpsTimer;
        this.fpsFrames = 0;
        this.fpsTimer = 0;
      }

      this.cb.render(this.accumulator / FIXED_DT, frameDt);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }
}
