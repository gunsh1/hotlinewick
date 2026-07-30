/**
 * ガンフー層（企画書 3 章の John Wick 要素）。
 *
 * 設計方針は「防ぐ・崩す・奪う」を短い硬直で射撃に接続すること。
 * 長い専用演出は作らず、どの行動からも次の入力へ繋がるようにする。
 *
 * 崩しの段階：
 *   打撃 → 怯み → （怯み中に再度打撃）→ 転倒 → フィニッシュ
 *   銃口逸らし → 怯み（＋即座に至近射撃）
 *   怯み中の敵からのみ武器を奪える
 */

import { T } from '../config/tuning';
import { getWeapon, isGun } from '../config/weapons';
import { normAngle } from '../core/math';
import { createPickup } from '../entities/factory';
import type { Enemy, FinishStyle } from '../world/types';
import type { World } from '../world/world';
import { killEnemy, knockdown, stagger, startRecovery } from './damage';
import { tryFire } from './shooting';
import { emitSound } from './sound';

// 崩しの段階そのものは damage.ts が持つ（killEnemy がボスをそこへ振り分けるため）。
// 従来どおりここから読めるように通しておく。
export { knockdown, stagger };

/**
 * 銃口逸らし。相手の狙いを外して怯ませ、そのまま至近距離で撃つ。
 * 「防ぐ」ではなく「崩して撃つ」ための行動なので、射撃まで一体で行う。
 */
export function doDeflect(world: World, e: Enemy): void {
  const p = world.player;
  const away = Math.atan2(e.y - p.y, e.x - p.x);

  // 相手の銃口を大きく逸らす
  const push = world.rng.bool() ? 1 : -1;
  e.angle = normAngle(e.angle + push * 1.15);
  e.stunTimer = Math.max(e.stunTimer, T.gunfu.deflectStun);
  e.state = 'stunned';
  e.stateTime = 0;
  e.fireCooldown = Math.max(e.fireCooldown, 0.4);
  e.burstLeft = 0;

  world.events.emitFx('disarm', e.x, e.y, away, 1);
  emitSound(world, 'melee', p.x, p.y, 110, p.id, true);

  // 逸らした直後に至近射撃（弾があれば）
  if (p.weapon.ammo > 0) {
    p.fireCooldown = 0;
    p.angle = away;
    tryFire(world, p, true);
  }

  startRecovery(world, T.recovery.gunfuDeflect, 'deflect');
}

/** 素手・銃床での打撃。崩しの起点 */
export function doStrike(world: World, e: Enemy | null): void {
  const p = world.player;
  emitSound(world, 'melee', p.x, p.y, 90, p.id, true);
  if (e) {
    const away = Math.atan2(e.y - p.y, e.x - p.x);
    stagger(world, e, away, T.gunfu.strikeKnockback);
    world.events.emitFx('impact', e.x, e.y, away, 0.8);
  }
  startRecovery(world, T.recovery.gunfuStrike, 'strike');
}

/**
 * 武器奪取。怯んだ敵から直接奪う。
 * 手持ちの武器は床に落ちるので、奪取は同時に「武器を置く」行動でもある。
 */
export function doDisarm(world: World, e: Enemy): void {
  const p = world.player;
  const taken = { ...e.weapon };
  const eDef = getWeapon(taken.id);
  if (eDef.category === 'fists') return;

  // 奪った銃には予備マガジンが付いてくる
  taken.spareMags += T.gunfu.disarmSpareMags;

  // 今持っている武器を落とす
  const cur = getWeapon(p.weapon.id);
  if (cur.category !== 'fists') {
    createPickup(world, p.x, p.y, { ...p.weapon }, p.angle, 0.2);
  }

  p.weapon = taken;
  p.fireCooldown = 0.1;
  p.reloadTimer = 0;

  e.weapon = { id: 'fists', ammo: 0, spareMags: 0 };
  e.stunTimer = Math.max(e.stunTimer, T.gunfu.strikeStun);
  e.state = 'stunned';
  e.stateTime = 0;

  const away = Math.atan2(e.y - p.y, e.x - p.x);
  world.events.emitFx('disarm', e.x, e.y, away, 1.2);
  emitSound(world, 'melee', p.x, p.y, 120, p.id, true);
  startRecovery(world, T.recovery.disarm, 'disarm');
}

