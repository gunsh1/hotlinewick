/**
 * 場面のスクリプト。
 *
 * 二種類ある。混ぜないのが要点で、片方に寄せると必ず破綻する。
 *
 *   triggers … 「こうなったらこうする」。戦闘中の出来事に反応する。
 *               マーカスの援護射撃、増援、掟の解除、扉の開放。
 *   timeline … 「上から順に再生する」。操作を奪った場面の台本。
 *
 * timeline のビートは基本的に即時で、次のビートへすぐ進む。
 * 時間を消費するのは wait / dialogue / text の 3 つだけ。
 * camera と move と fade は補間を開始するだけで止まらないので、
 * 「カメラを寄せながら歩かせ、その間に喋らせる」が自然に書ける。
 */

import type { LevelEnemy, RectTuple } from '../levels/schema';

// ---------------------------------------------------------------- トリガ

export type TriggerWhen =
  /** 場面の開始直後 */
  | { at: 'start' }
  /** 開始から t 秒後 */
  | { at: 'time'; t: number }
  /** プレイヤーがこの矩形に入った */
  | { at: 'enterRect'; r: RectTuple }
  /** 生存している敵が n 体以下になった */
  | { at: 'enemiesBelow'; n: number }
  /** tag の相手を尋問し終えた */
  | { at: 'interrogated'; tag: string }
  /** tag のボスを倒した */
  | { at: 'killed'; tag: string }
  /** プレイヤーが発砲した（掟を破った瞬間を捕まえる） */
  | { at: 'playerFired' };

export type TriggerAction =
  /** 会話を始める。世界は止まる */
  | { do: 'dialogue'; id: string }
  /**
   * 画面外からの狙撃。マーカスの援護。
   * from から敵へ向かって実体弾を撃つので、途中のガラスも割れる。
   */
  | { do: 'snipe'; from: [number, number]; count?: number; delay?: number }
  /** 増援 */
  | { do: 'spawn'; enemies: LevelEnemy[] }
  /** コンチネンタルの掟を解除する */
  | { do: 'unlockRule' }
  /** 施錠された扉を開ける */
  | { do: 'openDoor'; tag: string }
  /** 武器を落とす（捕らわれた場面から抜けた直後など） */
  | { do: 'drop'; weapon: string; x: number; y: number }
  /** 画面を揺らす */
  | { do: 'shake'; power: number }
  /** その場でクリアにする */
  | { do: 'clear' };

export interface ScriptTrigger {
  when: TriggerWhen;
  then: TriggerAction[];
  /** 繰り返し発火させる。既定は一度きり */
  repeat?: boolean;
}

// ---------------------------------------------------------------- 台本

export type CutBeat =
  /** t 秒待つ */
  | { kind: 'wait'; t: number }
  /** 会話。送り終わるまで進まない */
  | { kind: 'dialogue'; id: string }
  /** 画面中央の字幕。送り終わるまで進まない */
  | { kind: 'text'; lines: string[] }
  /** カメラを t 秒かけて寄せる（止まらない） */
  | { kind: 'camera'; x: number; y: number; t: number }
  /** tag の人物を t 秒かけて動かす（止まらない） */
  | { kind: 'move'; tag: string; x: number; y: number; t: number }
  /** tag の人物の向きを変える（度数法） */
  | { kind: 'face'; tag: string; angle: number }
  /** エフェクトを出す */
  | { kind: 'fx'; fx: string; x: number; y: number; power?: number }
  /** 音を鳴らす */
  | { kind: 'sound'; id: string }
  /** tag の人物を倒す（死体になる） */
  | { kind: 'kill'; tag: string }
  /** 暗転。to は 0 で明るく 1 で真っ暗（止まらない） */
  | { kind: 'fade'; to: number; t: number }
  /** 画面を揺らす */
  | { kind: 'shake'; power: number }
  /** 場面を終える */
  | { kind: 'end' };

export interface SceneScript {
  triggers?: ScriptTrigger[];
  timeline?: CutBeat[];
}
