/**
 * 手続き生成 BGM（Synthwave / Dark Electronic 風）。
 *
 * 企画書 14 章の要求は
 *   - 戦闘開始前は抑え、戦闘開始と同時に強くなる
 *   - クリア時に急激に落とし、静けさとのコントラストを作る
 * なので、曲を切り替えるのではなく「強度 0..1」を連続的に動かし、
 * 鳴っているレイヤーとフィルタの開き方を変える方式にする。
 *
 * 音は先読みスケジューラで AudioContext の時計に直接予約する。
 * requestAnimationFrame でノートを鳴らすとフレーム落ちでよれるため。
 */

import { audio } from './engine';
import type { Theme } from '../levels/schema';

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD = 0.12;

/** 自然的短音階 */
const MINOR = [0, 2, 3, 5, 7, 8, 10];

interface MoodConfig {
  bpm: number;
  /** コード進行（スケール度数のルート） */
  progression: number[];
  bassPattern: number[];
  arpPattern: number[];
  kickPattern: number[];
  hatPattern: number[];
}

const MOODS: Record<Theme['musicMood'], MoodConfig> = {
  drive: {
    bpm: 132,
    progression: [0, 0, 5, 3],
    bassPattern: [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1],
    arpPattern: [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1],
    kickPattern: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
    hatPattern: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0],
  },
  dread: {
    bpm: 104,
    progression: [0, 0, 1, 6],
    bassPattern: [1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0],
    arpPattern: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0],
    kickPattern: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0],
    hatPattern: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
  },
  cold: {
    bpm: 118,
    progression: [0, 4, 5, 2],
    bassPattern: [1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1],
    arpPattern: [1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1],
    kickPattern: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    hatPattern: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1],
  },
  /**
   * 戦わない場面。打楽器を完全に抜き、低音と疎らなアルペジオだけ残す。
   * 自宅・ロビー・動物病院で使う。撃ち合いの直前直後に静かな場所を
   * 置くのが、この物語の緩急そのものになる。
   */
  quiet: {
    bpm: 76,
    progression: [0, 5, 3, 4],
    bassPattern: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
    arpPattern: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
    kickPattern: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    hatPattern: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
};

export class Music {
  private timer = 0;
  private nextNoteTime = 0;
  private step = 0;
  private root = 55;
  private mood: Theme['musicMood'] = 'drive';
  private cfg = MOODS.drive;

  /** 0 = 静寂, 1 = 全開 */
  intensity = 0;
  private targetIntensity = 0;

  private running = false;

  setTheme(theme: Theme): void {
    this.root = theme.musicRoot;
    this.mood = theme.musicMood;
    this.cfg = MOODS[theme.musicMood];
  }

  start(): void {
    if (this.running || !audio.ctx) return;
    this.running = true;
    this.nextNoteTime = audio.ctx.currentTime + 0.08;
    this.step = 0;
    audio.setMusicVolume(0.5, 0.6);
    this.timer = window.setInterval(() => this.tick(), LOOKAHEAD_MS);
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    window.clearInterval(this.timer);
    audio.setMusicVolume(0, 0.3);
  }

  /** 戦闘の激しさ。敵が気づいているほど上がる */
  setIntensity(v: number): void {
    this.targetIntensity = Math.max(0, Math.min(1, v));
  }

  /** クリア時に急激に落とす */
  duck(): void {
    this.targetIntensity = 0;
    this.intensity = 0;
    audio.setMusicVolume(0.12, 0.25);
  }

  restore(): void {
    audio.setMusicVolume(0.5, 0.5);
  }

  private tick(): void {
    const ctx = audio.ctx;
    if (!ctx || !audio.ready) return;

    // 強度をなめらかに追従（急に音が増えると耳障りなので）
    const k = this.targetIntensity > this.intensity ? 0.09 : 0.035;
    this.intensity += (this.targetIntensity - this.intensity) * k;

    const stepDur = 60 / this.cfg.bpm / 4;
    while (this.nextNoteTime < ctx.currentTime + SCHEDULE_AHEAD) {
      this.scheduleStep(this.step, this.nextNoteTime, stepDur);
      this.nextNoteTime += stepDur;
      this.step = (this.step + 1) % 64;
    }
  }

  private freq(semi: number): number {
    return this.root * Math.pow(2, semi / 12);
  }

  private scaleNote(degree: number, octave: number): number {
    const d = ((degree % 7) + 7) % 7;
    const oct = octave + Math.floor(degree / 7);
    return MINOR[d] + oct * 12;
  }

  private scheduleStep(step: number, time: number, dur: number): number {
    const ctx = audio.ctx!;
    const bus = audio.musicBus!;
    const i = this.intensity;
    const s16 = step % 16;
    const bar = Math.floor(step / 16) % 4;
    const chordRoot = this.cfg.progression[bar];

    // ---- パッド（常に鳴る。静かなときの土台）----
    if (s16 === 0) {
      const padGain = 0.1 + 0.06 * i;
      for (const d of [0, 2, 4]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = this.freq(this.scaleNote(chordRoot + d, 1));
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 420 + i * 900;
        f.Q.value = 0.7;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, time);
        g.gain.linearRampToValueAtTime(padGain, time + 0.25);
        g.gain.linearRampToValueAtTime(0, time + dur * 16);
        o.connect(f);
        f.connect(g);
        g.connect(bus);
        o.start(time);
        o.stop(time + dur * 16 + 0.1);
      }
    }

    // ---- ベース ----
    if (this.cfg.bassPattern[s16]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = this.freq(this.scaleNote(chordRoot, 0));
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(300 + i * 1500, time);
      f.frequency.exponentialRampToValueAtTime(180 + i * 500, time + dur * 2);
      f.Q.value = 6;
      const g = ctx.createGain();
      const lvl = 0.14 + 0.2 * i;
      g.gain.setValueAtTime(lvl, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + dur * 1.8);
      o.connect(f);
      f.connect(g);
      g.connect(bus);
      o.start(time);
      o.stop(time + dur * 2);
    }

    // ---- キック（強度 0.15 以上）----
    if (i > 0.15 && this.cfg.kickPattern[s16]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(150, time);
      o.frequency.exponentialRampToValueAtTime(42, time + 0.1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.36 * Math.min(1, i * 1.5), time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
      o.connect(g);
      g.connect(bus);
      o.start(time);
      o.stop(time + 0.2);
    }

    // ---- ハイハット（強度 0.4 以上）----
    if (i > 0.4 && this.cfg.hatPattern[s16]) {
      const n = audio.noiseSource();
      if (n) {
        const f = ctx.createBiquadFilter();
        f.type = 'highpass';
        f.frequency.value = 7000;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.075 * i, time);
        g.gain.exponentialRampToValueAtTime(0.0005, time + 0.045);
        n.connect(f);
        f.connect(g);
        g.connect(bus);
        n.start(time);
        n.stop(time + 0.06);
      }
    }

    // ---- アルペジオ（強度 0.6 以上）----
    if (i > 0.6 && this.cfg.arpPattern[s16]) {
      const seq = [0, 2, 4, 6, 4, 2];
      const d = seq[step % seq.length];
      const o = ctx.createOscillator();
      o.type = this.mood === 'cold' ? 'triangle' : 'square';
      o.frequency.value = this.freq(this.scaleNote(chordRoot + d, 2));
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.055 * i, time);
      g.gain.exponentialRampToValueAtTime(0.0006, time + dur * 1.4);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1400 + i * 3800;
      o.connect(f);
      f.connect(g);
      g.connect(bus);
      o.start(time);
      o.stop(time + dur * 1.6);
    }

    return time;
  }
}

export const music = new Music();