/**
 * 尋問。殺さずに銃を突きつけて情報を取る。
 *
 * レッドサークルで用心棒を脅してヨセフの居場所を聞き出す場面のためのもの。
 * 対象はレベル側で指定した相手だけなので、右クリックの最優先に置いても
 * 誤爆しない（interact.ts の優先順位表を参照）。
 *
 * 相手は無力化されるが生きたまま残る。ここが「殺すしかない」他の
 * 行動との違いで、殺さない選択肢が一つだけ存在する場面になる。
 */
export function doInterrogate(world: World, e: Enemy): void {
  const p = world.player;
  if (e.interrogated || !e.interrogate) return;

  e.interrogated = true;
  e.weapon = { id: 'fists', ammo: 0, spareMags: 0 };
  // 以後ずっと動けない。倒したのと同じだけ脅威が消える
  e.knockdownTimer = 9999;
  e.state = 'knockdown';
  e.stateTime = 0;
  e.vx = 0;
  e.vy = 0;

  const away = Math.atan2(e.y - p.y, e.x - p.x);
  world.events.emitFx('disarm', e.x, e.y, away, 1.2);
  emitSound(world, 'melee', p.x, p.y, 90, p.id, true);
  startRecovery(world, T.recovery.disarm, 'disarm');

  world.pendingDialogue = { id: e.interrogate, force: true };
  world.interrogatedTags.push(e.tag);
}

/** 敵を掴んで人間盾にする */
export function doGrab(world: World, e: Enemy): void {
  const p = world.player;
  p.shieldId = e.id;
  p.shieldTimer = T.humanShield.duration;
  p.shieldHp = T.humanShield.shieldHp;
  e.state = 'grabbed';
  e.stateTime = 0;
  e.stunTimer = 0;
  e.vx = 0;
  e.vy = 0;
  emitSound(world, 'melee', p.x, p.y, 100, p.id, true);
  startRecovery(world, T.recovery.grab, 'grab');
}

/** 掴みを解除する。throwIt なら前方へ投げ飛ばす */
export function doRelease(world: World, throwIt: boolean): void {
  const p = world.player;
  const e = world.enemyById(p.shieldId);
  p.shieldId = 0;
  p.shieldTimer = 0;
  p.shieldHp = 0;
  if (!e || !e.alive) return;

  e.regrabCooldown = T.humanShield.regrabCooldown;
  if (throwIt && T.humanShield.canThrow) {
    // 投げ飛ばされた敵は転倒状態で滑っていき、当たった敵も巻き込む
    knockdown(world, e, p.angle, T.humanShield.throwSpeed);
    startRecovery(world, T.recovery.throw, 'throw');
  } else {
    e.stunTimer = T.gunfu.strikeStun * 0.6;
    e.state = 'stunned';
    e.stateTime = 0;
  }
}

/**
 * 今この手にあるもので、とどめがどうなるか。
 *
 * ここを 1 箇所にまとめておくのが要点で、HUD の表示・描画・
 * 実際の処理が同じ関数を読む。表示と挙動が食い違うと、
 * 「押した結果が予想と違う」という最悪の形の誤爆になる。
 */
export function finishStyleFor(world: World): FinishStyle {
  const w = world.player.weapon;
  const def = getWeapon(w.id);
  if (def.category === 'melee') return def.blade ? 'stab' : 'bash';
  // 弾が入っている銃なら 1 発使って撃ち殺す。
  // 空なら銃床で殴るしかない ── 素手と同じ扱いになる
  if (isGun(def) && w.ammo > 0) return 'execute';
  return 'pummel';
}

/** 傷の位置。体の中心ではなく、こちら側の表面に取る */
function woundPoint(px: number, py: number, e: Enemy): { x: number; y: number; a: number } {
  const a = Math.atan2(e.y - py, e.x - px);
  const d = Math.hypot(e.x - px, e.y - py);
  const back = Math.min(d, e.radius * 0.65);
  return { x: e.x - Math.cos(a) * back, y: e.y - Math.sin(a) * back, a };
}

