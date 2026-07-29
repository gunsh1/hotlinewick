/**
 * ミッション 1「あの夜」
 *
 *   1 自宅        … 歩くだけ。失うものを先に触らせる
 *   2 襲撃        … 操作を完全に奪う。見ているしかない
 *   3 掘り起こし  … 床を割り、銃と金貨とスーツを取り戻す
 *
 * 戦闘は一度も起きない。ここで撃てないぶん、
 * ミッション 2 で撃てるようになった時の落差が効く。
 */

import type { LevelData } from '../schema';
import { CARDS } from '../../story/chapters';
import { box, hWall, vWall } from './helpers';

/** 部屋ごとの床色。夜の家なので全体に沈んだ色 */
const F = {
  hall: ['#4a3a2c', '#3a2d22'] as const, // 板張りの玄関
  living: ['#6a3038', '#50232a'] as const, // 赤い絨毯の居間
  kitchen: ['#495562', '#39434e'] as const, // 台所のタイル
  bedroom: ['#3a4560', '#2d364c'] as const, // 寝室
  garage: ['#3a3d44', '#2e3036'] as const, // ガレージのコンクリート
  cellar: ['#44403a', '#35322d'] as const, // 地下室
  stair: ['#5a5448', '#464137'] as const,
};

// ---------------------------------------------------------------- 1 自宅

const a1: LevelData = {
  id: 'm1a1',
  name: '自宅',
  theme: 'house',
  kind: 'walk',
  w: 1000,
  h: 700,
  start: { x: 120, y: 600, angle: -90 },
  startWeapon: 'fists',
  playerState: { outfit: 'casual' },
  card: CARDS.m1,
  introDialogue: 'm1a1_intro',
  rooms: [
    { r: [20, 20, 300, 660], style: 'wood', a: F.hall[0], b: F.hall[1] },
    { r: [340, 20, 320, 330], style: 'rug', a: F.living[0], b: F.living[1] },
    { r: [340, 370, 320, 310], style: 'tile', a: F.kitchen[0], b: F.kitchen[1] },
    { r: [680, 20, 300, 330], style: 'carpet', a: F.bedroom[0], b: F.bedroom[1] },
    { r: [680, 370, 300, 310], style: 'concrete', a: F.garage[0], b: F.garage[1] },
  ],
  walls: [
    ...box(1000, 700),
    ...vWall(320, 20, 680, [[300, 400]]),
    ...vWall(660, 20, 680, [[120, 220]]),
    ...hWall(350, 340, 660, [[440, 540]]),
    ...hWall(350, 680, 980, [[800, 900]]),
  ],
  glass: [],
  furniture: [
    { r: [40, 90, 50, 150], kind: 'shelf' },
    { r: [250, 610, 50, 50], kind: 'plant' },
    { r: [380, 110, 170, 55], kind: 'sofa' },
    { r: [410, 220, 90, 50], kind: 'table' },
    { r: [600, 50, 40, 90], kind: 'tv' },
    { r: [360, 400, 200, 40], kind: 'counter' },
    { r: [420, 550, 110, 60], kind: 'table' },
    { r: [720, 60, 120, 150], kind: 'bed' },
    { r: [880, 60, 70, 110], kind: 'desk' },
    { r: [710, 430, 230, 120], kind: 'car' },
  ],
  doors: [
    { x: 320, y: 300, dir: 'v', len: 100 },
    { x: 660, y: 120, dir: 'v', len: 100 },
    { x: 800, y: 350, dir: 'h', len: 100 },
  ],
  enemies: [],
  pickups: [],
  coins: [],
  actors: [{ x: 180, y: 540, angle: -90, who: 'daisy', talk: true, tag: 'daisy' }],
  lights: [
    { x: 170, y: 340, r: 300, color: '#ffb24a', intensity: 0.7 },
    { x: 480, y: 180, r: 340, color: '#ffa040', intensity: 0.75 },
    { x: 480, y: 520, r: 300, color: '#ffd0a0', intensity: 0.55 },
    { x: 820, y: 150, r: 340, color: '#6ea8ff', intensity: 0.7 },
    { x: 830, y: 520, r: 300, color: '#5a90d0', intensity: 0.5 },
  ],
  exit: { x: 760, y: 270, r: 44 },
  music: 'quiet',
  script: {
    triggers: [
      { when: { at: 'enterRect', r: [690, 400, 280, 200] }, then: [{ do: 'dialogue', id: 'm1a1_car' }] },
      { when: { at: 'enterRect', r: [560, 30, 100, 130] }, then: [{ do: 'dialogue', id: 'm1a1_photo' }] },
      { when: { at: 'enterRect', r: [340, 380, 220, 100] }, then: [{ do: 'dialogue', id: 'm1a1_kitchen' }] },
      { when: { at: 'enterRect', r: [340, 560, 220, 110] }, then: [{ do: 'dialogue', id: 'm1a1_gas' }] },
    ],
  },
};

// ---------------------------------------------------------------- 2 襲撃

/**
 * 操作を完全に奪う場面。
 * カメラと人物だけが台本どおりに動く。
 *
 * 犬の死は画面に映す。ただし直前で暗転を始めているので、
 * 見えるのは倒れた形と血だけになる。
 */
