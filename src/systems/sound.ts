/**
 * 音の伝播（ゲームロジック側）。
 *
 * 企画書 5 章の中心は「一発の銃声で複数の敵が同時に動くこと」なので、
 * 音は演出ではなくゲーム情報として扱う。壁を挟むごとに実効半径が減衰する。
 */

import { T } from '../config/tuning';
import { countBlockers } from '../world/collision';
import { getDifficulty } from '../config/difficulty';
import type { SoundEvent, SoundKind } from '../core/events';
import type { Enemy } from '../world/types';
import type { World } from '../world/world';

export function emitSound(
  world: World,
  kind: SoundKind,
  x: number,
  y: number,
  radius: number,
  sourceId: number,
  fromPlayer: boolean,
  weaponId?: string,
): void {
  if (radius <= 0) return;
  world.events.emitSound({
    kind,
    x,
    y,
    radius: radius * getDifficulty().soundRadiusMul,
    sourceId,
    fromPlayer,
    weaponId,
  });
}

/**
 * 敵にその音が届くか。届くなら実効的な「近さ」0..1 を返し、届かなければ -1。
 * 壁の枚数で半径を減衰させる（貫通遮蔽ではなく減衰にすることで、
 * 隣の部屋には届くが 2 部屋先には届かない、という挙動になる）。
 */
export function hearStrength(world: World, e: Enemy, s: SoundEvent): number {
  const dx = s.x - e.x;
  const dy = s.y - e.y;
  const d = Math.hypot(dx, dy);
  if (d > s.radius) return -1;

  const blockers = countBlockers(e.x, e.y, s.x, s.y, world.soundBlockers);
  const effective = s.radius * Math.pow(T.sound.wallAttenuation, blockers);
  if (d > effective) return -1;
  return 1 - d / effective;
}
