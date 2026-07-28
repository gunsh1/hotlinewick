/**
 * ブラウザ内レベルエディタ（F2）。
 *
 * 企画書 6 章の「各部屋を小規模な戦闘パズルとして設計する」は
 * 敵 1 体の位置や向きを何十回も動かす作業になる。そこを手打ちの
 * JSON で回すと制作速度が桁で落ちるので、最初から用意する。
 *
 * 操作：
 *   左ドラッグ  … 選択中のツールで矩形を置く / エンティティを置く
 *   右クリック  … 削除
 *   ドラッグ移動… 既存のエンティティを掴んで移動（SELECT ツール）
 *   ホイール    … 選択中の敵の向きを回す
 *   中ドラッグ  … 視点移動
 */

import { getWeapon, PICKABLE_WEAPON_IDS } from '../config/weapons';
import { deg } from '../core/math';
import { createEnemy, createPickup, makeWeapon } from '../entities/factory';
import { loadLevel, serializeLevel } from '../levels/loader';
import { emptyLevel, getTheme, THEMES, type LevelData, type ThemeId } from '../levels/schema';
import type { Camera } from '../render/camera';
import type { Enemy, EnemyType, Rect } from '../world/types';
import type { World } from '../world/world';
import { doorRect } from '../world/world';

type Tool =
  | 'select'
  | 'wall'
  | 'glass'
  | 'furniture'
  | 'door-h'
  | 'door-v'
  | 'light'
  | 'start'
  | 'exit'
  | `enemy:${EnemyType}`
  | `pickup:${string}`;

const GRID = 20;

const ENEMY_TYPES: EnemyType[] = ['pistol', 'melee', 'shotgun', 'smg', 'heavy', 'rifle'];

export class Editor {
  active = false;
  private tool: Tool = 'wall';
  private world: World;
  private cam: Camera;
  private ui: HTMLElement;
  private canvas: HTMLCanvasElement;

  private data: LevelData;

  /** 矩形ドラッグ中 */
  private dragging = false;
  private dragStart = { x: 0, y: 0 };
  private dragEnd = { x: 0, y: 0 };

  /** SELECT で掴んでいるもの */
  private grabbedEnemy: Enemy | null = null;
  private grabbedPickupId = 0;
  private grabbedLightIndex = -1;

  /** 巡回路の編集対象 */
  private patrolTarget: Enemy | null = null;

  private panning = false;
  private panStart = { x: 0, y: 0, camx: 0, camy: 0 };

  private statusText = '';

  onTestPlay: ((data: LevelData) => void) | null = null;

  /** 表示 px → 内部バッファ px の換算に必要なので Game ごと受け取る */
  private game: { world: World; renderer: { camera: Camera; canvas: HTMLCanvasElement; pixelScale: number } };

  constructor(
    game: { world: World; renderer: { camera: Camera; canvas: HTMLCanvasElement; pixelScale: number } },
    ui: HTMLElement,
  ) {
    this.game = game;
    this.world = game.world;
    this.cam = game.renderer.camera;
    this.canvas = game.renderer.canvas;
    this.ui = ui;
    this.data = emptyLevel();
    this.buildUi();
    this.attach();
  }

  /** 現在プレイ中のレベルを読み込んで編集する */
  open(data: LevelData): void {
    this.data = JSON.parse(JSON.stringify(data)) as LevelData;
    loadLevel(this.world, this.data);
    this.active = true;
    this.ui.classList.add('active');
    this.canvas.style.cursor = 'crosshair';
    this.refreshUi();
  }

  close(): void {
    this.active = false;
    this.ui.classList.remove('active');
    this.canvas.style.cursor = 'none';
  }

  private snap(v: number): number {
    return Math.round(v / GRID) * GRID;
  }

  private mouseWorld(e: MouseEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    // 表示座標 → 表示キャンバス px → 内部バッファ px → ワールド
    const sx = ((e.clientX - r.left) / r.width) * this.canvas.width;
    const sy = ((e.clientY - r.top) / r.height) * this.canvas.height;
    const s = this.game.renderer.pixelScale;
    return this.cam.screenToWorld(sx / s, sy / s);
  }

