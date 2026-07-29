/**
 * チート。デバッグ表示（右 Alt / F1）を出している間だけ効く。
 *
 * 場所を分けてあるのは、**ゲーム側のコードにチートの都合を持ち込まない**ため。
 * 各システムは `CHEATS.god` のような真偽値を一箇所で見るだけにして、
 * 分岐の中身を書かない。
 *
 * 入力もデバッグ表示中に限っている。ふつうに遊んでいる時に押し間違えて
 * 無敵になってしまうと、そのあと何をしても手応えが無いのに理由が分からない。
 *
 * 何かひとつでも入っていれば HUD に印を出す。
 * 自分で入れたことを忘れて「敵が撃ってこない」と悩むのが一番損なので。
 */

import { getWeapon } from '../config/weapons';
import { makeWeapon } from '../entities/factory';
import type { World } from '../world/world';
import { killEnemy } from '../systems/damage';
import type { Input } from '../core/input';

/** 順に出せる武器。拾える武器の一覧と揃えてある */
const GIVE_ORDER = [
  'pistol',
  'silenced',
  'revolver',
  'smg',
  'carbine',
  'shotgun',
  'sawnoff',
  'rifle',
  'knife',
  'bat',
  'axe',
] as const;

class Cheats {
  /** 死ななくなる */
  god = false;
  /** 弾が減らない。リロードも要らない */
  infiniteAmmo = false;
  /** 敵が一切動かない。配置と地形を見たい時に使う */
  freezeAi = false;
  /** 敵から見えなくなる。音も立てない */
  ghost = false;
  /** 時間の速さ。0.25 〜 4 */
  timeScale = 1;

  /** 何かひとつでも入っているか */
  get any(): boolean {
    return this.god || this.infiniteAmmo || this.freezeAi || this.ghost || this.timeScale !== 1;
  }

  /** 表示用の短い一覧 */
  get labels(): string[] {
    const out: string[] = [];
    if (this.god) out.push('GOD');
    if (this.infiniteAmmo) out.push('AMMO');
    if (this.freezeAi) out.push('FREEZE');
    if (this.ghost) out.push('GHOST');
    if (this.timeScale !== 1) out.push(`x${this.timeScale}`);
    return out;
  }

  reset(): void {
    this.god = false;
    this.infiniteAmmo = false;
    this.freezeAi = false;
    this.ghost = false;
    this.timeScale = 1;
  }
}

export const CHEATS = new Cheats();

/**
 * デバッグ表示が出ている間だけ呼ぶ。
 * 一度きりの操作（全滅・武器・金貨）はここで直接効かせ、
 * 継続する状態だけ CHEATS に残す。
 */
export function updateCheats(world: World, input: Input): void {
  if (input.wasPressed('devGod')) CHEATS.god = !CHEATS.god;
  if (input.wasPressed('devAmmo')) CHEATS.infiniteAmmo = !CHEATS.infiniteAmmo;
  if (input.wasPressed('devFreeze')) CHEATS.freezeAi = !CHEATS.freezeAi;
  if (input.wasPressed('devGhost')) CHEATS.ghost = !CHEATS.ghost;

  if (input.wasPressed('devSlower')) CHEATS.timeScale = clampScale(CHEATS.timeScale / 2);
  if (input.wasPressed('devFaster')) CHEATS.timeScale = clampScale(CHEATS.timeScale * 2);

  // 生きている敵を全部倒す。地形と進行の確認用
  if (input.wasPressed('devKill')) {
    for (const e of world.enemies) {
      if (!e.alive) continue;
      // ボスも通す。チートなので killEnemy の無敵判定は迂回する
      e.boss = null;
      killEnemy(world, e, 'finish', world.rng.range(-Math.PI, Math.PI));
    }
  }

  // 武器を順に出す。手に持っているものを腰へ回す
  if (input.wasPressed('devWeapon')) {
    const p = world.player;
    const cur = GIVE_ORDER.indexOf(p.weapon.id as (typeof GIVE_ORDER)[number]);
    const next = GIVE_ORDER[(cur + 1) % GIVE_ORDER.length];
    if (getWeapon(p.weapon.id).category !== 'fists') p.stowed = p.weapon;
    p.weapon = makeWeapon(next);
    p.reloadTimer = 0;
    p.fireCooldown = 0;
  }

  if (input.wasPressed('devCoins')) world.coinsPicked += 10;
}

function clampScale(v: number): number {
  return Math.max(0.25, Math.min(4, v));
}

/** デバッグ表示に出す一覧。キーと今の状態 */
export function cheatLines(): string[] {
  return [
    `G  GOD      ${CHEATS.god ? 'ON' : 'off'}`,
    `H  AMMO     ${CHEATS.infiniteAmmo ? 'ON' : 'off'}`,
    `J  FREEZE   ${CHEATS.freezeAi ? 'ON' : 'off'}`,
    `L  GHOST    ${CHEATS.ghost ? 'ON' : 'off'}`,
    `, .  SPEED  x${CHEATS.timeScale}`,
    `K  KILL ALL`,
    `N  NEXT GUN`,
    `M  +10 COINS`,
  ];
}
