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
import type { MusicMood, Theme } from '../levels/schema';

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
  /**
   * 打楽器を戦闘の強度に関係なく鳴らす。
   * クラブでかかっている曲は、こちらが撃とうが撃つまいが鳴っている。
   */
  drumsAlways?: boolean;
  /** 和音の刺し（四つ打ちの裏） */
  stabPattern?: number[];
  /** 開いたハイハット。裏拍に置くと途端に踊れる音になる */
  openHatPattern?: number[];
  /** パッドの声部（スケール度数） */
  pad?: number[];
  /** 人の声を模した高い持続音を足す */
  voice?: boolean;
  /** アルペジオの音色 */
  wave?: OscillatorType;
  /** 全体の音量倍率 */
  gain?: number;
}

const MOODS: Record<MusicMood, MoodConfig> = {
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
    wave: 'triangle',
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
    wave: 'triangle',
  },
  /**
   * ダンスフロア。
   *
   * 四つ打ちのキック、裏のオープンハット、裏拍のコード刺し。
   * 戦闘と無関係に鳴らし続けるのが要点で、
   * 「銃声が音楽に飲まれて誰にも届かない」という
   * このステージの仕掛けが、耳でも成立する。
   */
  edm: {
    bpm: 146,
    progression: [0, 0, 5, 3],
    bassPattern: [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1],
    arpPattern: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1],
    kickPattern: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    hatPattern: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1],
    openHatPattern: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
    stabPattern: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0],
    drumsAlways: true,
    wave: 'sawtooth',
    gain: 1.25,
  },
  /**
   * 教会。打楽器も低音の刻みも持たない。
   * 長く伸びる和音と、その上に乗る人の声だけ。
   * 撃ち合いが始まっても曲は変わらず、そこだけ音が浮く。
   */
  choir: {
    bpm: 64,
    progression: [0, 3, 4, 0],
    bassPattern: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    arpPattern: [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
    kickPattern: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    hatPattern: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    pad: [0, 4, 7, 11],
    voice: true,
    wave: 'sine',
  },
  /**
   * 追う側の音。倉庫と最終盤。
   * 低音が休まず刻み続け、上物をほとんど持たない。
   */
  hunt: {
    bpm: 126,
    progression: [0, 0, 6, 6],
    bassPattern: [1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 0, 1, 0],
    arpPattern: [0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1],
    kickPattern: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0],
    hatPattern: [0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1],
    wave: 'square',
    gain: 1.1,
  },
};

export class Music {
  private timer = 0;
  private nextNoteTime = 0;
  private step = 0;
  private root = 55;
  /** 今鳴っている曲。デバッグ表示が読む */
  mood: MusicMood = 'drive';
  private cfg = MOODS.drive;

  /** 0 = 静寂, 1 = 全開 */
  intensity = 0;
  private targetIntensity = 0;

  private running = false;