  // ---------------------------------------------------------------- 入力

  private attach(): void {
    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      e.preventDefault();
      const p = this.mouseWorld(e);

      if (e.button === 1) {
        this.panning = true;
        this.panStart = { x: e.clientX, y: e.clientY, camx: this.cam.x, camy: this.cam.y };
        return;
      }

      if (e.button === 2) {
        this.deleteAt(p.x, p.y);
        return;
      }

      if (this.tool === 'select') {
        this.grabAt(p.x, p.y, e.shiftKey);
        return;
      }

      if (this.isRectTool()) {
        this.dragging = true;
        this.dragStart = { x: this.snap(p.x), y: this.snap(p.y) };
        this.dragEnd = { ...this.dragStart };
        return;
      }

      this.placePoint(p.x, p.y);
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.active) return;
      const p = this.mouseWorld(e);

      if (this.panning) {
        const r = this.canvas.getBoundingClientRect();
        const scale =
          this.canvas.width / r.width / this.game.renderer.pixelScale / this.cam.zoom;
        this.cam.x = this.panStart.camx - (e.clientX - this.panStart.x) * scale;
        this.cam.y = this.panStart.camy - (e.clientY - this.panStart.y) * scale;
        return;
      }

      if (this.dragging) {
        this.dragEnd = { x: this.snap(p.x), y: this.snap(p.y) };
        return;
      }

      if (this.grabbedEnemy) {
        this.grabbedEnemy.x = this.snap(p.x);
        this.grabbedEnemy.y = this.snap(p.y);
      } else if (this.grabbedPickupId) {
        const pk = this.world.pickups.find((q) => q.id === this.grabbedPickupId);
        if (pk) {
          pk.x = this.snap(p.x);
          pk.y = this.snap(p.y);
        }
      } else if (this.grabbedLightIndex >= 0) {
        const l = this.world.lights[this.grabbedLightIndex];
        if (l) {
          l.x = this.snap(p.x);
          l.y = this.snap(p.y);
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (!this.active) return;
      if (e.button === 1) {
        this.panning = false;
        return;
      }
      if (this.dragging) {
        this.dragging = false;
        this.commitRect();
      }
      this.grabbedEnemy = null;
      this.grabbedPickupId = 0;
      this.grabbedLightIndex = -1;
    });

