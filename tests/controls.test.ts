/**
 * 操作の状況判定。
 *
 * ボタンが 3 つしかなく、それぞれが状況で別の行動になるため、
 * 「意図しない行動が出る」が最大のリスクになる。
 * 優先順位をここで固定しておく。
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { World } from '../src/world/world';
import { createActor, createEnemy, createPickup, createPlayer, makeWeapon } from '../src/entities/factory';
import { resolveAction, resolveAttack, resolveInteract } from '../src/systems/interact';
import { doDoorKick, doorSwingAwayFrom } from '../src/systems/actions';
import { updatePlayer } from '../src/systems/player';
import { setDifficulty } from '../src/config/difficulty';
import { T } from '../src/config/tuning';
import type { Door } from '../src/world/types';
import type { Input } from '../src/core/input';

/** Input の最小スタブ */
function stubInput(opts: { held?: string[]; pressed?: string[]; move?: { x: number; y: number } } = {}): Input {
  const held = new Set(opts.held ?? []);
  const pressed = new Set(opts.pressed ?? []);
  return {
    cursorX: 0,
    cursorY: 0,
    locked: false,
    lockFailed: true,
    sensitivity: 1,
    beginFrame: () => undefined,
    isDown: (a: string) => held.has(a),
    wasPressed: (a: string) => pressed.has(a),
    wasReleased: () => false,
    moveVector: () => opts.move ?? { x: 0, y: 0 },
    dispose: () => undefined,
  } as unknown as Input;
}

function makeWorld(): World {
  const w = new World();
  setDifficulty('hotline');
  w.player = createPlayer(w, 0, 0);
  w.bounds = { x: -2000, y: -2000, w: 4000, h: 4000 };
  // 既定は戦闘の場面。walk / lobby は個別のテストで指定する
  w.kind = 'combat';
  return w;
}

describe('左クリック（殴る / 振る / 撃つ）', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('素手なら殴る', () => {
    expect(resolveAttack(w).kind).toBe('strike');
  });

  it('銃を持っていて敵が遠ければ撃つ', () => {
    w.player.weapon = makeWeapon('pistol');
    expect(resolveAttack(w).kind).toBe('shoot');
  });

  it('弾切れなら EMPTY', () => {
    w.player.weapon = makeWeapon('pistol', 0, 0);
    expect(resolveAttack(w).kind).toBe('dryFire');
  });

  it('近接武器なら常に振る（密着でも）', () => {
    w.player.weapon = makeWeapon('knife');
    w.enemies.push(createEnemy(w, 15, 0, 'pistol', Math.PI));
    expect(resolveAttack(w).kind).toBe('meleeSwing');
  });

  it('銃を持って銃持ちの敵に密着すると銃口逸らし', () => {
    w.player.weapon = makeWeapon('pistol');
    w.enemies.push(createEnemy(w, 15, 0, 'pistol', Math.PI, 'pistol'));
    expect(resolveAttack(w).kind).toBe('deflect');
  });

  it('相手が銃を持っていなければ逸らさずに殴る', () => {
    w.player.weapon = makeWeapon('pistol');
    w.enemies.push(createEnemy(w, 15, 0, 'melee', Math.PI, 'bat'));
    expect(resolveAttack(w).kind).toBe('strike');
  });

  it('フィニッシュは左クリックには割り当てない（Space 側）', () => {
    const e = createEnemy(w, 15, 0, 'pistol', Math.PI, 'fists');
    e.knockdownTimer = 1;
    w.enemies.push(e);
    expect(resolveAttack(w).kind).not.toBe('finish');
  });
});

