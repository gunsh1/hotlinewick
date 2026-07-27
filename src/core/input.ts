/**
 * キーボード + マウス入力。
 *
 * 照準はポインタロックを使う。
 * 絶対座標のカーソルだと、画面端やウィンドウ外へ出た瞬間に狙えなくなり、
 * 高速で振り向く操作が破綻する。ロックして相対移動だけを読み、
 * 「プレイヤーを中心とした円周上を回る照準」に変換する。
 *
 * ロックできない環境（許可されない・非対応）でも遊べるよう、
 * カーソル位置から方向を取る経路も残してある。どちらの経路でも
 * 最終的に出てくるのは「向き」だけなので挙動は同じになる。
 *
 * 論理更新が固定タイムステップなので、「押した瞬間」はフレームを
 * またいで取りこぼさないようバッファし、update 側が consume する。
 */

export type ActionName =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'attack'
  | 'guard'
  | 'interact'
  | 'throw'
  | 'dash'
  | 'reload'
  | 'overview'
  | 'restart'
  | 'debug'
  | 'editor'
  | 'pause';

const KEY_MAP: Record<string, ActionName> = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  KeyE: 'interact',
  KeyF: 'throw',
  Space: 'dash',
  KeyR: 'reload',
  Tab: 'overview',
  KeyQ: 'restart',
  F1: 'debug',
  F2: 'editor',
  Escape: 'pause',
};

/** 感度の基準。この px ぶん横に動かすと 1 ラジアン（約 57 度）回る */
const DEFAULT_STIFFNESS = 260;

export class Input {
  private held = new Set<ActionName>();
  private pressedBuffer = new Set<ActionName>();
  private releasedBuffer = new Set<ActionName>();
  private pressed = new Set<ActionName>();
  private released = new Set<ActionName>();

  /** キャンバス座標でのカーソル位置（ロックしていない時のみ意味を持つ） */
  mouseX = 0;
  mouseY = 0;

  /** 照準の向き（単位ベクトル） */
  aimX = 1;
  aimY = 0;

  /** ポインタロック中か */
  locked = false;
  /** ロックを試みたが拒否された */
  lockFailed = false;

  /** 感度倍率。1 が既定 */
  sensitivity = 1;

