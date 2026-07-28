/**
 * スクリプトの実行。
 *
 * トリガ（戦闘中の反応）と台本（操作を奪った場面）の 2 系統を回す。
 * どちらも Game から dt を渡されて進む。
 *
 * 会話・カード・カメラ・暗転といった画面側の都合は ScriptHost に逃がしてある。
 * ここが直接 Renderer を触ると、テストから動かせなくなるため。
 */

import { createBullet, createCorpse, createEnemy, createPickup, makeWeapon } from '../entities/factory';
import { deg } from '../core/math';
import { getWeapon } from '../config/weapons';
import type { World } from '../world/world';
import type { CutBeat, SceneScript, ScriptTrigger, TriggerAction, TriggerWhen } from './script';

export interface ScriptHost {
  startDialogue(id: string, force: boolean): void;
  dialogueActive(): boolean;
  startCard(lines: string[]): void;
  cardActive(): boolean;
  /** t 秒かけてこの座標へ寄る。台本の間だけカメラを預かる */
  setCameraTarget(x: number, y: number, t: number): void;
  setFade(to: number, t: number): void;
  shake(power: number): void;
  playSound(id: string): void;
  /** 台本が end に達した */
  endScene(): void;
}

interface PendingSnipe {
  x: number;
  y: number;
  left: number;
  timer: number;
  interval: number;
}

export class ScriptRunner {
  private triggers: ScriptTrigger[] = [];
  private fired = new Set<number>();
  private timeline: CutBeat[] = [];
  private beat = 0;
  private waitLeft = 0;
  private snipes: PendingSnipe[] = [];
  private elapsed = 0;
  /** 台本が終わっているか */
  done = false;

  constructor(private host: ScriptHost) {}

  load(script: SceneScript | undefined): void {
    this.triggers = script?.triggers ?? [];
    this.timeline = script?.timeline ?? [];
    this.fired.clear();
    this.beat = 0;
    this.waitLeft = 0;
    this.snipes.length = 0;
    this.elapsed = 0;
    this.done = this.timeline.length === 0;
  }

  get hasTimeline(): boolean {
    return this.timeline.length > 0;
  }

  update(world: World, dt: number): void {
    this.elapsed += dt;
    // トリガを先に見る。同じフレームで積まれた狙撃がすぐ飛ぶようにするため
    this.updateTriggers(world);
    this.updateSnipes(world, dt);
    this.updateTimeline(world, dt);
  }

  // ---------------------------------------------------------------- トリガ

  private updateTriggers(world: World): void {
    for (let i = 0; i < this.triggers.length; i++) {
      const tr = this.triggers[i];
      if (!tr.repeat && this.fired.has(i)) continue;
      if (!this.matches(world, tr.when)) continue;
      this.fired.add(i);
      for (const a of tr.then) this.run(world, a);
    }
  }

  private matches(world: World, w: TriggerWhen): boolean {
    switch (w.at) {
      case 'start':
        return true;
      case 'time':
        return this.elapsed >= w.t;
      case 'enterRect': {
        const p = world.player;
        const [x, y, ww, hh] = w.r;
        return p.alive && p.x >= x && p.x <= x + ww && p.y >= y && p.y <= y + hh;
      }
      case 'enemiesBelow':
        return world.aliveEnemies() <= w.n;
      case 'interrogated':
        return world.interrogatedTags.includes(w.tag);
      case 'killed': {
        const e = world.enemyByTag(w.tag);
        // 見つからない＝倒されて配列から消えたわけではないので、
        // 生存フラグで判断する。tag は死んでも残る
        return e !== null && !e.alive;
      }
      case 'playerFired':
        return world.playerFired;
    }
  }

  private run(world: World, a: TriggerAction): void {
    switch (a.do) {
      case 'dialogue':
        this.host.startDialogue(a.id, false);
        break;

      case 'snipe':
        this.snipes.push({
          x: a.from[0],
          y: a.from[1],
          left: a.count ?? 1,
          timer: 0,
          interval: a.delay ?? 0.45,
        });
        break;

      case 'spawn':
        for (const e of a.enemies) {
          const patrol = (e.patrol ?? []).map(([x, y]) => ({ x, y }));
          const en = createEnemy(world, e.x, e.y, e.type, deg(e.angle), e.weapon, patrol);
          en.boss = e.boss ?? null;
          en.interrogate = e.interrogate ?? null;
          en.tag = e.tag ?? '';
          en.outfit = e.outfit ?? 'suit';
          // 増援は最初から気づいている。突然湧いて棒立ちだと嘘になる
          en.state = 'combat';
          en.hasTarget = true;
          en.lastKnownX = world.player.x;
          en.lastKnownY = world.player.y;
          en.lastKnownAge = 0;
          world.enemies.push(en);
        }
        break;

      case 'unlockRule':
        world.noKilling = false;
        world.ruleBroken = false;
        break;

      case 'openDoor': {
        const d = world.doorByTag(a.tag);
        if (d) {
          d.locked = false;
          d.open = true;
          d.swing = 0;
          world.markGeometryDirty();
        }
        break;
      }

      case 'drop':
        createPickup(world, a.x, a.y, makeWeapon(a.weapon), 0, 0);
        break;

      case 'shake':
        this.host.shake(a.power);
        break;

      case 'clear':
        world.cleared = true;
        break;
    }
  }