describe('右クリック（奪う / 拾う / 投げる）', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('手ぶらで足元に武器があれば拾う', () => {
    createPickup(w, 8, 0, makeWeapon('smg'), 0, 0);
    expect(resolveInteract(w).kind).toBe('pickup');
  });

  it('武器を持っていれば投げる', () => {
    w.player.weapon = makeWeapon('smg');
    expect(resolveInteract(w).kind).toBe('throw');
  });

  it('武器を持っている時は足元の武器より投擲が優先される', () => {
    // 拾い直しで持ち替えるのではなく、投げるか落とすかを選ばせる設計
    w.player.weapon = makeWeapon('smg');
    createPickup(w, 8, 0, makeWeapon('shotgun'), 0, 0);
    expect(resolveInteract(w).kind).toBe('throw');
  });

  it('怯んだ敵への奪取が最優先（窓が短く価値が高い）', () => {
    w.player.weapon = makeWeapon('smg');
    createPickup(w, 8, 0, makeWeapon('shotgun'), 0, 0);
    const e = createEnemy(w, 15, 0, 'pistol', Math.PI, 'pistol');
    e.stunTimer = 1;
    w.enemies.push(e);
    expect(resolveInteract(w).kind).toBe('disarm');
  });

  it('怯んでいない敵からは奪えない', () => {
    const e = createEnemy(w, 15, 0, 'pistol', Math.PI, 'pistol');
    w.enemies.push(e);
    expect(resolveInteract(w).kind).not.toBe('disarm');
  });

  it('手ぶらで何も無ければ何も起きない', () => {
    expect(resolveInteract(w).kind).toBe('none');
  });

  it('落ちた直後の武器はまだ拾えない', () => {
    createPickup(w, 8, 0, makeWeapon('smg'), 0, 0.3);
    expect(resolveInteract(w).kind).toBe('none');
  });

  it('尋問できる相手が最優先', () => {
    // 窓を逃すと殺すしかなくなるので、奪取より上に置いてある
    w.player.weapon = makeWeapon('pistol');
    createPickup(w, 8, 0, makeWeapon('shotgun'), 0, 0);
    const armed = createEnemy(w, 16, 0, 'pistol', Math.PI, 'pistol');
    armed.stunTimer = 1;
    const target = createEnemy(w, 14, 0, 'melee', Math.PI, 'bat');
    target.interrogate = 'redcircle_bouncer';
    target.tag = 'bouncer';
    w.enemies.push(armed, target);
    expect(resolveInteract(w).kind).toBe('interrogate');
  });

  it('尋問済みの相手はもう対象にならない', () => {
    const target = createEnemy(w, 14, 0, 'melee', Math.PI, 'bat');
    target.interrogate = 'redcircle_bouncer';
    target.interrogated = true;
    w.enemies.push(target);
    expect(resolveInteract(w).kind).not.toBe('interrogate');
  });
});

/**
 * 戦わない場面。
 * 攻撃の経路そのものを断つことで、非戦闘の場面で誤って撃つ手段が無くなる。
 */
describe('walk / lobby では戦えない', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
    w.kind = 'walk';
  });

  it('銃を持っていても撃てない', () => {
    w.player.weapon = makeWeapon('pistol');
    expect(resolveAttack(w).kind).toBe('none');
  });

  it('近接武器も振れない', () => {
    w.player.weapon = makeWeapon('knife');
    expect(resolveAttack(w).kind).toBe('none');
  });

  it('Space も何も起きない', () => {
    w.enemies.push(createEnemy(w, 15, 0, 'pistol', Math.PI));
    expect(resolveAction(w).kind).toBe('none');
  });

  it('投げることもできない', () => {
    w.player.weapon = makeWeapon('pistol');
    expect(resolveInteract(w).kind).toBe('none');
  });

  it('拾うのはできる（掘り起こしの場面で銃を手にするため）', () => {
    createPickup(w, 8, 0, makeWeapon('pistol'), 0, 0);
    expect(resolveInteract(w).kind).toBe('pickup');
  });

  it('近くの相手に話しかけられる', () => {
    createActor(w, 20, 0, 'winston', 0, true, 'winston');
    const i = resolveAttack(w);
    expect(i.kind).toBe('talk');
    if (i.kind === 'talk') expect(i.actor.who).toBe('winston');
  });

  it('話しかけられない相手には反応しない', () => {
    createActor(w, 20, 0, 'daisy', 0, false, 'daisy');
    expect(resolveAttack(w).kind).toBe('none');
  });

  it('遠い相手には話しかけられない', () => {
    createActor(w, 400, 0, 'winston', 0, true, 'winston');
    expect(resolveAttack(w).kind).toBe('none');
  });
});

describe('Space（フィニッシュ / 人間盾）', () => {
  let w: World;
  beforeEach(() => {
    w = makeWorld();
  });

  it('倒れた敵に密着でフィニッシュ', () => {
    const e = createEnemy(w, 15, 0, 'pistol', Math.PI);
    e.knockdownTimer = 1;
    w.enemies.push(e);
    expect(resolveAction(w).kind).toBe('finish');
  });

  it('健在な敵に密着で人間盾', () => {
    w.enemies.push(createEnemy(w, 15, 0, 'pistol', Math.PI));
    expect(resolveAction(w).kind).toBe('grab');
  });

  it('倒れた敵が居ればフィニッシュが優先される', () => {
    const down = createEnemy(w, 14, 0, 'pistol', Math.PI);
    down.knockdownTimer = 1;
    w.enemies.push(down, createEnemy(w, 0, 15, 'melee', 0));
    expect(resolveAction(w).kind).toBe('finish');
  });

  it('掴んでいる間は解除', () => {
    const e = createEnemy(w, 15, 0, 'pistol', Math.PI);
    w.enemies.push(e);
    w.player.shieldId = e.id;
    expect(resolveAction(w).kind).toBe('release');
  });

  it('振りほどかれた直後は再度掴めない', () => {
    const e = createEnemy(w, 15, 0, 'pistol', Math.PI);
    e.regrabCooldown = 1;
    w.enemies.push(e);
    expect(resolveAction(w).kind).toBe('none');
  });

  it('誰も近くにいなければ何も起きない', () => {
    w.enemies.push(createEnemy(w, 400, 0, 'pistol', Math.PI));
    expect(resolveAction(w).kind).toBe('none');
  });
});

