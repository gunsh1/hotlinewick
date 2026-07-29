/** 射撃とリロード。プレイヤーと敵で同じ処理を共有する。 */

import { T } from '../config/tuning';
import { getWeapon, isGun } from '../config/weapons';
import { getDifficulty } from '../config/difficulty';
import { deg } from '../core/math';
import { createBullet } from '../entities/factory';
import { lineOfSight } from '../world/collision';
import type { WeaponInstance } from '../world/types';
import type { World } from '../world/world';
import { breakRule } from './damage';
import { emitSound } from './sound';
import { CHEATS } from '../dev/cheats';

/** Player / Enemy が構造的に満たすインターフェース */
export interface Shooter {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  weapon: WeaponInstance;
  fireCooldown: number;
  reloadTimer: number;
  /**
   * 歩行アニメの位相。**時間ではなく進んだ距離**で進める。
   * 時間で回すと、遅い敵も速いプレイヤーも同じ速さで足を動かすことになり、
   * 立ち止まっているのに歩いて見える。距離で回せば、
   * 速く動くものは自然に速く、止まれば止まる。
   */
  animT: number;
  /** 撃った直後の反動。腕と銃が後ろへ引ける残り時間 */
  recoil: number;
}

/** 銃口の位置。壁に埋まっている場合は本体中心から撃つ */
export function muzzlePos(world: World, s: Shooter): { x: number; y: number } {
  const def = getWeapon(s.weapon.id);
  const off = 12 + def.visualLength * 0.55;
  const mx = s.x + Math.cos(s.angle) * off;
  const my = s.y + Math.sin(s.angle) * off;
  if (!lineOfSight(s.x, s.y, mx, my, world.bulletBlockers)) {
    return { x: s.x, y: s.y };
  }
  return { x: mx, y: my };
}

/**
 * 射撃を試みる。撃てたら true。
 * 弾切れ・クールダウン中・リロード中は false。
 */
export function tryFire(world: World, s: Shooter, fromPlayer: boolean): boolean {
  const def = getWeapon(s.weapon.id);
  if (!isGun(def)) return false;
  if (s.fireCooldown > 0 || s.reloadTimer > 0) return false;
  if (s.weapon.ammo <= 0) return false;

  // 弾無限。減らさないだけにしておく。リロードの動作は残る
  if (!(CHEATS.infiniteAmmo && fromPlayer)) s.weapon.ammo--;

  const diff = getDifficulty();
  const spreadMul = fromPlayer ? 1 : diff.spreadMul;
  const intervalMul = fromPlayer ? 1 : diff.fireIntervalMul;

  const m = muzzlePos(world, s);

  for (let i = 0; i < def.pellets; i++) {
    const spread = deg(def.spreadDeg * spreadMul);
    const a = s.angle + world.rng.spread(spread);
    createBullet(
      world,
      m.x,
      m.y,
      a,
      def.bulletSpeed * world.rng.range(0.97, 1.03),
      s.id,
      fromPlayer,
      def.id,
      def.suitDamage,
      def.piercesSuit,
    );
  }

  s.fireCooldown = def.fireInterval * intervalMul;
  // 反動。連射が速い武器では次弾が来るまでに戻りきらず、腕が震え続ける
  s.recoil = Math.min(0.16, 0.06 + def.recoil * 0.012);

  world.events.emitFx('muzzle', m.x, m.y, s.angle, def.pellets > 1 ? 1.5 : 1);
  world.events.emitFx('casing', s.x, s.y, s.angle, 1);
  // 大音量の場所では銃声が届かない（ダンスフロア）。
  // 音は AI への情報そのものなので、これだけで戦い方が変わる
  emitSound(world, def.soundKind, s.x, s.y, def.soundRadius * world.soundMul, s.id, fromPlayer, def.id);

  if (fromPlayer) {
    world.playerFired = true;
    // コンチネンタルの掟。撃った時点で破ったことになる
    if (world.noKilling) breakRule(world);
  }

  return true;
}

/** リロード開始。開始できたら true */
export function startReload(s: Shooter): boolean {
  const def = getWeapon(s.weapon.id);
  if (!isGun(def)) return false;
  if (s.reloadTimer > 0) return false;
  if (s.weapon.spareMags <= 0) return false;
  if (s.weapon.ammo >= def.magSize) return false;
  s.reloadTimer = def.reloadTime;
  return true;
}

/** 毎フレーム呼ぶ。リロード完了とクールダウンの消化 */
export function updateShooter(s: Shooter, dt: number): void {
  if (s.fireCooldown > 0) s.fireCooldown = Math.max(0, s.fireCooldown - dt);
  if (s.recoil > 0) s.recoil = Math.max(0, s.recoil - dt);
  // 歩行の位相。進んだ距離で回す（この関数はプレイヤーと敵の両方が通る）
  s.animT += Math.hypot(s.vx, s.vy) * dt;
  if (s.reloadTimer > 0) {
    s.reloadTimer -= dt;
    if (s.reloadTimer <= 0) {
      s.reloadTimer = 0;
      const def = getWeapon(s.weapon.id);
      if (s.weapon.spareMags > 0) {
        s.weapon.spareMags--;
        s.weapon.ammo = def.magSize;
      }
    }
  }
}

/** 撃てる状態か（AI が判断に使う） */
export function canShoot(s: Shooter): boolean {
  const def = getWeapon(s.weapon.id);
  return isGun(def) && s.weapon.ammo > 0 && s.fireCooldown <= 0 && s.reloadTimer <= 0;
}

/** リロードが必要か */
export function needsReload(s: Shooter): boolean {
  const def = getWeapon(s.weapon.id);
  return isGun(def) && s.weapon.ammo <= 0 && s.weapon.spareMags > 0;
}

/** 弾も予備も尽きているか（プレイヤーなら投げ捨てる判断材料） */
export function isDry(s: Shooter): boolean {
  const def = getWeapon(s.weapon.id);
  return isGun(def) && s.weapon.ammo <= 0 && s.weapon.spareMags <= 0;
}

export const RECOVERY = T.recovery;