  /**
   * マーカスの援護射撃。
   * 画面外から実体弾を撃ち込むので、途中のガラスはちゃんと割れる。
   * 弾は「プレイヤー由来」にしてある。味方の弾なので当然だが、
   * これによりプレイヤー自身には当たらない。
   */
  private updateSnipes(world: World, dt: number): void {
    if (this.snipes.length === 0) return;
    const def = getWeapon('rifle');

    for (const s of this.snipes) {
      if (s.left <= 0) continue;
      s.timer -= dt;
      if (s.timer > 0) continue;
      s.timer = s.interval;
      s.left--;

      // プレイヤーに一番近い敵を狙う。助けとして一番効くのがそこ
      let best: (typeof world.enemies)[number] | null = null;
      let bestD = Infinity;
      for (const e of world.enemies) {
        if (!e.alive || e.boss !== null) continue;
        const d = (e.x - world.player.x) ** 2 + (e.y - world.player.y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = e;
        }
      }
      if (!best) continue;

      const a = Math.atan2(best.y - s.y, best.x - s.x);
      createBullet(world, s.x, s.y, a, def.bulletSpeed, -1, true, 'rifle', def.suitDamage, true);
      world.events.emitFx('muzzle', s.x, s.y, a, 1);
    }

    let w = 0;
    for (let i = 0; i < this.snipes.length; i++) {
      if (this.snipes[i].left > 0) this.snipes[w++] = this.snipes[i];
    }
    this.snipes.length = w;
  }

  // ---------------------------------------------------------------- 台本

  private updateTimeline(world: World, dt: number): void {
    if (this.timeline.length === 0 || this.done) return;

    if (this.waitLeft > 0) {
      this.waitLeft -= dt;
      if (this.waitLeft > 0) return;
      this.waitLeft = 0;
    }
    if (this.host.dialogueActive() || this.host.cardActive()) return;

    // 時間を消費しないビートは、消費するものに当たるまで一気に進める
    let guard = 0;
    while (this.beat < this.timeline.length && guard++ < 64) {
      const b = this.timeline[this.beat];
      this.beat++;

      switch (b.kind) {
        case 'wait':
          this.waitLeft = b.t;
          return;

        case 'dialogue':
          // 台本の会話は必ず見せる（既に見ていればすぐ閉じる）
          this.host.startDialogue(b.id, false);
          if (this.host.dialogueActive()) return;
          break;

        case 'text':
          this.host.startCard(b.lines);
          if (this.host.cardActive()) return;
          break;

        case 'camera':
          this.host.setCameraTarget(b.x, b.y, b.t);
          break;

        case 'move': {
          const a = world.actorByTag(b.tag);
          if (a) {
            a.fromX = a.x;
            a.fromY = a.y;
            a.toX = b.x;
            a.toY = b.y;
            a.moveT = 0;
            a.moveDur = Math.max(0.01, b.t);
          }
          break;
        }

        case 'face': {
          const a = world.actorByTag(b.tag);
          if (a) a.angle = deg(b.angle);
          break;
        }

        case 'fx':
          world.events.emitFx(
            b.fx as Parameters<World['events']['emitFx']>[0],
            b.x,
            b.y,
            0,
            b.power ?? 1,
          );
          break;

        case 'sound':
          this.host.playSound(b.id);
          break;

        case 'kill': {
          const a = world.actorByTag(b.tag);
          if (a && a.alive) {
            a.alive = false;
            const isDog = a.who === 'daisy' || a.who === 'dog';
            createCorpse(world, a.x, a.y, a.angle, isDog ? 'dog' : 'civilian');
            world.events.emitFx('blood', a.x, a.y, a.angle, isDog ? 1 : 1.4);
          }
          break;
        }

        case 'fade':
          this.host.setFade(b.to, b.t);
          break;

        case 'shake':
          this.host.shake(b.power);
          break;

        case 'end':
          this.done = true;
          this.host.endScene();
          return;
      }
    }

    if (this.beat >= this.timeline.length && !this.done) {
      this.done = true;
      this.host.endScene();
    }
  }
}