const a2: LevelData = {
  id: 'm1a2',
  name: 'あの夜',
  theme: 'house',
  kind: 'cutscene',
  w: 720,
  h: 540,
  start: { x: 380, y: 330, angle: -90 },
  startWeapon: 'fists',
  playerState: { outfit: 'casual' },
  card: CARDS.m1_raid,
  rooms: [{ r: [20, 20, 680, 500], style: 'rug', a: F.living[0], b: F.living[1] }],
  walls: [...box(720, 540)],
  glass: [],
  furniture: [
    { r: [80, 120, 170, 55], kind: 'sofa' },
    { r: [520, 120, 60, 110], kind: 'tv' },
    { r: [300, 430, 120, 60], kind: 'table' },
  ],
  doors: [],
  enemies: [],
  pickups: [],
  actors: [
    { x: 360, y: 60, angle: 90, who: 'thug', tag: 't1' },
    { x: 250, y: 50, angle: 90, who: 'thug', tag: 't2' },
    { x: 470, y: 50, angle: 90, who: 'thug', tag: 't3' },
    { x: 470, y: 380, angle: 180, who: 'daisy', tag: 'daisy' },
  ],
  lights: [
    { x: 360, y: 120, r: 280, color: '#6ea8ff', intensity: 0.6 },
    { x: 360, y: 420, r: 260, color: '#ffa040', intensity: 0.4 },
  ],
  script: {
    timeline: [
      { kind: 'fade', to: 0, t: 0.9 },
      { kind: 'camera', x: 360, y: 260, t: 0.1 },
      { kind: 'wait', t: 0.9 },
      { kind: 'move', tag: 't1', x: 360, y: 190, t: 1.4 },
      { kind: 'move', tag: 't2', x: 260, y: 220, t: 1.6 },
      { kind: 'move', tag: 't3', x: 460, y: 220, t: 1.6 },
      { kind: 'wait', t: 1.7 },
      { kind: 'dialogue', id: 'm1a2_raid' },
      { kind: 'move', tag: 't1', x: 375, y: 285, t: 0.5 },
      { kind: 'wait', t: 0.55 },
      { kind: 'shake', power: 9 },
      { kind: 'fx', fx: 'impact', x: 380, y: 320, power: 1.4 },
      { kind: 'wait', t: 0.35 },
      { kind: 'shake', power: 9 },
      { kind: 'fx', fx: 'impact', x: 380, y: 330, power: 1.4 },
      { kind: 'wait', t: 0.4 },
      { kind: 'shake', power: 12 },
      { kind: 'fx', fx: 'blood', x: 380, y: 330, power: 1 },
      { kind: 'wait', t: 0.9 },
      { kind: 'dialogue', id: 'm1a2_dog' },
      { kind: 'camera', x: 470, y: 380, t: 0.7 },
      { kind: 'move', tag: 't2', x: 430, y: 360, t: 0.8 },
      { kind: 'wait', t: 0.9 },
      // ここから暗転を始めておく。倒れた形だけが見える
      { kind: 'fade', to: 1, t: 1.6 },
      { kind: 'shake', power: 14 },
      { kind: 'kill', tag: 'daisy' },
      { kind: 'wait', t: 1.8 },
      { kind: 'dialogue', id: 'm1a2_after' },
      { kind: 'end' },
    ],
  },
};

// ---------------------------------------------------------------- 3 掘り起こし

const a3: LevelData = {
  id: 'm1a3',
  name: '地下室',
  theme: 'house',
  kind: 'walk',
  w: 820,
  h: 600,
  start: { x: 90, y: 500, angle: 0 },
  startWeapon: 'fists',
  playerState: { outfit: 'casual' },
  card: CARDS.m1_dig,
  introDialogue: 'm1a3_intro',
  rooms: [
    { r: [20, 20, 540, 560], style: 'concrete', a: F.cellar[0], b: F.cellar[1] },
    { r: [580, 20, 220, 560], style: 'stone', a: F.stair[0], b: F.stair[1] },
  ],
  walls: [...box(820, 600), ...vWall(560, 20, 580, [[240, 340]])],
  glass: [],
  furniture: [
    { r: [40, 40, 60, 180], kind: 'shelf' },
    { r: [150, 40, 120, 50], kind: 'crate' },
    { r: [430, 60, 100, 100], kind: 'safe' },
    { r: [60, 300, 70, 70], kind: 'crate' },
    { r: [400, 470, 130, 70], kind: 'shelf' },
  ],
  doors: [{ x: 560, y: 240, dir: 'v', len: 100, tag: 'stairs', locked: true }],
  enemies: [],
  pickups: [],
  // 割った床の下から出てくる分。踏めば拾える
  coins: [
    { x: 250, y: 300, n: 3 },
    { x: 290, y: 330, n: 3 },
    { x: 230, y: 350, n: 2 },
  ],
  actors: [],
  lights: [
    { x: 270, y: 320, r: 260, color: '#ffb24a', intensity: 0.8, flicker: 0.5 },
    { x: 100, y: 120, r: 200, color: '#8090b0', intensity: 0.4 },
    { x: 680, y: 300, r: 240, color: '#6ea8ff', intensity: 0.6 },
  ],
  exit: { x: 690, y: 300, r: 44 },
  script: {
    triggers: [
      {
        // 床を割った瞬間。銃・金貨・スーツがここで戻る
        when: { at: 'enterRect', r: [200, 260, 140, 120] },
        then: [
          { do: 'dialogue', id: 'm1a3_dig' },
          { do: 'drop', weapon: 'pistol', x: 268, y: 300 },
          { do: 'shake', power: 6 },
          { do: 'openDoor', tag: 'stairs' },
        ],
      },
      {
        when: { at: 'enterRect', r: [600, 40, 180, 160] },
        then: [{ do: 'dialogue', id: 'm1a3_aurelio' }],
      },
    ],
  },
};

export const HOUSE: LevelData[] = [a1, a2, a3];