  private canvas: HTMLCanvasElement;
  private listeners: Array<() => void> = [];
  /** ロックを一時的に無効化する（エディタ中など） */
  private lockSuspended = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.attach();
  }

  private attach(): void {
    const onKeyDown = (e: KeyboardEvent) => {
      const a = KEY_MAP[e.code];
      if (!a) return;
      e.preventDefault();
      if (!this.held.has(a)) this.pressedBuffer.add(a);
      this.held.add(a);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const a = KEY_MAP[e.code];
      if (!a) return;
      e.preventDefault();
      this.held.delete(a);
      this.releasedBuffer.add(a);
    };
    const onMouseDown = (e: MouseEvent) => {
      // ロックしていなければ、そのクリックはロック取得だけに使う。
      // ここで射撃まで通すと、エリア開始直後の「照準を掴むための一押し」で
      // 銃声が鳴り、意図せず敵を呼び寄せてしまう。
      if (!this.locked && !this.lockSuspended && !this.lockFailed) {
        e.preventDefault();
        this.requestLock();
        return;
      }
      const a = this.mouseAction(e.button);
      if (!a) return;
      e.preventDefault();
      if (!this.held.has(a)) this.pressedBuffer.add(a);
      this.held.add(a);
    };
    const onMouseUp = (e: MouseEvent) => {
      const a = this.mouseAction(e.button);
      if (!a) return;
      e.preventDefault();
      this.held.delete(a);
      this.releasedBuffer.add(a);
    };
    const onMouseMove = (e: MouseEvent) => {
      if (this.locked) {
        this.rotateAim(e.movementX, e.movementY);
        return;
      }
      const r = this.canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - r.left) / r.width) * this.canvas.width;
      this.mouseY = ((e.clientY - r.top) / r.height) * this.canvas.height;
    };
    const onContext = (e: Event) => e.preventDefault();
    const onBlur = () => {
      // フォーカスを失ったら押しっぱなしを解除（戻ってきた時の暴走を防ぐ）
      for (const a of this.held) this.releasedBuffer.add(a);
      this.held.clear();
    };
    const onLockChange = () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (this.locked) this.lockFailed = false;
    };
    const onLockError = () => {
      this.locked = false;
      this.lockFailed = true;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    this.canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    this.canvas.addEventListener('contextmenu', onContext);
    window.addEventListener('blur', onBlur);
    document.addEventListener('pointerlockchange', onLockChange);
    document.addEventListener('pointerlockerror', onLockError);

    this.listeners.push(() => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      this.canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      this.canvas.removeEventListener('contextmenu', onContext);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('pointerlockchange', onLockChange);
      document.removeEventListener('pointerlockerror', onLockError);
    });
  }

  requestLock(): void {
    if (this.lockSuspended) return;
    const el = this.canvas as HTMLCanvasElement & {
      requestPointerLock?: (opts?: { unadjustedMovement?: boolean }) => Promise<void> | void;
    };
    if (!el.requestPointerLock) {
      this.lockFailed = true;
      return;
    }

    // 環境によっては成功も失敗も通知されないことがある。
    // その場合に入力を受け付けなくなると詰むので、
    // 一定時間ロックされなければ諦めてカーソル方式へ落とす。
    window.setTimeout(() => {
      if (!this.locked) this.lockFailed = true;
    }, 700);
    try {
      // OS 側のマウス加速を切れる環境では切る（狙いが安定する）
      const r = el.requestPointerLock({ unadjustedMovement: true });
      if (r && typeof (r as Promise<void>).catch === 'function') {
        (r as Promise<void>).catch(() => {
          try {
            el.requestPointerLock?.();
          } catch {
            this.lockFailed = true;
          }
        });
      }
    } catch {
      try {
        el.requestPointerLock?.();
      } catch {
        this.lockFailed = true;
      }
    }
  }

  exitLock(): void {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.locked = false;
  }

  /** エディタなど、カーソルが必要な画面で呼ぶ */
  suspendLock(v: boolean): void {
    this.lockSuspended = v;
    if (v) this.exitLock();
  }

  /**
   * マウスの相対移動を照準の回転に変換する。
   *
   * 現在の向きに対して垂直な成分だけを回転量に使う。
   * 「向いている方向へ押しても回らない / 横に押すと回る」という、
   * ハンドルを回すような操作になり、照準が円周上を滑る。
   *
   * 回転量を移動量に対して線形にしているのが要点。
   * ベクトルを足して正規化する方式だと、同じ距離を動かしても
   * mousemove イベントが細かく届くか粗く届くかで回転量が変わり、
   * 速く振ったときだけ効きが変わってしまう。
   */
  private rotateAim(mx: number, my: number): void {
    const perp = -this.aimY * mx + this.aimX * my;
    const dTheta = (perp * Math.max(0.05, this.sensitivity)) / DEFAULT_STIFFNESS;
    if (dTheta === 0) return;
    const cos = Math.cos(dTheta);
    const sin = Math.sin(dTheta);
    const nx = this.aimX * cos - this.aimY * sin;
    const ny = this.aimX * sin + this.aimY * cos;
    const len = Math.hypot(nx, ny) || 1;
    this.aimX = nx / len;
    this.aimY = ny / len;
  }

  /**
   * ロックしていない時の代替経路。
   * カーソルとプレイヤーの位置から向きを求める。
   * 4 つの引数はすべて同じ座標系（内部バッファ座標）で渡すこと。
   */
  syncAimFromCursor(
    cursorX: number,
    cursorY: number,
    playerX: number,
    playerY: number,
  ): void {
    if (this.locked) return;
    const dx = cursorX - playerX;
    const dy = cursorY - playerY;
    const len = Math.hypot(dx, dy);
    if (len < 1e-3) return;
    this.aimX = dx / len;
    this.aimY = dy / len;
  }

  get aimAngle(): number {
    return Math.atan2(this.aimY, this.aimX);
  }

  private mouseAction(button: number): ActionName | null {
    if (button === 0) return 'attack';
    if (button === 2) return 'guard';
    if (button === 1) return 'throw';
    return null;
  }

  beginFrame(): void {
    this.pressed = this.pressedBuffer;
    this.released = this.releasedBuffer;
    this.pressedBuffer = new Set();
    this.releasedBuffer = new Set();
  }

  isDown(a: ActionName): boolean {
    return this.held.has(a);
  }
  wasPressed(a: ActionName): boolean {
    return this.pressed.has(a);
  }
  wasReleased(a: ActionName): boolean {
    return this.released.has(a);
  }

  moveVector(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    if (this.isDown('left')) x -= 1;
    if (this.isDown('right')) x += 1;
    if (this.isDown('up')) y -= 1;
    if (this.isDown('down')) y += 1;
    const l = Math.hypot(x, y);
    if (l > 1e-6) {
      x /= l;
      y /= l;
    }
    return { x, y };
  }

  dispose(): void {
    for (const off of this.listeners) off();
    this.listeners.length = 0;
  }
}
