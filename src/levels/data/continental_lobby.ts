/**
 * コンチネンタル・ホテルのロビー。
 *
 * ミッションの合間に三度戻ってくる場所なので、間取りは毎回同じにする。
 * 変わるのは「そこに誰がいて、何を話すか」だけ。
 * 同じ場所へ戻るという感覚そのものが、この物語の背骨になる。
 *
 * ここでは撃てない。掟（rules.noKilling）が働いていて、
 * 発砲した時点で失敗になる。撃てない場所を先に体験させておくと、
 * 掟が破られる瞬間（ミッション 4）の意味が変わる。
 */

import type { LevelActor, LevelData } from '../schema';
import type { SceneScript } from '../../story/script';
import { box, hWall, vWall } from './helpers';

const F = {
  lobby: ['#7a1f2c', '#5c1521'] as const, // バーガンディの絨毯
  bar: ['#3c2a18', '#2c1e11'] as const, // 暗い木のバー
  desk: ['#5a4a2c', '#453820'] as const, // 受付
  lounge: ['#4a2030', '#371825'] as const,
};

export const HOUSE_RULE = 'この館内では、いかなる仕事もしてはならない。';

export interface LobbyOptions {
  id: string;
  name: string;
  actors: LevelActor[];
  introDialogue?: string;
  /** その回のロビーだけに置く出来事 */
  script?: SceneScript;
}

/**
 * 金貨。ロビーに散らしておくのではなく、
 * 各ミッションの戦闘で拾ったぶんを持ち込む場所にしてある。
 * ここで拾えてしまうと、戦って集める意味が薄れる。
 */

export function continentalLobby(o: LobbyOptions): LevelData {
  return {
    id: o.id,
    name: o.name,
    theme: 'continental',
    kind: 'lobby',
    w: 960,
    h: 660,
    start: { x: 90, y: 560, angle: -45 },
    // 銃は持っている。持っていても撃てない、という状態が掟の重さになる
    startWeapon: 'pistol',
    playerState: { outfit: 'suit' },
    introDialogue: o.introDialogue,
    script: o.script,
    rules: { noKilling: true, noKillingText: HOUSE_RULE },
    // 撃てない場所。打楽器を落として、外との差を耳でも作る
    music: 'quiet',
    rooms: [
      { r: [20, 20, 560, 620], style: 'rug', a: F.lobby[0], b: F.lobby[1] },
      { r: [600, 20, 340, 300], style: 'wood', a: F.bar[0], b: F.bar[1] },
      { r: [600, 340, 340, 300], style: 'marble', a: F.desk[0], b: F.desk[1] },
    ],
    walls: [
      ...box(960, 660),
      ...vWall(580, 20, 640, [
        [120, 240],
        [420, 540],
      ]),
      ...hWall(320, 600, 940, [[760, 880]]),
    ],
    glass: [],
    furniture: [
      { r: [120, 120, 190, 55], kind: 'sofa' },
      { r: [360, 120, 190, 55], kind: 'sofa' },
      { r: [250, 260, 110, 60], kind: 'table' },
      { r: [80, 420, 60, 60], kind: 'plant' },
      { r: [470, 420, 60, 60], kind: 'plant' },
      { r: [180, 520, 240, 45], kind: 'piano' },
      { r: [640, 60, 240, 45], kind: 'bar' },
      { r: [640, 200, 100, 60], kind: 'table' },
      { r: [640, 400, 250, 50], kind: 'counter' },
      { r: [860, 500, 60, 90], kind: 'shelf' },
    ],
    doors: [
      { x: 580, y: 120, dir: 'v', len: 120 },
      { x: 580, y: 420, dir: 'v', len: 120 },
    ],
    enemies: [],
    pickups: [],
    coins: [],
    actors: o.actors,
    lights: [
      { x: 300, y: 160, r: 340, color: '#ffbe3a', intensity: 0.8 },
      { x: 300, y: 500, r: 320, color: '#e0523a', intensity: 0.6 },
      { x: 760, y: 150, r: 300, color: '#ffa040', intensity: 0.75 },
      { x: 760, y: 480, r: 300, color: '#ffd88a', intensity: 0.7 },
    ],
    exit: { x: 880, y: 600, r: 46 },
  };
}