/**
 * 倒れた敵へのとどめ。
 *
 * どの形でもその場から一歩も動けない。違うのは掛かる時間だけで、
 * 素手は馬乗りになって連打しなければ終わらず、
 * 刃物・鈍器・銃は一撃で済む。
 *
 * 素手だけが長いことに意味がある。数秒の無防備が生まれることで
 * 「今とどめを刺すのか、放って次の部屋へ行くのか」という判断が要る。
 * そして武器を持っていれば、その判断を金で買える。
 */
export function startFinish(world: World, e: Enemy): void {
  const p = world.player;
  if (p.finishId !== 0) return;

  const style = finishStyleFor(world);
  p.finishStyle = style;
  p.finishMash = style === 'pummel';
  p.finishId = e.id;
  p.finishIdle = 0;
  p.finishSwing = 0;

  if (p.finishMash) {
    // 連打の回数だけ殴る。1 発目は馬乗りになってから
    p.finishHits = e.boss !== null ? T.finisher.bossHits : T.finisher.hits;
    p.finishNext = T.finisher.windup;
  } else {
    // 一撃。溜めてから刺す・叩く・撃つ
    p.finishHits = 1;
    p.finishNext = T.finisher.strikeWindup;
  }

  // 始めた位置を覚えておき、毎フレームそこへ戻す。
  // 弾に押されても投げ飛ばされても、とどめの間は一歩も動かない
  p.finishX = p.x;
  p.finishY = p.y;

  // 這って逃げられては押さえ込めない
  e.pinned = true;
  e.crawling = false;
  e.vx = 0;
  e.vy = 0;
  e.knockdownTimer = Math.max(e.knockdownTimer, 9999);
  e.state = 'knockdown';

  // 相手の方を向く。向きを合わせておくと、次の一撃から絵が繋がる
  p.angle = Math.atan2(e.y - p.y, e.x - p.x);
  p.action = 'finish';
  emitSound(world, 'melee', e.x, e.y, 110, p.id, true);
}

/**
 * 連打の 1 回。素手のとどめの最中に左クリックされたら呼ぶ。
 *
 * 受付間隔より速い入力は数えない。押しっぱなしや連打器で
 * 一瞬で終わってしまうと、間を置いた意味がまるごと消える。
 */
export function finishPunch(world: World): void {
  const p = world.player;
  if (p.finishId === 0 || !p.finishMash) return;
  if (p.finishNext > 0) return;

  const e = world.enemyById(p.finishId);
  if (!e || !e.alive) return;

  p.finishNext = T.finisher.interval;
  p.finishIdle = 0;
  landFinishHit(world, e);
}

/**
 * とどめの進行。updatePlayer から毎フレーム呼ぶ。
 * 相手が先に消えた場合と、こちらが死んだ場合は黙って中断する。
 */
export function updateFinisher(world: World, dt: number): void {
  const p = world.player;
  if (p.finishId === 0) return;

  const e = world.enemyById(p.finishId);
  if (!e || !e.alive || !p.alive) {
    cancelFinish(world);
    return;
  }

  // 押さえ込んでいる間は、こちらも相手も動かさない。
  // ジョンはその場から一歩も動けない ── それがこの数秒の危うさの正体で、
  // 動けるなら間を置く意味が無くなる
  e.vx = 0;
  e.vy = 0;
  e.pinned = true;
  e.knockdownTimer = Math.max(e.knockdownTimer, 1);
  p.vx = 0;
  p.vy = 0;
  p.x = p.finishX;
  p.y = p.finishY;
  p.angle = Math.atan2(e.y - p.y, e.x - p.x);
  // 硬直を持続させ、他の入力が一切通らないようにする
  p.recovery = Math.max(p.recovery, 0.2);
  p.recoveryTotal = Math.max(p.recoveryTotal, 0.2);
  p.action = 'finish';

  if (p.finishNext > 0) p.finishNext = Math.max(0, p.finishNext - dt);

  if (p.finishMash) {
    // 振りかぶり 0 → 1。描画側が腕の位置に使う。
    // 連打では「次を受け付けるまで」が振り戻しに見える
    p.finishSwing = 1 - p.finishNext / T.finisher.interval;
    p.finishIdle += dt;
    // 手が止まったら振りほどかれる。
    // 押さえ込んだまま固まれてしまうと、無防備な数秒という代償が消える
    if (p.finishIdle > T.finisher.mashGrace) {
      world.events.emitFx('disarm', e.x, e.y, p.angle, 0.9);
      e.knockdownTimer = T.gunfu.knockdownTime;
      cancelFinish(world);
      startRecovery(world, T.recovery.gunfuStrike, 'strike');
    }
    return;
  }

  // 武器での一撃。溜めきったら決まる
  p.finishSwing = 1 - p.finishNext / T.finisher.strikeWindup;
  if (p.finishNext > 0) return;
  landFinishHit(world, e);
}

