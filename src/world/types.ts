/** エンティティ型定義。ECS は使わず、型付き配列 + システム関数で処理する。 */

import type { BossKind, EnemyOutfit, FloorStyle, FurnitureKind } from '../levels/schema';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 武器の実体（テーブル定義ではなく「今この手にある一丁」） */
export interface WeaponInstance {
  id: string;
  /** マガジン内の残弾 */
  ammo: number;
  /** 予備マガジン本数 */
  spareMags: number;
}

export type EnemyType = 'pistol' | 'melee' | 'shotgun' | 'smg' | 'heavy' | 'rifle';

export type AiState =
  | 'idle'
  | 'patrol'
  | 'investigate'
  | 'search'
  /** 諦めて持ち場へ帰っている。ここに入ったら、もうこちらを覚えていない */
  | 'return'
  | 'combat'
  | 'stunned'
  | 'knockdown'
  | 'grabbed';

export interface Player {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  /** 見ている方向（マウス方向） */
  angle: number;
  alive: boolean;

  /** 今手にしている武器 */
  weapon: WeaponInstance;
  /**
   * 腰に回しているもう一丁。1 / 2 キーで持ち替える。
   *
   * 二丁持てることで「拾う＝今の武器を捨てる」ではなくなり、
   * 弾切れの拳銃を捨てずに散弾銃へ持ち替える、といった選択が生まれる。
   */
  stowed: WeaponInstance;
  /** 今 weapon に入っているのがどちらの枠か。HUD の並び順に使う */
  slot: 0 | 1;

  /** 行動硬直の残り時間。0 で自由に動ける */
  recovery: number;
  recoveryTotal: number;
  /** 硬直中に再生している行動（描画とキャンセル判定に使う） */
  action: PlayerAction;

  /** 次に撃てるようになるまで */
  fireCooldown: number;
  reloadTimer: number;
  /** 連射武器の押しっぱなし判定用 */
  triggerHeld: boolean;

  /** 右クリックを押している時間。長押しで「落とす」に変わる */
  interactHeld: number;
  /** 長押しで既に処理済み（離した時に投げないようにする） */
  interactConsumed: boolean;
  /** ドアキックの連続発動を防ぐ */
  doorKickCooldown: number;

  /** 防弾スーツ */
  suitIntegrity: number;
  suitMax: number;
  guarding: boolean;
  guardRaise: number;
  suitBroken: boolean;
  suitBreakTimer: number;

  /** 掴んでいる敵の id。0 なら掴んでいない */
  shieldId: number;
  shieldTimer: number;
  shieldHp: number;

  /**
   * とどめ。
   *
   * 手に持っているものでまるごと変わる。素手は馬乗りになって連打、
   * 刃物は刺して一発、鈍器は叩いて一発、銃は弾 1 発。
   * どれもその場から動けないが、素手だけが長く掛かる。
   * それが「武器を持っているかどうか」の値段になっている。
   */
  finishId: number;
  /** 残りの打撃回数 */
  finishHits: number;
  /** 次の一撃まで（素手では連打の受付間隔、武器では溜め） */
  finishNext: number;
  /** 演出用。0..1 で振りかぶり → 当たる */
  finishSwing: number;
  /** とどめの種類。描画と HUD の表示がこれを読む */
  finishStyle: FinishStyle;
  /** 連打で進むか（素手のみ）。false なら時間で自動的に決まる */
  finishMash: boolean;
  /** 連打が途切れている時間。長いと振りほどかれる */
  finishIdle: number;
  /**
   * とどめを始めた位置。毎フレームここへ戻す。
   * その場から動けないことが、この数秒を危うくしている本体なので、
   * 速度を 0 にするだけでなく座標そのものを固定する。
   */
  finishX: number;
  finishY: number;

  /** 死亡演出 */
  deathTimer: number;
  /** 足音タイマー */
  footstepTimer: number;

  /** 歩行アニメの位相。進んだ距離で回る */
  animT: number;
  /** 撃った直後の反動が残っている時間 */
  recoil: number;

