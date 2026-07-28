/**
 * キャンペーン構成。
 * hotline_wick2.txt の粗筋を 7 ミッションに割ってある。
 *
 * エリア数は場面に応じて可変。歩くだけの場面は 1 エリア、
 * 撃ち合いの場面は 2〜5 エリア。物語の波とプレイの波を合わせる。
 */

import type { LevelData } from './schema';
import { HOUSE } from './data/m1_house';
import { DEFENSE } from './data/m2_defense';
import { REDCIRCLE } from './data/m3_redcircle';
import { HOUSERULES } from './data/m4_houserules';
import { CHURCH } from './data/m5_church';
import { RECKONING } from './data/m6_reckoning';
import { RAIN } from './data/m7_rain';

export interface Mission {
  id: string;
  /** 章番号つきの表示名 */
  name: string;
  /** チャプター選択に出す短い説明 */
  subtitle: string;
  areas: LevelData[];
}

export const CAMPAIGN: Mission[] = [
  { id: 'm1', name: '第一章  あの夜', subtitle: '妻の贈り物と、奪われたもの', areas: HOUSE },
  { id: 'm2', name: '第二章  返り討ち', subtitle: '自宅に押し入った十二人', areas: DEFENSE },
  { id: 'm3', name: '第三章  赤い円', subtitle: '地下の浴場にヨセフがいる', areas: REDCIRCLE },
  { id: 'm4', name: '第四章  掟', subtitle: '館内では、誰も仕事をしない', areas: HOUSERULES },
  { id: 'm5', name: '第五章  教会', subtitle: 'ヴィゴの資産を、すべて燃やす', areas: CHURCH },
  { id: 'm6', name: '第六章  復讐', subtitle: '素手からの巻き返し', areas: RECKONING },
  { id: 'm7', name: '第七章  決着', subtitle: '雨の水辺と、帰り道', areas: RAIN },
];

export function findArea(missionIndex: number, areaIndex: number): LevelData {
  const m = CAMPAIGN[Math.max(0, Math.min(CAMPAIGN.length - 1, missionIndex))];
  return m.areas[Math.max(0, Math.min(m.areas.length - 1, areaIndex))];
}

/** 全エリアを一列に並べる（テストと巡回用） */
export function allAreas(): { mission: Mission; area: LevelData; mi: number; ai: number }[] {
  const out: { mission: Mission; area: LevelData; mi: number; ai: number }[] = [];
  CAMPAIGN.forEach((m, mi) => m.areas.forEach((a, ai) => out.push({ mission: m, area: a, mi, ai })));
  return out;
}
