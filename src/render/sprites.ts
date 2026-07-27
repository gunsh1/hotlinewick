/**
 * キャラクターと物体の描画。
 *
 * 企画書 9 章の通り、トップダウンでは顔ではなく
 * 「シルエット / 武器 / 服装 / 姿勢」で識別させる。
 * ここでは敵タイプごとに色と体型を変え、手に持った武器を必ず描く。
 */

import { T } from '../config/tuning';
import { getWeapon } from '../config/weapons';
import { deg } from '../core/math';
import type { Corpse, Door, Enemy, EnemyType, Furniture, Glass, Pickup, Player } from '../world/types';
import type { Theme } from '../levels/schema';
import { doorRect } from '../world/world';

const ENEMY_STYLE: Record<EnemyType, { body: string; trim: string; label: string }> = {
  pistol: { body: '#8e93a8', trim: '#c8cee0', label: 'P' },
  melee: { body: '#c4453a', trim: '#ff8a72', label: 'M' },
  shotgun: { body: '#a8703a', trim: '#ffc27a', label: 'S' },
  smg: { body: '#4a6ea8', trim: '#8fc0ff', label: 'U' },
  heavy: { body: '#4a4a52', trim: '#b9bcc8', label: 'H' },
  rifle: { body: '#5a7c4a', trim: '#a8e07a', label: 'R' },
};

function drawWeaponInHand(
  ctx: CanvasRenderingContext2D,
  weaponId: string,
  radius: number,
): void {
  const def = getWeapon(weaponId);
  if (def.category === 'fists') return;
  ctx.save();
  ctx.translate(radius * 0.35, radius * 0.55);
  ctx.fillStyle = def.color;
  if (def.category === 'melee') {
    ctx.fillRect(0, -1.5, def.visualLength, 3);
  } else {
    ctx.fillRect(0, -2, def.visualLength, 4);
    // グリップ
    ctx.fillRect(0, 0, 3.5, 5);
  }
  ctx.restore();
}

