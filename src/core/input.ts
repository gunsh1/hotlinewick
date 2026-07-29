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
  /** R / E：リロード（同上）。E はロビーのサービスも開く */
  | 'reload'
  /** 1 / 2：武器の持ち替え */
  | 'slot1'
  | 'slot2'
  /**
   * Backspace：自分からやり直す。
   *
   * 以前は R だったが、R は撃つゲームでは必ずリロードに割り当たっている。
   * 弾を込めたつもりでステージが最初から始まるのが最悪なので、
   * 自発的なやり直しは押し間違えようのない位置へ移した。
   * 死んだ後・掟を破った後だけは R でもクリックでもやり直せる。
   */
  | 'restart'
  | 'pause'
  | 'debug'
  | 'editor'
  /**
   * チート。デバッグ表示を出している間だけ効く。
   *
   * 遊んでいる最中に使うキーとは重ねていない。押し間違えて無敵になると、
   * そのあと何をしても手応えが無いのに理由が分からなくなる。
   */
  | 'devGod'
  | 'devAmmo'
  | 'devFreeze'
  | 'devGhost'
  | 'devKill'
  | 'devWeapon'
  | 'devCoins'
  | 'devSlower'
  | 'devFaster';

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
  KeyR: 'reload',
  Digit1: 'slot1',
  Numpad1: 'slot1',
  Digit2: 'slot2',
  Numpad2: 'slot2',
  Backspace: 'restart',
  Escape: 'pause',
  F1: 'debug',
  // 右 Alt。F1 は環境によってブラウザ側に取られるので、
  // 手が離れない位置にもうひとつ用意しておく
  AltRight: 'debug',
  F2: 'editor',
  // チート。ゲーム側で使っていないキーだけを選んである
  KeyG: 'devGod',
  KeyH: 'devAmmo',
  KeyJ: 'devFreeze',
  KeyL: 'devGhost',
  KeyK: 'devKill',
  KeyN: 'devWeapon',
  KeyM: 'devCoins',
  Comma: 'devSlower',
  Period: 'devFaster',
};

export class Input {
  private held = new Set<ActionName>();
  private pressedBuffer = new Set<ActionName>();
  private releasedBuffer = new Set<ActionName>();
  private pressed = new Set<ActionName>();
  private released = new Set<ActionName>();
  /**
   * 「押されているが、無かったことにする」もの。
   *
   * 左クリックは撃つ・話す・会話を送る・やり直す・ポインタを掴む、と
   * 場面によって別の意味を持つ。ある画面がその一押しを使い切ったのに
   * 次の画面へそのまま渡すと、会話を閉じた瞬間に発砲する、といった
   * 事故が必ず起きる。使い切った側がここへ入れ、**指を離すまで無効**にする。
   */
  private swallowed = new Set<ActionName>();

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
      this.swallowed.delete(a);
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
      this.swallowed.delete(a);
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
      this.swallowed.clear();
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

  /**
   * その一押しを使い切ったことにする。指を離すまで下流には届かない。
   *
   * 会話を閉じた・メニューで決定した・ポーズを解いた、の直後に呼ぶ。
   * 時間で解除する方式（0.2 秒無効にするなど）にすると、
   * 押しっぱなしの連射武器では待った先でやはり暴発する。
   */
  swallow(...actions: ActionName[]): void {
    for (const a of actions) {
      this.swallowed.add(a);
      this.pressed.delete(a);
      this.pressedBuffer.delete(a);
    }
  }

  isDown(a: ActionName): boolean {
    return this.held.has(a) && !this.swallowed.has(a);
  }
  wasPressed(a: ActionName): boolean {
    return this.pressed.has(a) && !this.swallowed.has(a);
  }
  wasReleased(a: ActionName): boolean {
    return this.released.has(a) && !this.swallowed.has(a);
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
