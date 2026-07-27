/**
 * ゲームイベント → 音の変換。
 * ここだけがゲームロジックと音響層を繋ぐので、無音で遊びたいときは
 * この関数を呼ばなければよい。
 */

import type { World } from '../world/world';
import { sfx } from './sfx';

export function playEventSounds(world: World): void {
  const p = world.player;

  for (const s of world.events.sounds) {
    const o = { dx: s.x - p.x, dy: s.y - p.y };
    switch (s.kind) {
      case 'gunshot':
        sfx.gunshot(s.weaponId ?? 'pistol', o);
        break;
      case 'silenced':
        sfx.gunshot('silenced', o);
        break;
      case 'glass':
        sfx.glass(o);
        break;
      case 'doorkick':
        sfx.doorKick(o);
        break;
      case 'dooropen':
        sfx.weaponDrop({ ...o, gain: 0.5 });
        break;
      case 'melee':
        sfx.melee(o);
        break;
      case 'bodyfall':
        sfx.bodyFall(o);
        break;
      case 'weapondrop':
        sfx.weaponDrop(o);
        break;
      case 'footstep':
        sfx.footstep(o);
        break;
      case 'shout':
        sfx.shout(o);
        break;
    }
  }

  for (const f of world.events.fx) {
    const o = { dx: f.x - p.x, dy: f.y - p.y };
    switch (f.kind) {
      case 'suitHit':
        sfx.suitHit(o);
        break;
      case 'shieldBreak':
        sfx.shieldBreak(o);
        break;
      case 'impact':
        sfx.impact({ ...o, gain: 0.7 * f.power });
        break;
      case 'casing':
        sfx.casing({ ...o, gain: 0.6 });
        break;
      case 'finish':
        sfx.finish(o);
        break;
      case 'glassBreak':
      case 'doorKick':
      case 'muzzle':
      case 'blood':
      case 'disarm':
        // これらは sounds 側で鳴らしている（二重に鳴らさない）
        break;
    }
  }
}
