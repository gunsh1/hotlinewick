/**
 * ワールド。全エンティティの保持と、当たり判定用の矩形リストのキャッシュを行う。
 *
 * 重要なのは「何が何を遮るか」を 1 箇所で定義していること：
 *   移動  … 壁 / 割れていないガラス / 家具 / 閉じたドア
 *   弾    … 壁 / 割れていないガラス / 家具 / 閉じたドア
 *   視界  … 壁 / 閉じたドア            （ガラス越しは見える・家具は腰高で見える）
 *   音    … 壁 / 閉じたドア / ガラス     （枚数で減衰）
 */

import type {
  Actor,
  Bullet,
  Coin,
  Corpse,
  Door,
  Enemy,
  FlungBody,
  Furniture,
  Glass,
  Light,
  Pickup,
  Player,
  Rect,
  Room,
  Thrown,
} from './types';
import type { SceneKind } from '../levels/schema';
import { EventQueue } from '../core/events';
import { Rng } from '../core/rng';

export function doorRect(d: Door): Rect {
  const TH = 6;
  if (Math.abs(Math.cos(d.angle)) > 0.5) {
    // 横向きのドア
    return { x: d.x, y: d.y - TH / 2, w: d.length, h: TH };
  }
  return { x: d.x - TH / 2, y: d.y, w: TH, h: d.length };
}

export class World {
  rooms: Room[] = [];
  walls: Rect[] = [];
  glass: Glass[] = [];
  furniture: Furniture[] = [];
  doors: Door[] = [];
  lights: Light[] = [];

  player!: Player;
  enemies: Enemy[] = [];
  bullets: Bullet[] = [];
  pickups: Pickup[] = [];
  thrown: Thrown[] = [];
  flung: FlungBody[] = [];
  corpses: Corpse[] = [];
  actors: Actor[] = [];
  coins: Coin[] = [];

  events = new EventQueue();
  rng = new Rng();

  /**
   * 場面の種別。攻撃を封じるか、クリア条件が何かがここで決まる。
   * 判定を各所に散らすと必ず食い違うので、World が持って一箇所で参照する。
   */
  kind: SceneKind = 'combat';

  /**
   * コンチネンタルの掟。true の間は発砲・殺害が失敗になる。
   * スクリプトの unlockRule で false になる。
   */
  noKilling = false;
  /** 掟を破った。Game がこれを見て失敗にする */
  ruleBroken = false;
  ruleText = '';

  /** 銃声の届く距離の倍率。大音量の場所では縮む */
  soundMul = 1;

  /**
   * ロビーで「情報」を買った。
   * 見渡し（Shift）の間だけ、壁の向こうの敵の位置に印が出る。
   */
  intel = false;
  /** 今フレーム見渡しているか。描画が読む */
  looking = false;

  /** 拾った金貨（この場面で拾った分） */
  coinsPicked = 0;

  /**
   * 会話の開始要求。システム側は「どの会話か」だけを置き、
   * 実際の再生は Game が行う。こうしておくと戦闘のロジックが
   * 会話の状態機械を知らずに済む。
   *
   * force が true なら、一度見た会話でももう一度出す。
   * 話しかけて何も起きないと壊れて見えるので、能動的な会話は必ず force。
   */
  pendingDialogue: { id: string; force: boolean } | null = null;

  /** 尋問し終えた相手の tag。スクリプトのトリガが読む */
  interrogatedTags: string[] = [];

  /** プレイヤーが今フレーム発砲した。掟の判定に使う */
  playerFired = false;

  /** ワールドの境界（カメラとエディタが使う） */
  bounds: Rect = { x: 0, y: 0, w: 1280, h: 720 };

  /** 経過時間（論理） */
  time = 0;

  /** コンボ */
  combo = 0;
  comboTimer = 0;
  maxCombo = 0;
  kills = 0;
  score = 0;

  /** クリア判定 */
  cleared = false;
  clearTimer = 0;
  /** ゴール地点。全滅後にここへ行くとクリア */
  exit: { x: number; y: number; r: number } | null = null;

  private nextId = 1;
  private geometryDirty = true;

  /**
   * 地形が変わった回数。
   *
   * ドアが開いた・ガラスが割れた、で通れる場所が変わる。
   * 経路探索は結果を使い回すので、「使い回してよいか」をこの数で判断する。
   * dirty フラグの方は rebuild が消費してしまうため、別に持つ必要がある。
   */
  geometryVersion = 0;