describe('ドアキックは歩いてぶつかると発動する', () => {
  it('専用キーを持たないので、判定距離は体に触れる程度に短い', () => {
    // ボタンで撃つ設計ではないため、遠くから誤爆しないことが重要
    expect(T.door.kickRange).toBeLessThan(T.gunfu.range);
  });

  /** 縦向きのドアの左側にプレイヤーを置き、指定方向へ歩かせる */
  function walkAt(dirX: number, dirY: number, offsetY = 0): World {
    const w = makeWorld();
    const d: Door = {
      id: 1,
      x: 200,
      y: 160,
      angle: Math.PI / 2,
      length: 100,
      open: false,
      swing: 0,
      swingDir: 1,
      alive: true,
      tag: '',
      locked: false,
    };
    w.doors.push(d);
    w.markGeometryDirty();
    w.player.x = 200 - w.player.radius - T.door.kickRange + 2;
    w.player.y = 210 + offsetY;

    const input = stubInput({ move: { x: dirX, y: dirY } });
    updatePlayer(w, input, 1 / 60, w.player.x + 100, w.player.y);
    return w;
  }

  it('ドアの方へ歩けば開く', () => {
    expect(walkAt(1, 0).doors[0].open).toBe(true);
  });

  it('斜めからぶつかっても開く', () => {
    // 中心からずれた位置に斜めで当たるのが実際に一番多い入り方
    expect(walkAt(0.7, 0.7, -30).doors[0].open).toBe(true);
  });

  it('ドアの端に当たっても開く', () => {
    expect(walkAt(1, 0, 44).doors[0].open).toBe(true);
  });

  it('真横に歩いているだけでは開かない', () => {
    expect(walkAt(0, 1).doors[0].open).toBe(false);
  });

  it('ドアから離れる方向なら開かない', () => {
    expect(walkAt(-1, 0).doors[0].open).toBe(false);
  });

  it('止まっていれば開かない', () => {
    expect(walkAt(0, 0).doors[0].open).toBe(false);
  });
});

/**
 * ドアは必ずプレイヤーのいない側へ開く。
 * 描画の回転が横向きと縦向きで符号の意味が逆になるため、
 * 片方だけ自分の側へ開くという間違いが起きやすい。
 */
describe('ドアは自分のいない側へ開く', () => {
  function tipSide(d: Door): { x: number; y: number } {
    const horizontal = Math.abs(Math.cos(d.angle)) > 0.5;
    const a = (horizontal ? 0 : Math.PI / 2) + d.swingDir * (Math.PI / 2);
    return { x: d.x + Math.cos(a) * d.length, y: d.y + Math.sin(a) * d.length };
  }

  function makeDoor(dir: 'h' | 'v'): Door {
    return {
      id: 1,
      x: 200,
      y: 200,
      angle: dir === 'h' ? 0 : Math.PI / 2,
      length: 100,
      open: false,
      swing: 0,
      swingDir: 1,
      alive: true,
      tag: '',
      locked: false,
    };
  }

  it('横向きのドア：上から来たら下へ開く', () => {
    const d = makeDoor('h');
    d.swingDir = doorSwingAwayFrom(d, 250, 120);
    expect(tipSide(d).y).toBeGreaterThan(d.y);
  });

  it('横向きのドア：下から来たら上へ開く', () => {
    const d = makeDoor('h');
    d.swingDir = doorSwingAwayFrom(d, 250, 280);
    expect(tipSide(d).y).toBeLessThan(d.y);
  });

  it('縦向きのドア：左から来たら右へ開く', () => {
    const d = makeDoor('v');
    d.swingDir = doorSwingAwayFrom(d, 120, 250);
    expect(tipSide(d).x).toBeGreaterThan(d.x);
  });

  it('縦向きのドア：右から来たら左へ開く', () => {
    const d = makeDoor('v');
    d.swingDir = doorSwingAwayFrom(d, 280, 250);
    expect(tipSide(d).x).toBeLessThan(d.x);
  });

  it('実際に蹴ってもプレイヤー側へは開かない', () => {
    for (const dir of ['h', 'v'] as const) {
      for (const [px, py] of [
        [250, 120],
        [250, 280],
        [120, 250],
        [280, 250],
      ]) {
        const w = makeWorld();
        w.player.x = px;
        w.player.y = py;
        const d = makeDoor(dir);
        w.doors.push(d);
        w.markGeometryDirty();
        doDoorKick(w, d);

        const tip = tipSide(d);
        const horizontal = dir === 'h';
        const playerSide = horizontal ? Math.sign(py - d.y) : Math.sign(px - d.x);
        const tipSideSign = horizontal ? Math.sign(tip.y - d.y) : Math.sign(tip.x - d.x);
        expect(
          tipSideSign,
          `${dir} のドアがプレイヤー (${px},${py}) の側へ開いた`,
        ).not.toBe(playerSide);
      }
    }
  });
});
