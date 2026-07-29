/**
 * キーボード + マウス入力。
 *
 * 照準はポインタロックを使うが、狙うのは「カーソルのある位置」。
 * ロックするのはカーソルをウィンドウの外へ逃がさないためだけで、
 * ロック中は自前のカーソル座標を相対移動で動かし、画面内を自由に動く。
 * 実カーソルと同じ感覚のまま、画面端で狙いが止まらなくなる。
 *
 * ロックできない環境では実カーソルの位置をそのまま使う。
 * どちらの経路でも「カーソルの位置を狙う」という結果は同じ。
 *
 * 論理更新が固定タイムステップなので、「押した瞬間」はフレームを
 * またいで取りこぼさないようバッファし、update 側が consume する。
 */

export type ActionName =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  /** 左クリック：殴る / 振る / 撃つ */
  | 'attack'
  /** 右クリック：奪う / 拾う / 投げる（長押しで落とす） */
  | 'interact'
  /** Space：フィニッシュ / 人間盾 */
  | 'action'
  /** Shift：見渡す */
  | 'look'
  /** Q：防弾スーツガード（企画書の John Wick 要素。元の一覧には無い追加分） */
  | 'guard'
  /** E：リロード（同上） */
  | 'reload'
  /** 1 / 2：武器の持ち替え */
  | 'slot1'
  | 'slot2'
  | 'restart'
  | 'pause'
  | 'debug'
  | 'editor';

const KEY_MAP: Record<string, ActionName> = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'action',
  ShiftLeft: 'look',
  ShiftRight: 'look',
  KeyQ: 'guard',
  KeyE: 'reload',
  Digit1: 'slot1',
  Numpad1: 'slot1',
  Digit2: 'slot2',
  Numpad2: 'slot2',
  KeyR: 'restart',
  Escape: 'pause',
  F1: 'debug',
  F2: 'editor',
};

export class Input {
  private held = new Set<ActionName>();
  private pressedBuffer = new Set<ActionName>();
  private releasedBuffer = new Set<ActionName>();
  private pressed = new Set<ActionName>();
  private released = new Set<ActionName>();

  /** 照準カーソルの位置（表示キャンバスのピクセル座標） */
  cursorX = 0;
  cursorY = 0;

  /** ポインタロック中か */
  locked = false;
  /** ロックを試みたが成立しなかった（カーソル方式へフォールバック） */
  lockFailed = false;

  /** 感度倍率。1 が既定 */
  sensitivity = 1;

  private canvas: HTMLCanvasElement;
  private listeners: Array<() => void> = [];
  private lockSuspended = false;
  private cursorInitialized = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.attach();
  }

  private centerCursor(): void {
    this.cursorX = this.canvas.width / 2;
    this.cursorY = this.canvas.height / 2;
    this.cursorInitialized = true;
  }

  /** CSS ピクセル → キャンバスピクセルの倍率 */
  private canvasScale(): number {
    const r = this.canvas.getBoundingClientRect();
    if (r.width < 1) return 1;
    return this.canvas.width / r.width;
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
      // ここで射撃まで通すと、開始直後の「照準を掴むための一押し」で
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
      if (!this.cursorInitialized) this.centerCursor();

      if (this.locked) {
        // ロック中は相対移動でカーソルを動かし、画面内に留める
        const s = this.canvasScale() * Math.max(0.05, this.sensitivity);
        this.cursorX += e.movementX * s;
        this.cursorY += e.movementY * s;
        this.clampCursor();
        return;
      }

      const r = this.canvas.getBoundingClientRect();
      this.cursorX = ((e.clientX - r.left) / r.width) * this.canvas.width;
      this.cursorY = ((e.clientY - r.top) / r.height) * this.canvas.height;
      this.clampCursor();
    };
    const onContext = (e: Event) => e.preventDefault();
    const onBlur = () => {
      for (const a of this.held) this.releasedBuffer.add(a);
      this.held.clear();
    };
    const onLockChange = () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (this.locked) {
        this.lockFailed = false;
        if (!this.cursorInitialized) this.centerCursor();
      }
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

  private clampCursor(): void {
    const m = 2;
    this.cursorX = Math.max(m, Math.min(this.canvas.width - m, this.cursorX));
    this.cursorY = Math.max(m, Math.min(this.canvas.height - m, this.cursorY));
  }

  /** 画面サイズが変わった時に呼ぶ。カーソルを画面内へ引き戻す */
  onResize(): void {
    if (!this.cursorInitialized) this.centerCursor();
    else this.clampCursor();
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

  /** エディタなど、実カーソルが必要な画面で呼ぶ */
  suspendLock(v: boolean): void {
    this.lockSuspended = v;
    if (v) this.exitLock();
  }

  private mouseAction(button: number): ActionName | null {
    if (button === 0) return 'attack';
    if (button === 2) return 'interact';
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
