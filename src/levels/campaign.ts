/** ミッション構成。企画書 17 章の「密度の高いステージを多数」の最初の一式。 */

import type { LevelData } from './schema';
import { NIGHTCLUB } from './data/m1_nightclub';
import { UNDERGROUND } from './data/m2_underground';
import { MUSEUM } from './data/m3_museum';

export interface Mission {
  id: string;
  name: string;
  areas: LevelData[];
}

export const CAMPAIGN: Mission[] = [
  { id: 'm1', name: 'MISSION 01 - THE RED CIRCLE', areas: NIGHTCLUB },
  { id: 'm2', name: 'MISSION 02 - THE CONTINENTAL', areas: UNDERGROUND },
  { id: 'm3', name: 'MISSION 03 - THE MUSEUM', areas: MUSEUM },
];

export function findArea(missionIndex: number, areaIndex: number): LevelData {
  const m = CAMPAIGN[Math.max(0, Math.min(CAMPAIGN.length - 1, missionIndex))];
  return m.areas[Math.max(0, Math.min(m.areas.length - 1, areaIndex))];
}