/**
 * とどめの一打を当てる。最後の一打なら仕留める。
 *
 * 出血は体の中心ではなく、殴った・刺した・撃った点から出す。
 * どこを attack したかが血の出方に出ないと、当たった感じがしない。
 */
function landFinishHit(world: World, e: Enemy): void {
  const p = world.player;
  const w = woundPoint(p.x, p.y, e);
  p.finishHits--;

  if (p.finishHits > 0) {
    // まだ生きている段階の一打。血は出るが死体にはならない
    world.events.emitFx('pummel', w.x, w.y, w.a, 1);
    emitSound(world, 'melee', e.x, e.y, 130, p.id, true);
    return;
  }

  // ---- 最後の一撃 ----
  e.pinned = false;
  const style = p.finishStyle;

  if (style === 'execute') {
    // 弾を 1 発使う。密着なので外さないが、銃声が他の部屋を呼ぶ。
    // 「速く済ませた代償に人が来る」という取引になる
    const def = getWeapon(p.weapon.id);
    p.weapon.ammo = Math.max(0, p.weapon.ammo - 1);
    world.events.emitFx('muzzle', w.x, w.y, w.a, 1);
    world.events.emitFx('casing', p.x, p.y, p.angle, 1);
    emitSound(world, 'gunshot', p.x, p.y, def.soundRadius, p.id, true, def.id);
    world.playerFired = true;
  } else {
    emitSound(world, 'melee', e.x, e.y, style === 'bash' ? 190 : 150, p.id, true);
  }

  killEnemy(world, e, 'finish', w.a, w.x, w.y);
  // 時間を掛けた分の見返り。ここは演出を惜しまない場所
  world.events.emitFx('finish', w.x, w.y, w.a, style === 'pummel' ? 1.9 : 1.5);

  p.finishId = 0;
  p.finishHits = 0;
  p.finishSwing = 0;
  p.finishIdle = 0;
  p.finishMash = false;
  startRecovery(world, T.recovery.finish, 'finish');
}

/** とどめを途中で止める */
export function cancelFinish(world: World): void {
  const p = world.player;
  const e = p.finishId ? world.enemyById(p.finishId) : null;
  if (e) e.pinned = false;
  p.finishId = 0;
  p.finishHits = 0;
  p.finishSwing = 0;
  p.finishIdle = 0;
  p.finishMash = false;
}

/** 人間盾の位置更新と時間切れ処理 */
export function updateShield(world: World, dt: number): void {
  const p = world.player;
  if (p.shieldId === 0) return;

  const e = world.enemyById(p.shieldId);
  if (!e || !e.alive) {
    p.shieldId = 0;
    p.shieldTimer = 0;
    return;
  }

  // プレイヤーの正面に固定する
  const off = p.radius + e.radius - 3;
  e.x = p.x + Math.cos(p.angle) * off;
  e.y = p.y + Math.sin(p.angle) * off;
  e.angle = p.angle;
  e.vx = 0;
  e.vy = 0;
  e.state = 'grabbed';

  p.shieldTimer -= dt;
  if (p.shieldTimer <= 0) {
    // 振りほどかれる
    world.events.emitFx('shieldBreak', e.x, e.y, p.angle, 0.8);
    doRelease(world, false);
  }
}
