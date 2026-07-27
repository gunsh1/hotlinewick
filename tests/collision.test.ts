import { describe, expect, it } from 'vitest';
import {
  circleRectOverlap,
  countBlockers,
  inCone,
  lineOfSight,
  moveCircle,
  pushCircleOutOfRect,
  rayAABB,
  segmentAABB,
  segmentCircle,
} from '../src/world/collision';
import type { Rect } from '../src/world/types';

const box: Rect = { x: 100, y: 100, w: 100, h: 100 };

describe('rayAABB', () => {
  it('左から水平に撃つと左辺までの距離を返す', () => {
    expect(rayAABB(0, 150, 1, 0, box)).toBeCloseTo(100);
  });

  it('外れる方向は Infinity', () => {
    expect(rayAABB(0, 50, 1, 0, box)).toBe(Infinity);
  });

  it('後ろ向きは当たらない', () => {
    expect(rayAABB(0, 150, -1, 0, box)).toBe(Infinity);
  });

  it('内部から撃つと 0', () => {
    expect(rayAABB(150, 150, 1, 0, box)).toBe(0);
  });

  it('軸に平行で矩形の範囲外なら当たらない', () => {
    expect(rayAABB(150, 0, 0, 1, box)).toBeCloseTo(100);
    expect(rayAABB(50, 0, 0, 1, box)).toBe(Infinity);
  });
});

describe('segmentCircle', () => {
  it('通り抜ける線分は入口の t を返す', () => {
    const t = segmentCircle(0, 0, 100, 0, 50, 0, 10);
    expect(t).toBeCloseTo(0.4);
  });

  it('外れれば -1', () => {
    expect(segmentCircle(0, 0, 100, 0, 50, 40, 10)).toBe(-1);
  });

  it('始点が円の内側なら 0 を返す（至近距離射撃で出口を返さない）', () => {
    // これを誤ると、銃口が敵の体内に入る至近射撃で当たり判定が裏返る
    expect(segmentCircle(50, 0, 150, 0, 52, 0, 10)).toBe(0);
  });

  it('線分が短くて届かなければ -1', () => {
    expect(segmentCircle(0, 0, 10, 0, 50, 0, 10)).toBe(-1);
  });
});

describe('pushCircleOutOfRect', () => {
  it('辺に食い込んだ円を外へ出す', () => {
    const r = pushCircleOutOfRect(95, 150, 10, box);
    expect(r.hit).toBe(true);
    expect(r.x).toBeCloseTo(90);
    expect(r.y).toBeCloseTo(150);
  });

  it('中心が矩形内部なら最短の辺へ出す', () => {
    const r = pushCircleOutOfRect(110, 150, 10, box);
    expect(r.hit).toBe(true);
    expect(r.x).toBeCloseTo(90);
  });

  it('離れていれば動かさない', () => {
    const r = pushCircleOutOfRect(0, 0, 10, box);
    expect(r.hit).toBe(false);
    expect(r.x).toBe(0);
  });
});

describe('moveCircle', () => {
  it('壁に向かって進んでも貫通しない', () => {
    const res = moveCircle(50, 150, 10, 200, 0, [box]);
    expect(res.x).toBeLessThanOrEqual(90.001);
    expect(res.hitX).toBe(true);
  });

  it('壁沿いに滑れる（斜め入力で止まらない）', () => {
    const res = moveCircle(50, 150, 10, 200, 30, [box]);
    expect(res.y).toBeGreaterThan(150);
  });

  it('障害物がなければそのまま進む', () => {
    const res = moveCircle(0, 0, 10, 5, 7, []);
    expect(res.x).toBeCloseTo(5);
    expect(res.y).toBeCloseTo(7);
  });
});

describe('lineOfSight', () => {
  it('間に壁があれば見えない', () => {
    expect(lineOfSight(0, 150, 300, 150, [box])).toBe(false);
  });

  it('壁を避ければ見える', () => {
    expect(lineOfSight(0, 50, 300, 50, [box])).toBe(true);
  });

  it('同じ点は常に見える', () => {
    expect(lineOfSight(10, 10, 10, 10, [box])).toBe(true);
  });
});

describe('countBlockers', () => {
  it('挟まれた壁の枚数を数える（音の減衰に使う）', () => {
    const b2: Rect = { x: 300, y: 100, w: 50, h: 100 };
    expect(countBlockers(0, 150, 400, 150, [box, b2])).toBe(2);
    expect(countBlockers(0, 150, 250, 150, [box, b2])).toBe(1);
    expect(countBlockers(0, 50, 400, 50, [box, b2])).toBe(0);
  });
});

describe('segmentAABB', () => {
  it('線分が矩形に届かなければ false', () => {
    expect(segmentAABB(0, 150, 50, 150, box)).toBe(false);
  });
  it('届けば true', () => {
    expect(segmentAABB(0, 150, 150, 150, box)).toBe(true);
  });
});

describe('inCone', () => {
  it('正面は視界内', () => {
    expect(inCone(0, 0, 0, Math.PI / 4, 100, 50, 0)).toBe(true);
  });
  it('背後は視界外', () => {
    expect(inCone(0, 0, 0, Math.PI / 4, 100, -50, 0)).toBe(false);
  });
  it('距離を超えると視界外', () => {
    expect(inCone(0, 0, 0, Math.PI / 4, 100, 150, 0)).toBe(false);
  });
  it('角度の巻き戻り（±π 付近）を正しく扱う', () => {
    expect(inCone(0, 0, Math.PI, Math.PI / 4, 100, -50, 1)).toBe(true);
    expect(inCone(0, 0, -Math.PI, Math.PI / 4, 100, -50, -1)).toBe(true);
  });
});

describe('circleRectOverlap', () => {
  it('角に触れる判定が正しい', () => {
    // 角 (100,100) からの距離で判定する。7.5*sqrt(2)=10.6 > r なので重ならない
    expect(circleRectOverlap(100 - 7.5, 100 - 7.5, 10, box)).toBe(false);
    // 5*sqrt(2)=7.07 < r なので重なる
    expect(circleRectOverlap(100 - 5, 100 - 5, 10, box)).toBe(true);
  });
});