export function drawPlayer(ctx: CanvasRenderingContext2D, p: Player, theme: Theme): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);

  // 防弾スーツのガード表示。企画書 9 章「ガード動作が視覚的に明確」
  if (p.guarding) {
    const ready = Math.min(1, p.guardRaise / T.suit.raiseTime);
    const frac = p.suitIntegrity / p.suitMax;
    const half = deg(T.suit.frontArcDeg);
    ctx.save();
    ctx.globalAlpha = 0.22 + 0.3 * ready;
    ctx.fillStyle = '#8fd0ff';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, p.radius + 12, -half, half);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 耐久を弧の太さと色で示す
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.45 * ready;
    ctx.strokeStyle = frac > 0.5 ? '#9fe8ff' : frac > 0.22 ? '#ffd36a' : '#ff6a4a';
    ctx.lineWidth = 2 + 3 * frac;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 12, -half * frac, half * frac);
    ctx.stroke();
    ctx.restore();
  }

  // 体
  ctx.fillStyle = p.suitBroken ? '#3a2630' : '#1c1a26';
  ctx.strokeStyle = theme.accent2;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 肩（向きを分かりやすくする）
  ctx.fillStyle = '#e8e4f0';
  ctx.fillRect(p.radius * 0.2, -p.radius * 0.85, 3, p.radius * 1.7);

  drawWeaponInHand(ctx, p.weapon.id, p.radius);

  // 行動中のフラッシュ
  if (p.recovery > 0 && p.action !== 'none') {
    ctx.globalAlpha = 0.5 * (p.recovery / Math.max(0.001, p.recoveryTotal));
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 4, -0.7, 0.7);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, isShield: boolean): void {
  const st = ENEMY_STYLE[e.type];
  ctx.save();
  ctx.translate(e.x, e.y);

  // 状態リング。巡回=無し / 調査=黄 / 戦闘=赤
  if (e.state === 'combat') {
    ctx.strokeStyle = '#ff2e4d';
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(0, 0, e.radius + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (e.state === 'investigate' || e.state === 'search') {
    ctx.strokeStyle = '#ffd24a';
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(0, 0, e.radius + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.rotate(e.angle);

  const downed = e.knockdownTimer > 0;
  const stunned = e.stunTimer > 0;

  // 重装敵の正面装甲
  if (e.armored && !downed && !stunned) {
    ctx.save();
    ctx.fillStyle = '#8c909e';
    ctx.strokeStyle = '#d0d4e0';
    ctx.lineWidth = 1.5;
    const half = deg(T.enemy.heavyArmorArcDeg);
    ctx.beginPath();
    ctx.arc(0, 0, e.radius + 5, -half, half);
    ctx.arc(0, 0, e.radius + 1, half, -half, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 体
  ctx.fillStyle = downed ? '#4a3a3a' : st.body;
  ctx.strokeStyle = isShield ? '#ffd24a' : st.trim;
  ctx.lineWidth = isShield ? 2.5 : 1.6;
  ctx.globalAlpha = downed ? 0.75 : 1;
  ctx.beginPath();
  if (downed) {
    // 倒れている＝横に潰れた楕円
    ctx.ellipse(0, 0, e.radius * 1.5, e.radius * 0.7, 0, 0, Math.PI * 2);
  } else {
    ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
  ctx.globalAlpha = 1;

  if (!downed) {
    // 向き表示
    ctx.fillStyle = st.trim;
    ctx.fillRect(e.radius * 0.25, -e.radius * 0.8, 2.5, e.radius * 1.6);
    drawWeaponInHand(ctx, e.weapon.id, e.radius);
  }

  ctx.restore();

  // 怯み・振りかぶりの表示
  if (stunned && !downed) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + performance.now() * 0.006;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 7, a, a + 0.6);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (e.attackWindup > 0) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.angle);
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = '#ff5a3c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, T.enemy.meleeReach, -0.8, 0.8);
    ctx.stroke();
    ctx.restore();
  }
}

export function drawCorpse(ctx: CanvasRenderingContext2D, c: Corpse, theme: Theme): void {
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(c.angle);
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = c.type === 'player' ? '#241f30' : '#3a3540';
  ctx.strokeStyle = theme.blood;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawPickup(ctx: CanvasRenderingContext2D, p: Pickup, time: number): void {
  const def = getWeapon(p.weapon.id);
  ctx.save();
  ctx.translate(p.x, p.y);

  // 拾えることが分かるよう、ゆっくり明滅する薄い輪
  ctx.globalAlpha = 0.25 + 0.12 * Math.sin(time * 3 + p.id);
  ctx.fillStyle = def.color;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.rotate(p.angle);
  ctx.fillStyle = def.color;
  ctx.strokeStyle = '#0b0714';
  ctx.lineWidth = 1;
  const L = Math.max(10, def.visualLength);
  ctx.fillRect(-L / 2, -2, L, 4);
  ctx.strokeRect(-L / 2, -2, L, 4);
  if (def.category !== 'melee') {
    ctx.fillRect(-L / 2 + 2, 1, 3.5, 5);
  }

  // 弾切れは一目で分かるようにする
  if (def.magSize > 0 && p.weapon.ammo === 0 && p.weapon.spareMags === 0) {
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#ff4a4a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-6, -6);
    ctx.lineTo(6, 6);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawDoor(ctx: CanvasRenderingContext2D, d: Door, theme: Theme): void {
  const horizontal = Math.abs(Math.cos(d.angle)) > 0.5;
  ctx.save();
  ctx.translate(d.x, d.y);
  // ヒンジを軸に開く
  const a = (horizontal ? 0 : Math.PI / 2) + d.swing * d.swingDir * (Math.PI / 2);
  ctx.rotate(a);
  ctx.fillStyle = '#4a3b2e';
  ctx.strokeStyle = theme.wallEdge;
  ctx.lineWidth = 1.5;
  ctx.fillRect(0, -3, d.length, 6);
  ctx.strokeRect(0, -3, d.length, 6);
  // ノブ
  ctx.fillStyle = theme.accent;
  ctx.fillRect(d.length - 6, -1.5, 3, 3);
  ctx.restore();
}

export function drawGlass(ctx: CanvasRenderingContext2D, g: Glass, theme: Theme): void {
  const r = g.rect;
  if (g.broken) {
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = '#bfe8ff';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.setLineDash([]);
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = '#9fdcff';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = theme.accent2;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(r.x, r.y, r.w, r.h);
  ctx.restore();
}

const FURNITURE_COLOR: Record<Furniture['kind'], string> = {
  table: '#5a4632',
  sofa: '#3f2e4a',
  crate: '#6a5236',
  plant: '#2c4a30',
  counter: '#463a52',
};

export function drawFurniture(ctx: CanvasRenderingContext2D, f: Furniture, theme: Theme): void {
  const r = f.rect;
  ctx.save();
  ctx.fillStyle = FURNITURE_COLOR[f.kind];
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = theme.wallEdge;
  ctx.lineWidth = 1;
  ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  ctx.restore();
}

export function drawDoorHint(ctx: CanvasRenderingContext2D, d: Door): void {
  // キック可能なドアを強調する
  const r = doorRect(d);
  ctx.save();
  ctx.strokeStyle = '#ffd24a';
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.85;
  ctx.strokeRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6);
  ctx.restore();
}
