/**
 * キーボード + マウス入力。
 * 論理更新が固定タイムステップなので「押した瞬間」はフレームをまたいで
 * 取りこぼさないようにバッファし、update() 側が consume する。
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

export class Input {
  /** 現在押されている */
  private held = new Set<ActionName>();
  /** 前回 update 以降に押された（未消費） */
  private pressedBuffer = new Set<ActionName>();
  /** 前回 update 以降に離された（未消費） */
  private releasedBuffer = new Set<ActionName>();

  /** 論理フレーム内で参照するスナップショット */
  private pressed = new Set<ActionName>();
  private released = new Set<ActionName>();

  /** キャンバス座標でのマウス位置 */
  mouseX = 0;
  mouseY = 0;
  /** ホイールの累積（武器切替などに使う余地） */
  wheel = 0;

  private canvas: HTMLCanvasElement;
  private listeners: Array<() => void> = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.attach();
  }

  private attach(): void {
    const onKeyDown = (e: KeyboardEvent) => {
      const a = KEY_MAP[e.code];
      if (!a) return;
      // Tab / Space / F1 はブラウザ既定動作を潰す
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
      const r = this.canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - r.left) / r.width) * this.canvas.width;
      this.mouseY = ((e.clientY - r.top) / r.height) * this.canvas.height;
    };
    const onWheel = (e: WheelEvent) => {
      this.wheel += Math.sign(e.deltaY);
    };
    const onContext = (e: Event) => e.preventDefault();
    const onBlur = () => {
      // フォーカスを失ったら押しっぱなし状態を解除（戻ってきた時の暴走を防ぐ）
      for (const a of this.held) this.releasedBuffer.add(a);
      this.held.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    this.canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('wheel', onWheel, { passive: true });
    this.canvas.addEventListener('contextmenu', onContext);
    window.addEventListener('blur', onBlur);

    this.listeners.push(() => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      this.canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('wheel', onWheel);
      this.canvas.removeEventListener('contextmenu', onContext);
      window.removeEventListener('blur', onBlur);
    });
  }

  private mouseAction(button: number): ActionName | null {
    if (button === 0) return 'attack';
    if (button === 2) return 'guard';
    if (button === 1) return 'throw';
    return null;
  }

  /** 論理フレーム開始時に呼ぶ。バッファをスナップショットへ移す */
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

  /** 移動入力を -1..1 の正規化ベクトルで返す */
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