  /** 負傷。移動が遅く、画面が脈打つ */
  wounded: boolean;
  /** スーツを持っていない（ガードそのものが出せない） */
  noSuit: boolean;
  /** 見た目 */
  outfit: PlayerOutfit;
}

export type PlayerOutfit = 'casual' | 'suit' | 'bloody';

/**
 * とどめの種類。
 *   pummel  馬乗りになって連打で殴る（素手、または弾切れの銃）
 *   stab    刺す（ナイフ・斧）
 *   bash    叩き潰す（バット）
 *   execute 至近距離で撃つ。弾を 1 発使う
 */
export type FinishStyle = 'pummel' | 'stab' | 'bash' | 'execute';

export type PlayerAction =
  | 'none'
  | 'melee'
  | 'pickup'
  | 'throw'
  | 'doorKick'
  | 'deflect'
  | 'strike'
  | 'disarm'
  | 'grab'
  | 'finish';

export interface Enemy {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  alive: boolean;

  type: EnemyType;
  weapon: WeaponInstance;

  state: AiState;
  /** 現在の状態に入ってからの経過 */
  stateTime: number;

  /** 視認してから撃つまでのタイマー */
  reactionTimer: number;
  fireCooldown: number;
  reloadTimer: number;
  /** バースト射撃の残弾（連射武器がずっと撃ち続けないように） */
  burstLeft: number;
  burstPause: number;

  /** 怯み・転倒 */
  stunTimer: number;
  knockdownTimer: number;
  /**
   * 這っている。転倒して滑りが止まった後、こちらから離れる方へ這う。
   * 這っている間は血の跡を残す。
   */
  crawling: boolean;
  /** 血の跡を落とす間隔 */
  bleedTimer: number;
  /** とどめを受けている最中（馬乗りにされている） */
  pinned: boolean;

  /** 近接攻撃の振りかぶり残り時間。> 0 なら攻撃モーション中 */
  attackWindup: number;

  /** 最後にプレイヤーを見た（または伝えられた）位置と鮮度 */
  lastKnownX: number;
  lastKnownY: number;
  lastKnownAge: number;
  hasTarget: boolean;

  /** 調査目標 */
  investigateX: number;
  investigateY: number;

  /** 巡回 */
  patrol: { x: number; y: number }[];
  patrolIndex: number;
  /** 巡回地点での待機 */
  waitTimer: number;
  /** 巡回がない敵が向く既定方向 */
  homeAngle: number;
  /**
   * 持ち場。諦めた後ここへ帰る。
   * 帰る先が無いと、音で引っ張り出した敵がその場に居座り、
   * 一度騒いだ部屋の配置が二度と元に戻らなくなる。
   */
  homeX: number;
  homeY: number;

  shoutCooldown: number;
  /** 正面装甲を持つ（heavy） */
  armored: boolean;
  /** 掴まれてからの再掴み待ち */
  regrabCooldown: number;
  /** プレイヤーが今フレーム視界内にいるか（デバッグ表示用） */
  seesPlayer: boolean;

  /** 歩行アニメの位相。進んだ距離で回る */
  animT: number;
  /** 撃った直後の反動が残っている時間 */
  recoil: number;
  /** 気づいた瞬間に頭上へ出す印の残り時間 */
  alertPop: number;

  /**
   * 経路探索の結果。
   *
   * 毎フレーム引き直すと、距離の等しいセルの間で方向が振動して
   * その場で足踏みする。少しの間だけ保持して、目標が動いたら引き直す。
   */
  navAngle: number;
  navTimer: number;
  navGoalX: number;
  navGoalY: number;

  /**
   * ボス。銃弾が全方位で弾かれ、崩してフィニッシュするしかない。
   * 名前のある相手にだけ付ける。
   */
  boss: BossKind | null;
  /** 尋問できる相手。掴んだ時に殺さず会話へ入る */
  interrogate: string | null;
  /** 尋問済み */
  interrogated: boolean;
  /** スクリプトから参照する名前 */
  tag: string;
  /** 場所ごとの装い */
  outfit: EnemyOutfit;
}

