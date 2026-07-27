/**
 * 効果音の合成。
 *
 * 企画書 13 章「武器ごとの銃声を明確に区別する」に対応するため、
 * 銃声は武器 ID ごとにフィルタ周波数・減衰・低域の量を変えている。
 * 距離による減衰とパンも掛けるので、音自体が位置情報になる。
 */

import { audio } from './engine';

interface PlayOpts {
  /** リスナー（プレイヤー）から見た相対位置 */
  dx?: number;
  dy?: number;
  /** 音量倍率 */
  gain?: number;
}

/** 距離減衰とパンを掛けた出力ノードを作る */
function spatial(opts: PlayOpts): { input: GainNode; gain: number } | null {
  const ctx = audio.ctx;
  const bus = audio.sfxBus;
  if (!ctx || !bus) return null;

  const dx = opts.dx ?? 0;
  const dy = opts.dy ?? 0;
  const d = Math.hypot(dx, dy);
  // 700px を超えるとほぼ聞こえない
  const atten = 1 / (1 + (d / 260) ** 1.7);
  if (atten < 0.03) return null;

  const g = ctx.createGain();
  g.gain.value = atten * (opts.gain ?? 1);

  const pan = ctx.createStereoPanner();
  pan.pan.value = Math.max(-0.85, Math.min(0.85, dx / 520));

  g.connect(pan);
  pan.connect(bus);
  return { input: g, gain: atten };
}

interface GunTone {
  /** 破裂音のローパス周波数 */
  cutoff: number;
  /** 減衰時間 */
  decay: number;
  /** 低域ブーストの周波数 */
  bodyFreq: number;
  bodyGain: number;
  level: number;
}

const GUN_TONES: Record<string, GunTone> = {
  pistol: { cutoff: 2600, decay: 0.16, bodyFreq: 150, bodyGain: 0.5, level: 0.9 },
  silenced: { cutoff: 900, decay: 0.09, bodyFreq: 220, bodyGain: 0.18, level: 0.4 },
  smg: { cutoff: 3200, decay: 0.1, bodyFreq: 180, bodyGain: 0.35, level: 0.68 },
  shotgun: { cutoff: 1500, decay: 0.34, bodyFreq: 90, bodyGain: 0.9, level: 1.15 },
  rifle: { cutoff: 4200, decay: 0.2, bodyFreq: 120, bodyGain: 0.6, level: 1.0 },
};

export function playGunshot(weaponId: string, opts: PlayOpts = {}): void {
  if (!audio.ready) return;
  const ctx = audio.ctx!;
  const tone = GUN_TONES[weaponId] ?? GUN_TONES.pistol;
  if (!audio.claimVoice(tone.decay + 0.1)) return;

  const out = spatial({ ...opts, gain: (opts.gain ?? 1) * tone.level });
  if (!out) return;

  const t = ctx.currentTime;

  // 破裂音（ノイズ）
  const noise = audio.noiseSource();
  if (noise) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(tone.cutoff, t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(120, tone.cutoff * 0.15), t + tone.decay);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 160;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + tone.decay);

    noise.connect(lp);
    lp.connect(hp);
    hp.connect(g);
    g.connect(out.input);
    noise.start(t);
    noise.stop(t + tone.decay + 0.05);
  }

  // 低域の胴鳴り（サイン波の急降下）
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(tone.bodyFreq, t);
  osc.frequency.exponentialRampToValueAtTime(tone.bodyFreq * 0.35, t + tone.decay * 0.8);
  const og = ctx.createGain();
  og.gain.setValueAtTime(tone.bodyGain, t);
  og.gain.exponentialRampToValueAtTime(0.0008, t + tone.decay * 0.9);
  osc.connect(og);
  og.connect(out.input);
  osc.start(t);
  osc.stop(t + tone.decay + 0.05);
}

/** ノイズを短く鳴らす汎用関数 */
function noiseBurst(
  opts: PlayOpts,
  cutoff: number,
  decay: number,
  type: BiquadFilterType,
  level: number,
): void {
  if (!audio.ready) return;
  const ctx = audio.ctx!;
  if (!audio.claimVoice(decay + 0.05)) return;
  const out = spatial({ ...opts, gain: (opts.gain ?? 1) * level });
  if (!out) return;

  const t = ctx.currentTime;
  const noise = audio.noiseSource();
  if (!noise) return;

  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = cutoff;
  f.Q.value = 1.2;

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.8, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + decay);

  noise.connect(f);
  f.connect(g);
  g.connect(out.input);
  noise.start(t);
  noise.stop(t + decay + 0.03);
}

