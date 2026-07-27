/**
 * 仲間への警戒伝達。
 *
 * 企画書 5 章の「重要なのは個々の AI 性能ではなく、一発の銃声によって
 * 複数の敵が同時に動くこと」を担う部分。
 * 発見した敵が叫び、その叫びが音として伝播することで連鎖が起きる。
 */

import { T } from '../../config/tuning';
import type { Enemy } from '../../world/types';
import type { World } from '../../world/world';
import { emitSound } from '../sound';

export function shout(world: World, e: Enemy): void {
  if (e.shoutCooldown > 0) return;
  e.shoutCooldown = T.alert.shoutCooldown;
  // 叫びは「自分の位置」ではなく「プレイヤーを見た位置」を伝える
  emitSound(
    world,
    'shout',
    e.hasTarget ? e.lastKnownX : e.x,
    e.hasTarget ? e.lastKnownY : e.y,
    T.alert.shoutRadius,
    e.id,
    false,
  );
  world.events.emitFx('impact', e.x, e.y - 16, -Math.PI / 2, 0.25);
}