/**
 * 会話や案内のために立っている人物。
 *
 * 敵ではないので攻撃してこないが、civilian のものは流れ弾で死ぬ。
 * この街には殺し屋しかいないわけではない、というだけの存在だが、
 * 撃つ前に部屋を見る理由がこれで生まれる。
 */
export interface Actor {
  id: number;
  x: number;
  y: number;
  angle: number;
  /** 顔グラとスプライトの種別 */
  who: string;
  /** 近づいて話せるか */
  talk: boolean;
  tag: string;
  alive: boolean;
  /** プレイヤーについてくる（犬） */
  follow: boolean;
  /** 会話済み（一度話した相手には印を出さない） */
  talked: boolean;

  /** 巻き込まれる側。銃声で逃げ出し、流れ弾で死ぬ */
  civilian: boolean;
  /** 逃げている残り時間。0 なら落ち着いている */
  panic: number;
  vx: number;
  vy: number;
  /** 逃げる方向。毎フレーム選び直すと震えるので保持する */
  fleeAngle: number;

  /** move ビートの補間 */
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  moveT: number;
  moveDur: number;
}

/** 床に落ちている金貨 */
export interface Coin {
  id: number;
  x: number;
  y: number;
  n: number;
  alive: boolean;
  /** 拾った時の浮き上がり演出 */
  pickTimer: number;
}

export interface Bullet {
  id: number;
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  life: number;
  /** 発射者 id。自分には当たらない */
  ownerId: number;
  fromPlayer: boolean;
  weaponId: string;
  suitDamage: number;
  piercesSuit: boolean;
  alive: boolean;
}

/** 床に落ちている武器 */
export interface Pickup {
  id: number;
  x: number;
  y: number;
  angle: number;
  weapon: WeaponInstance;
  /** 落下直後は拾えない（投げた瞬間に拾い直すのを防ぐ） */
  settleTimer: number;
  alive: boolean;
}

/** 飛んでいる投擲武器 */
export interface Thrown {
  id: number;
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  spin: number;
  angle: number;
  weapon: WeaponInstance;
  ownerId: number;
  fromPlayer: boolean;
  blade: boolean;
  life: number;
  alive: boolean;
}

/** 投げ飛ばされた人間（人間盾の投擲） */
export interface FlungBody {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  life: number;
  alive: boolean;
}

export interface Corpse {
  id: number;
  x: number;
  y: number;
  angle: number;
  type: EnemyType | 'player' | 'dog' | 'civilian';
  /** 死亡からの経過。演出に使う */
  age: number;
  /** 味方が発見済みか（何度も驚かない） */
  noticed: boolean;
}

export interface Door {
  id: number;
  /** ヒンジ側の座標 */
  x: number;
  y: number;
  /** 閉じている時の向き（ラジアン）。開くとここから ±90 度回る */
  angle: number;
  length: number;
  open: boolean;
  /** 開閉アニメの進行 0..1 */
  swing: number;
  /** 開く方向 +1 / -1 */
  swingDir: number;
  alive: boolean;
  /** スクリプトから参照する名前 */
  tag: string;
  /** 蹴っても開かない。スクリプトの openDoor でのみ開く */
  locked: boolean;
}

export interface Glass {
  id: number;
  rect: Rect;
  broken: boolean;
  /** 破壊演出用 */
  breakTimer: number;
}

export interface Furniture {
  id: number;
  rect: Rect;
  /** 見た目の種別 */
  kind: FurnitureKind;
}

/** 色と柄を持った床の区画。当たり判定は持たない */
export interface Room {
  rect: Rect;
  style: FloorStyle;
  a: string;
  b: string;
}

/** ライト（疑似ライティング用） */
export interface Light {
  x: number;
  y: number;
  radius: number;
  color: string;
  intensity: number;
  /** 明滅の速さ。0 なら固定 */
  flicker: number;
}