  private _moveBlockers: Rect[] = [];
  private _bulletBlockers: Rect[] = [];
  private _sightBlockers: Rect[] = [];
  private _soundBlockers: Rect[] = [];

  newId(): number {
    return this.nextId++;
  }

  /** ドアの開閉やガラスの破壊があったら呼ぶ */
  markGeometryDirty(): void {
    this.geometryDirty = true;
    this.geometryVersion++;
  }

  private rebuild(): void {
    const move: Rect[] = [];
    const bullet: Rect[] = [];
    const sight: Rect[] = [];
    const sound: Rect[] = [];

    for (const w of this.walls) {
      move.push(w);
      bullet.push(w);
      sight.push(w);
      sound.push(w);
    }
    for (const g of this.glass) {
      if (g.broken) continue;
      move.push(g.rect);
      bullet.push(g.rect);
      sound.push(g.rect);
      // ガラスは視界を遮らない（向こうが見える）
    }
    for (const f of this.furniture) {
      move.push(f.rect);
      bullet.push(f.rect);
      // 家具は腰高。視界も音も遮らない
    }
    for (const d of this.doors) {
      if (!d.alive || d.open) continue;
      const r = doorRect(d);
      move.push(r);
      bullet.push(r);
      sight.push(r);
      sound.push(r);
    }

    this._moveBlockers = move;
    this._bulletBlockers = bullet;
    this._sightBlockers = sight;
    this._soundBlockers = sound;
    this.geometryDirty = false;
  }

  private ensure(): void {
    if (this.geometryDirty) this.rebuild();
  }

  get moveBlockers(): readonly Rect[] {
    this.ensure();
    return this._moveBlockers;
  }
  get bulletBlockers(): readonly Rect[] {
    this.ensure();
    return this._bulletBlockers;
  }
  get sightBlockers(): readonly Rect[] {
    this.ensure();
    return this._sightBlockers;
  }
  get soundBlockers(): readonly Rect[] {
    this.ensure();
    return this._soundBlockers;
  }

  /** 弾がどのガラスに当たったか調べる（割るため） */
  glassAt(x: number, y: number): Glass | null {
    for (const g of this.glass) {
      if (g.broken) continue;
      const r = g.rect;
      if (x >= r.x - 2 && x <= r.x + r.w + 2 && y >= r.y - 2 && y <= r.y + r.h + 2) return g;
    }
    return null;
  }

  enemyById(id: number): Enemy | null {
    for (const e of this.enemies) if (e.id === id) return e;
    return null;
  }

  enemyByTag(tag: string): Enemy | null {
    for (const e of this.enemies) if (e.tag === tag) return e;
    return null;
  }

  actorByTag(tag: string): Actor | null {
    for (const a of this.actors) if (a.tag === tag) return a;
    return null;
  }

  doorByTag(tag: string): Door | null {
    for (const d of this.doors) if (d.tag === tag) return d;
    return null;
  }

  aliveEnemies(): number {
    let n = 0;
    for (const e of this.enemies) if (e.alive) n++;
    return n;
  }

  /** 戦う場面か。walk / lobby / cutscene では攻撃そのものを封じる */
  get combatEnabled(): boolean {
    return this.kind === 'combat';
  }

  reset(): void {
    this.rooms = [];
    this.walls = [];
    this.glass = [];
    this.furniture = [];
    this.doors = [];
    this.lights = [];
    this.enemies = [];
    this.bullets = [];
    this.pickups = [];
    this.thrown = [];
    this.flung = [];
    this.corpses = [];
    this.actors = [];
    this.coins = [];
    this.kind = 'combat';
    this.noKilling = false;
    this.ruleBroken = false;
    this.ruleText = '';
    this.soundMul = 1;
    this.looking = false;
    this.coinsPicked = 0;
    this.pendingDialogue = null;
    this.interrogatedTags = [];
    this.playerFired = false;
    this.events.reset();
    this.time = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.kills = 0;
    this.score = 0;
    this.cleared = false;
    this.clearTimer = 0;
    this.exit = null;
    this.nextId = 1;
    this.geometryDirty = true;
    this.geometryVersion++;
  }
}