  /**
   * @param override 場面ごとの差し替え。同じテーマでも
   *   入口の廊下とダンスフロアでは別の曲が鳴っている
   */
  setTheme(theme: Theme, override?: MusicMood): void {
    this.root = theme.musicRoot;
    this.mood = override ?? theme.musicMood;
    this.cfg = MOODS[this.mood];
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
    const vol = this.cfg.gain ?? 1;
    // 打楽器を強度で開くか、最初から鳴らしっぱなしか
    const drums = this.cfg.drumsAlways ? 1 : i;

    // ---- パッド（常に鳴る。静かなときの土台）----
    if (s16 === 0) {
      const padGain = (0.1 + 0.06 * i) * vol;
      for (const d of this.cfg.pad ?? [0, 2, 4]) {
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

    // ---- 人の声を模した持続音（教会だけ）----
    // 倍音の少ない正弦にわずかな揺れを掛けると、それだけで声に聞こえる
    if (this.cfg.voice && s16 === 0) {
      for (const d of [7, 11]) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        const base = this.freq(this.scaleNote(chordRoot + d, 2));
        o.frequency.setValueAtTime(base, time);
        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 5.2;
        const lg = ctx.createGain();
        lg.gain.value = base * 0.006;
        lfo.connect(lg);
        lg.connect(o.frequency);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, time);
        g.gain.linearRampToValueAtTime(0.05 * vol, time + dur * 4);
        g.gain.linearRampToValueAtTime(0, time + dur * 16);
        o.connect(g);
        g.connect(bus);
        lfo.start(time);
        o.start(time);
        o.stop(time + dur * 16 + 0.1);
        lfo.stop(time + dur * 16 + 0.1);
      }
    }

    // ---- ベース ----
    if (this.cfg.bassPattern[s16]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = this.freq(this.scaleNote(chordRoot, 0));
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(300 + Math.max(drums, i) * 1500, time);
      f.frequency.exponentialRampToValueAtTime(180 + i * 500, time + dur * 2);
      f.Q.value = 6;
      const g = ctx.createGain();
      const lvl = (0.14 + 0.2 * Math.max(drums * 0.7, i)) * vol;
      g.gain.setValueAtTime(lvl, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + dur * 1.8);
      o.connect(f);
      f.connect(g);
      g.connect(bus);
      o.start(time);
      o.stop(time + dur * 2);
    }

    // ---- キック ----
    if (drums > 0.15 && this.cfg.kickPattern[s16]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(this.cfg.drumsAlways ? 190 : 150, time);
      o.frequency.exponentialRampToValueAtTime(42, time + 0.1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.36 * Math.min(1, drums * 1.5) * vol, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
      o.connect(g);
      g.connect(bus);
      o.start(time);
      o.stop(time + 0.2);

      // 四つ打ちには短いクリックを足す。輪郭が立って前に出る
      if (this.cfg.drumsAlways) {
        const n = audio.noiseSource();
        if (n) {
          const nf = ctx.createBiquadFilter();
          nf.type = 'bandpass';
          nf.frequency.value = 2200;
          const ng = ctx.createGain();
          ng.gain.setValueAtTime(0.06 * vol, time);
          ng.gain.exponentialRampToValueAtTime(0.0005, time + 0.02);
          n.connect(nf);
          nf.connect(ng);
          ng.connect(bus);
          n.start(time);
          n.stop(time + 0.03);
        }
      }
    }

    // ---- ハイハット ----
    if (drums > 0.4 && this.cfg.hatPattern[s16]) {
      const n = audio.noiseSource();
      if (n) {
        const f = ctx.createBiquadFilter();
        f.type = 'highpass';
        f.frequency.value = 7000;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.075 * drums * vol, time);
        g.gain.exponentialRampToValueAtTime(0.0005, time + 0.045);
        n.connect(f);
        f.connect(g);
        g.connect(bus);
        n.start(time);
        n.stop(time + 0.06);
      }
    }

    // ---- 開いたハイハット。裏拍に置く ----
    if (this.cfg.openHatPattern?.[s16]) {
      const n = audio.noiseSource();
      if (n) {
        const f = ctx.createBiquadFilter();
        f.type = 'highpass';
        f.frequency.value = 5800;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.055 * vol, time);
        g.gain.exponentialRampToValueAtTime(0.0005, time + dur * 1.6);
        n.connect(f);
        f.connect(g);
        g.connect(bus);
        n.start(time);
        n.stop(time + dur * 1.8);
      }
    }

    // ---- コードの刺し。裏拍で和音を短く突く ----
    if (this.cfg.stabPattern?.[s16]) {
      for (const d of [0, 2, 4]) {
        for (const detune of [-7, 0, 7]) {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = this.freq(this.scaleNote(chordRoot + d, 2));
          o.detune.value = detune;
          const f = ctx.createBiquadFilter();
          f.type = 'lowpass';
          f.frequency.setValueAtTime(5200, time);
          f.frequency.exponentialRampToValueAtTime(900, time + dur * 1.2);
          f.Q.value = 3;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.028 * vol, time);
          g.gain.exponentialRampToValueAtTime(0.0006, time + dur * 1.3);
          o.connect(f);
          f.connect(g);
          g.connect(bus);
          o.start(time);
          o.stop(time + dur * 1.5);
        }
      }
    }

    // ---- アルペジオ ----
    if (Math.max(drums * 0.7, i) > 0.6 && this.cfg.arpPattern[s16]) {
      const seq = [0, 2, 4, 6, 4, 2];
      const d = seq[step % seq.length];
      const o = ctx.createOscillator();
      o.type = this.cfg.wave ?? 'square';
      o.frequency.value = this.freq(this.scaleNote(chordRoot + d, 2));
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.055 * Math.max(drums * 0.8, i) * vol, time);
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
