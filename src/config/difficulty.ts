/**
 * 難易度プリセット。
 * 敵の「反応速度・精度・視界・旋回」だけを触る。
 * プレイヤー側の性能や即死ルールは難易度で変えない
 * （変えると企画書の中心体験そのものが変わってしまうため）。
 */

export interface DifficultyPreset {
  id: string;
  name: string;
  description: string;
  /** 視認してから撃つまでの反応時間の倍率 */
  reactionMul: number;
  /** 射撃ばらつきの倍率（大きいほど当たらない） */
  spreadMul: number;
  /** 視界距離の倍率 */
  viewDistanceMul: number;
  /** 視界角の倍率 */
  viewArcMul: number;
  /** 旋回速度の倍率 */
  turnSpeedMul: number;
  /** 連射間隔の倍率（大きいほどゆっくり撃つ） */
  fireIntervalMul: number;
  /** 音の伝播半径の倍率 */
  soundRadiusMul: number;
  /** スーツ耐久の倍率 */
  suitIntegrityMul: number;
}

export const DIFFICULTIES: DifficultyPreset[] = [
  {
    id: 'hotline',
    name: 'HOTLINE',
    description: '基準。Hotline Miami 級。1 エリアで何十回も死ぬ前提',
    reactionMul: 1.0,
    spreadMul: 1.0,
    viewDistanceMul: 1.0,
    viewArcMul: 1.0,
    turnSpeedMul: 1.0,
    fireIntervalMul: 1.0,
    soundRadiusMul: 1.0,
    suitIntegrityMul: 1.0,
  },
  {
    id: 'wick',
    name: 'WICK',
    description: '敵の反応が少し遅い。ガンフーとスーツを試す余裕がある',
    reactionMul: 1.7,
    spreadMul: 1.5,
    viewDistanceMul: 0.85,
    viewArcMul: 0.9,
    turnSpeedMul: 0.75,
    fireIntervalMul: 1.25,
    soundRadiusMul: 0.85,
    suitIntegrityMul: 1.3,
  },
  {
    id: 'suit',
    name: 'TAILORED',
    description: '練習用。反応が鈍く精度も低い。動きの確認に使う',
    reactionMul: 2.6,
    spreadMul: 2.2,
    viewDistanceMul: 0.7,
    viewArcMul: 0.8,
    turnSpeedMul: 0.55,
    fireIntervalMul: 1.6,
    soundRadiusMul: 0.7,
    suitIntegrityMul: 1.8,
  },
  {
    id: 'nightmare',
    name: 'NIGHTMARE',
    description: '敵の反応がほぼ即時。視界も広い',
    reactionMul: 0.45,
    spreadMul: 0.6,
    viewDistanceMul: 1.25,
    viewArcMul: 1.25,
    turnSpeedMul: 1.5,
    fireIntervalMul: 0.85,
    soundRadiusMul: 1.2,
    suitIntegrityMul: 0.7,
  },
];

const STORAGE_KEY = 'hw.difficulty';

let current: DifficultyPreset = DIFFICULTIES[0];

export function getDifficulty(): DifficultyPreset {
  return current;
}

export function setDifficulty(id: string): DifficultyPreset {
  const found = DIFFICULTIES.find((d) => d.id === id);
  if (found) {
    current = found;
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      /* localStorage が使えない環境は無視 */
    }
  }
  return current;
}

export function cycleDifficulty(): DifficultyPreset {
  const i = DIFFICULTIES.indexOf(current);
  return setDifficulty(DIFFICULTIES[(i + 1) % DIFFICULTIES.length].id);
}

export function loadDifficulty(): DifficultyPreset {
  try {
    const id = localStorage.getItem(STORAGE_KEY);
    if (id) setDifficulty(id);
  } catch {
    /* 無視 */
  }
  return current;
}