    this.canvas.addEventListener('wheel', (e) => {
      if (!this.active) return;
      e.preventDefault();
      const p = this.mouseWorld(e);
      const en = this.enemyAt(p.x, p.y);
      if (en) {
        en.homeAngle += Math.sign(e.deltaY) * (Math.PI / 12);
        en.angle = en.homeAngle;
        return;
      }
      const li = this.lightIndexAt(p.x, p.y);
      if (li >= 0) {
        const l = this.world.lights[li];
        l.radius = Math.max(60, l.radius - Math.sign(e.deltaY) * 20);
        return;
      }
      // それ以外はズーム
      this.cam.zoom = Math.max(0.2, Math.min(2, this.cam.zoom - Math.sign(e.deltaY) * 0.08));
    });
  }

  private isRectTool(): boolean {
    return this.tool === 'wall' || this.tool === 'glass' || this.tool === 'furniture' || this.tool === 'door-h' || this.tool === 'door-v';
  }

  // ---------------------------------------------------------------- 配置

  private commitRect(): void {
    const x = Math.min(this.dragStart.x, this.dragEnd.x);
    const y = Math.min(this.dragStart.y, this.dragEnd.y);
    let w = Math.abs(this.dragEnd.x - this.dragStart.x);
    let h = Math.abs(this.dragEnd.y - this.dragStart.y);
    if (w < GRID) w = GRID;
    if (h < GRID) h = GRID;

    switch (this.tool) {
      case 'wall':
        this.world.walls.push({ x, y, w, h });
        break;
      case 'glass':
        this.world.glass.push({ id: this.world.newId(), rect: { x, y, w, h }, broken: false, breakTimer: 0 });
        break;
      case 'furniture':
        this.world.furniture.push({ id: this.world.newId(), rect: { x, y, w, h }, kind: 'crate' });
        break;
      case 'door-h':
        this.world.doors.push({
          id: this.world.newId(),
          x,
          y,
          angle: 0,
          length: Math.max(GRID, w),
          open: false,
          swing: 0,
          swingDir: 1,
          alive: true,
          tag: '',
          locked: false,
        });
        break;
      case 'door-v':
        this.world.doors.push({
          id: this.world.newId(),
          x,
          y,
          angle: Math.PI / 2,
          length: Math.max(GRID, h),
          open: false,
          swing: 0,
          swingDir: 1,
          alive: true,
          tag: '',
          locked: false,
        });
        break;
      default:
        break;
    }
    this.world.markGeometryDirty();
    this.status('placed');
  }

  private placePoint(wx: number, wy: number): void {
    const x = this.snap(wx);
    const y = this.snap(wy);

    if (this.tool === 'light') {
      this.world.lights.push({
        x,
        y,
        radius: 320,
        color: getTheme(this.data.theme).accent,
        intensity: 0.7,
        flicker: 0,
      });
      this.status('light');
      return;
    }
    if (this.tool === 'start') {
      this.world.player.x = x;
      this.world.player.y = y;
      this.data.start = { x, y, angle: this.data.start.angle };
      this.status('start');
      return;
    }
    if (this.tool === 'exit') {
      this.world.exit = { x, y, r: 46 };
      this.status('exit');
      return;
    }
    if (this.tool.startsWith('enemy:')) {
      const type = this.tool.slice(6) as EnemyType;
      const en = createEnemy(this.world, x, y, type, 0);
      this.world.enemies.push(en);
      this.status(`${type}`);
      return;
    }
    if (this.tool.startsWith('pickup:')) {
      const id = this.tool.slice(7);
      createPickup(this.world, x, y, makeWeapon(id), 0, 0);
      this.status(id);
      return;
    }
  }

  private grabAt(wx: number, wy: number, shift: boolean): void {
    const en = this.enemyAt(wx, wy);
    if (en) {
      if (shift) {
        // Shift+クリックで巡回路を編集
        this.patrolTarget = this.patrolTarget === en ? null : en;
        this.status(this.patrolTarget ? 'patrol edit ON (click to add points)' : 'patrol edit OFF');
        return;
      }
      this.grabbedEnemy = en;
      return;
    }
    if (this.patrolTarget) {
      this.patrolTarget.patrol.push({ x: this.snap(wx), y: this.snap(wy) });
      this.patrolTarget.state = 'patrol';
      this.status(`patrol point ${this.patrolTarget.patrol.length}`);
      return;
    }
    const pk = this.pickupAt(wx, wy);
    if (pk) {
      this.grabbedPickupId = pk;
      return;
    }
    const li = this.lightIndexAt(wx, wy);
    if (li >= 0) this.grabbedLightIndex = li;
  }

  private deleteAt(wx: number, wy: number): void {
    const w = this.world;

    const en = this.enemyAt(wx, wy);
    if (en) {
      w.enemies = w.enemies.filter((e) => e !== en);
      if (this.patrolTarget === en) this.patrolTarget = null;
      this.status('deleted enemy');
      return;
    }
    const pkId = this.pickupAt(wx, wy);
    if (pkId) {
      w.pickups = w.pickups.filter((p) => p.id !== pkId);
      this.status('deleted pickup');
      return;
    }
    const li = this.lightIndexAt(wx, wy);
    if (li >= 0) {
      w.lights.splice(li, 1);
      this.status('deleted light');
      return;
    }
    for (let i = w.doors.length - 1; i >= 0; i--) {
      if (this.pointInRect(wx, wy, doorRect(w.doors[i]), 6)) {
        w.doors.splice(i, 1);
        w.markGeometryDirty();
        this.status('deleted door');
        return;
      }
    }
    for (let i = w.glass.length - 1; i >= 0; i--) {
      if (this.pointInRect(wx, wy, w.glass[i].rect, 2)) {
        w.glass.splice(i, 1);
        w.markGeometryDirty();
        this.status('deleted glass');
        return;
      }
    }
    for (let i = w.furniture.length - 1; i >= 0; i--) {
      if (this.pointInRect(wx, wy, w.furniture[i].rect, 2)) {
        w.furniture.splice(i, 1);
        w.markGeometryDirty();
        this.status('deleted furniture');
        return;
      }
    }
    for (let i = w.walls.length - 1; i >= 0; i--) {
      if (this.pointInRect(wx, wy, w.walls[i], 2)) {
        w.walls.splice(i, 1);
        w.markGeometryDirty();
        this.status('deleted wall');
        return;
      }
    }
  }

  private pointInRect(x: number, y: number, r: Rect, pad: number): boolean {
    return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
  }

  private enemyAt(x: number, y: number): Enemy | null {
    for (const e of this.world.enemies) {
      if (Math.hypot(e.x - x, e.y - y) < e.radius + 5) return e;
    }
    return null;
  }

  private pickupAt(x: number, y: number): number {
    for (const p of this.world.pickups) {
      if (Math.hypot(p.x - x, p.y - y) < 14) return p.id;
    }
    return 0;
  }

  private lightIndexAt(x: number, y: number): number {
    for (let i = 0; i < this.world.lights.length; i++) {
      const l = this.world.lights[i];
      if (Math.hypot(l.x - x, l.y - y) < 14) return i;
    }
    return -1;
  }

  // ---------------------------------------------------------------- 描画

  draw(ctx: CanvasRenderingContext2D): void {
    if (!this.active) return;

    ctx.save();

    // グリッド
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = '#6a6480';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (let x = 0; x <= this.world.bounds.w; x += GRID * 2) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.world.bounds.h);
    }
    for (let y = 0; y <= this.world.bounds.h; y += GRID * 2) {
      ctx.moveTo(0, y);
      ctx.lineTo(this.world.bounds.w, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // ライト位置
    for (const l of this.world.lights) {
      ctx.strokeStyle = l.color;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(l.x, l.y, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.18;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 巡回路
    for (const e of this.world.enemies) {
      if (e.patrol.length === 0) continue;
      ctx.strokeStyle = e === this.patrolTarget ? '#ffd24a' : '#4ad0ff';
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      for (const p of e.patrol) ctx.lineTo(p.x, p.y);
      if (e.patrol.length > 1) ctx.lineTo(e.patrol[0].x, e.patrol[0].y);
      ctx.stroke();
      for (const p of e.patrol) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // 開始地点
    ctx.strokeStyle = '#4affa0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.world.player.x, this.world.player.y, 16, 0, Math.PI * 2);
    ctx.stroke();

    // ドラッグ中のプレビュー
    if (this.dragging) {
      const x = Math.min(this.dragStart.x, this.dragEnd.x);
      const y = Math.min(this.dragStart.y, this.dragEnd.y);
      const w = Math.max(GRID, Math.abs(this.dragEnd.x - this.dragStart.x));
      const h = Math.max(GRID, Math.abs(this.dragEnd.y - this.dragStart.y));
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = this.tool === 'glass' ? '#9fdcff' : this.tool === 'furniture' ? '#8a6a4a' : '#ff3c78';
      ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  // ---------------------------------------------------------------- UI

  private buildUi(): void {
    this.ui.innerHTML = '';

    const sec = (title: string): HTMLElement => {
      const d = document.createElement('div');
      d.className = 'sec';
      const h = document.createElement('h3');
      h.textContent = title;
      d.appendChild(h);
      this.ui.appendChild(d);
      return d;
    };

    const btn = (parent: HTMLElement, label: string, onClick: () => void, tool?: Tool): HTMLButtonElement => {
      const b = document.createElement('button');
      b.textContent = label;
      if (tool) b.dataset.tool = tool;
      b.addEventListener('click', onClick);
      parent.appendChild(b);
      return b;
    };

    const tools = sec('TOOLS');
    const toolDefs: [string, Tool][] = [
      ['SELECT / MOVE', 'select'],
      ['WALL', 'wall'],
      ['GLASS', 'glass'],
      ['FURNITURE', 'furniture'],
      ['DOOR (horizontal)', 'door-h'],
      ['DOOR (vertical)', 'door-v'],
      ['LIGHT', 'light'],
      ['PLAYER START', 'start'],
      ['EXIT', 'exit'],
    ];
    for (const [label, t] of toolDefs) {
      btn(tools, label, () => this.setTool(t), t);
    }

    const enemies = sec('ENEMIES');
    for (const t of ENEMY_TYPES) {
      btn(enemies, t.toUpperCase(), () => this.setTool(`enemy:${t}` as Tool), `enemy:${t}` as Tool);
    }

    const pickups = sec('WEAPONS');
    for (const id of PICKABLE_WEAPON_IDS) {
      btn(pickups, getWeapon(id).name, () => this.setTool(`pickup:${id}` as Tool), `pickup:${id}` as Tool);
    }

    const themeSec = sec('THEME');
    for (const id of Object.keys(THEMES) as ThemeId[]) {
      btn(themeSec, THEMES[id].name, () => {
        this.data.theme = id;
        this.status(`theme ${id}`);
      });
    }

    const io = sec('LEVEL');
    btn(io, '▶ TEST PLAY', () => {
      const d = serializeLevel(this.world, this.data);
      this.data = d;
      this.close();
      this.onTestPlay?.(d);
    });
    btn(io, 'EXPORT JSON', () => {
      const d = serializeLevel(this.world, this.data);
      this.data = d;
      const ta = this.ui.querySelector('textarea');
      if (ta) ta.value = JSON.stringify(d, null, 1);
      void navigator.clipboard?.writeText(JSON.stringify(d, null, 1)).catch(() => undefined);
      this.status('exported (also copied)');
    });
    btn(io, 'IMPORT JSON', () => {
      const ta = this.ui.querySelector('textarea');
      if (!ta || !ta.value.trim()) return;
      try {
        const d = JSON.parse(ta.value) as LevelData;
        this.data = d;
        loadLevel(this.world, d);
        this.status('imported');
      } catch {
        this.status('JSON parse error');
      }
    });
    btn(io, 'CLEAR ENEMIES', () => {
      this.world.enemies = [];
      this.status('enemies cleared');
    });
    btn(io, 'NEW EMPTY LEVEL', () => {
      this.data = emptyLevel();
      loadLevel(this.world, this.data);
      this.status('new level');
    });

    const ta = document.createElement('textarea');
    ta.spellcheck = false;
    io.appendChild(ta);

    const help = sec('HELP');
    const p = document.createElement('div');
    p.style.color = '#8a8598';
    p.innerHTML = [
      'LMB drag&nbsp;— place',
      'RMB&nbsp;— delete',
      'MMB drag&nbsp;— pan',
      'wheel&nbsp;— rotate enemy / resize light / zoom',
      'SELECT + Shift-click enemy&nbsp;— edit patrol',
      'F2&nbsp;— back to game',
    ].join('<br>');
    help.appendChild(p);

    const st = document.createElement('div');
    st.id = 'ed-status';
    st.style.color = '#9fe8d8';
    st.style.marginTop = '8px';
    this.ui.appendChild(st);
  }

  private setTool(t: Tool): void {
    this.tool = t;
    this.patrolTarget = null;
    this.refreshUi();
    this.status(t);
  }

  private refreshUi(): void {
    this.ui.querySelectorAll('button').forEach((b) => {
      const el = b as HTMLButtonElement;
      el.classList.toggle('sel', el.dataset.tool === this.tool);
    });
  }

  private status(s: string): void {
    this.statusText = s;
    const el = this.ui.querySelector('#ed-status');
    if (el) el.textContent = s;
  }

  get status_(): string {
    return this.statusText;
  }

  /** カメラをレベル全体が入るように合わせる */
  fitCamera(): void {
    const b = this.world.bounds;
    this.cam.snapTo(b.x + b.w / 2, b.y + b.h / 2);
    const zx = this.cam.viewW / b.w;
    const zy = this.cam.viewH / b.h;
    this.cam.zoom = Math.min(zx, zy) * 0.92;
  }

  get currentData(): LevelData {
    return this.data;
  }

  /** 敵の向きを度で表示するための補助 */
  static angleDeg(e: Enemy): number {
    return Math.round((e.homeAngle * 180) / Math.PI);
  }
}

export { deg };
