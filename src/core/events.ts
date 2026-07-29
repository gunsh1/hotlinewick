/**
 * フレーム内イベントキュー。
 *
 * 音は「発生したその場で敵に配信」ではなく、いったんキューに積んで
 * 次の知覚フェーズでまとめて配信する。そうしないと敵の反応が
 * 「更新順序のどこで音が鳴ったか」に依存して不安定になる。
 */

export type SoundKind =
  | 'gunshot'
  | 'silenced'
  | 'melee'
  | 'bodyfall'
  | 'weapondrop'
  | 'glass'
  | 'doorkick'
  | 'dooropen'
  | 'footstep'
  | 'shout';

/** ゲームロジック上の「音」。半径内の敵が調査行動を起こす */
export interface SoundEvent {
  kind: SoundKind;
  x: number;
  y: number;
  /** 伝播半径（ワールド単位） */
  radius: number;
  /** 発生源。自分の出した音には反応しない */
  sourceId: number;
  /** プレイヤー由来か（敵が「敵対者がいる」と判断する材料） */
  fromPlayer: boolean;
  /** 銃声の音色を選ぶための武器 ID（音響層のみが使う） */
  weaponId?: string;
}

/** 演出用イベント。render / audio 層が消費する */
export type FxKind =
  | 'muzzle'
  | 'impact'
  | 'blood'
  | 'suitHit'
  | 'glassBreak'
  | 'doorKick'
  | 'casing'
  | 'finish'
  | 'disarm'
  | 'shieldBreak'
  /** ボスに弾が弾かれた。効かないことを一目で伝えるための火花 */
  | 'bossBlock'
  /** 金貨を拾った */
  | 'coin'
  /** 燃えている */
  | 'fire'
  /** とどめの一打。まだ死んでいない段階の血しぶき */
  | 'pummel'
  /** 至近距離の散弾・とどめの最後の一撃。肉片が飛ぶ */
  | 'gore'
  /** 這っている敵が落とす血の跡 */
  | 'bleed';

export interface FxEvent {
  kind: FxKind;
  x: number;
  y: number;
  angle: number;
  /** 強さ 0..1+。カメラシェイクや粒子数に使う */
  power: number;
}

export class EventQueue {
  sounds: SoundEvent[] = [];
  fx: FxEvent[] = [];
  /** 直近フレームで配信対象になる音（知覚フェーズが読む） */
  private pendingSounds: SoundEvent[] = [];

  emitSound(e: SoundEvent): void {
    this.pendingSounds.push(e);
  }

  emitFx(kind: FxKind, x: number, y: number, angle = 0, power = 1): void {
    this.fx.push({ kind, x, y, angle, power });
  }

  /**
   * 知覚フェーズの直前に呼ぶ。前フレームまでに積まれた音を
   * 「今フレームで聞こえる音」として確定させる。
   */
  flushSounds(): void {
    this.sounds = this.pendingSounds;
    this.pendingSounds = [];
  }

  /** 描画・音響が消費し終えたら呼ぶ */
  clearFx(): void {
    this.fx.length = 0;
  }

  reset(): void {
    this.sounds.length = 0;
    this.fx.length = 0;
    this.pendingSounds.length = 0;
  }
}