/** 短いトーン */
function tone(
  opts: PlayOpts,
  freq: number,
  endFreq: number,
  decay: number,
  type: OscillatorType,
  level: number,
): void {
  if (!audio.ready) return;
  const ctx = audio.ctx!;
  if (!audio.claimVoice(decay + 0.05)) return;
  const out = spatial({ ...opts, gain: (opts.gain ?? 1) * level });
  if (!out) return;

  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + decay);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.6, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
  osc.connect(g);
  g.connect(out.input);
  osc.start(t);
  osc.stop(t + decay + 0.03);
}

export const sfx = {
  gunshot: playGunshot,

  /** 薬莢が床に跳ねる */
  casing(opts: PlayOpts = {}): void {
    noiseBurst(opts, 5200, 0.07, 'bandpass', 0.22);
  },

  /** 弾着 */
  impact(opts: PlayOpts = {}): void {
    noiseBurst(opts, 2400, 0.07, 'bandpass', 0.4);
  },

  /** 防弾スーツへの着弾。金属的な跳弾音で通常被弾と区別する */
  suitHit(opts: PlayOpts = {}): void {
    noiseBurst(opts, 3400, 0.12, 'bandpass', 0.5);
    tone(opts, 1750, 620, 0.22, 'triangle', 0.34);
  },

  /** スーツ崩壊 */
  shieldBreak(opts: PlayOpts = {}): void {
    tone(opts, 420, 90, 0.4, 'sawtooth', 0.5);
    noiseBurst(opts, 1200, 0.3, 'lowpass', 0.45);
  },

  /** 殴打 */
  melee(opts: PlayOpts = {}): void {
    noiseBurst(opts, 700, 0.11, 'lowpass', 0.55);
    tone(opts, 190, 60, 0.14, 'square', 0.32);
  },

  /** 血しぶき・処刑 */
  finish(opts: PlayOpts = {}): void {
    noiseBurst(opts, 900, 0.28, 'lowpass', 0.75);
    tone(opts, 150, 45, 0.3, 'sawtooth', 0.4);
  },

  /** ガラス破壊 */
  glass(opts: PlayOpts = {}): void {
    noiseBurst(opts, 6800, 0.42, 'highpass', 0.6);
    tone(opts, 3200, 1400, 0.2, 'triangle', 0.2);
  },

  /** ドアキック */
  doorKick(opts: PlayOpts = {}): void {
    noiseBurst(opts, 420, 0.3, 'lowpass', 0.9);
    tone(opts, 110, 38, 0.34, 'square', 0.6);
  },

  /** 武器が床に落ちる */
  weaponDrop(opts: PlayOpts = {}): void {
    noiseBurst(opts, 2000, 0.13, 'bandpass', 0.3);
  },

  /** 死体が倒れる */
  bodyFall(opts: PlayOpts = {}): void {
    noiseBurst(opts, 320, 0.22, 'lowpass', 0.45);
  },

  /** 足音 */
  footstep(opts: PlayOpts = {}): void {
    noiseBurst(opts, 900, 0.05, 'bandpass', 0.16);
  },

  /** 敵の叫び。位置が分かることが重要なので少し高めで通る音にする */
  shout(opts: PlayOpts = {}): void {
    tone(opts, 620, 380, 0.26, 'sawtooth', 0.3);
  },

  /** リロード完了 */
  reload(opts: PlayOpts = {}): void {
    noiseBurst(opts, 3000, 0.06, 'bandpass', 0.3);
    tone(opts, 900, 500, 0.08, 'square', 0.2);
  },

  /** エリアクリア */
  clear(): void {
    tone({}, 440, 880, 0.5, 'triangle', 0.4);
  },

  /** 死亡 */
  death(): void {
    tone({}, 220, 40, 0.9, 'sawtooth', 0.5);
    noiseBurst({}, 500, 0.7, 'lowpass', 0.4);
  },
};
