/**
 * WebAudio の土台。
 * 外部ファイルを一切使わず、ノイズとオシレータだけで音を作る。
 * ブラウザの自動再生制限があるため、最初のユーザー操作で resume する。
 */

export class AudioEngine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  sfxBus: GainNode | null = null;
  musicBus: GainNode | null = null;

  /** ホワイトノイズのバッファ。銃声・ガラス・足音の素材 */
  noiseBuffer: AudioBuffer | null = null;

  enabled = true;
  private started = false;

  /** 同時発音数の抑制（連射で音が割れるのを防ぐ） */
  private voiceCount = 0;
  private readonly maxVoices = 24;

  init(): void {
    if (this.ctx) return;
    const Ctor: typeof AudioContext =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) {
      this.enabled = false;
      return;
    }
    this.ctx = new Ctor();

    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);

    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = 1;
    this.sfxBus.connect(this.master);

    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = 0.0;
    this.musicBus.connect(this.master);

    // 2 秒分のホワイトノイズ
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let seed = 22222;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[i] = (seed / 0x3fffffff - 1) * 0.9;
    }
    this.noiseBuffer = buf;
  }

  /** ユーザー操作のタイミングで呼ぶ */
  resume(): void {
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    this.started = true;
  }

  get ready(): boolean {
    return this.enabled && this.started && !!this.ctx && this.ctx.state === 'running';
  }

  now(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  setMasterVolume(v: number): void {
    if (this.master) this.master.gain.value = Math.max(0, Math.min(1, v));
  }

  setMusicVolume(v: number, ramp = 0.4): void {
    if (!this.musicBus || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, t);
    this.musicBus.gain.linearRampToValueAtTime(Math.max(0, Math.min(1, v)), t + ramp);
  }

  /** ボイスを 1 つ確保する。上限を超えたら null */
  claimVoice(duration: number): boolean {
    if (this.voiceCount >= this.maxVoices) return false;
    this.voiceCount++;
    window.setTimeout(() => {
      this.voiceCount = Math.max(0, this.voiceCount - 1);
    }, Math.max(30, duration * 1000));
    return true;
  }

  noiseSource(): AudioBufferSourceNode | null {
    if (!this.ctx || !this.noiseBuffer) return null;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuffer;
    s.loop = true;
    return s;
  }
}

export const audio = new AudioEngine();
