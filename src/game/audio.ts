import { EngineType } from './types';

const MENU_MUSIC_SRC = '/assets/aistudio/BlackTrendMusic_-_Shadow_Tokyo_c02707c4.mp3';
const MENU_MUSIC_VOLUME = 0.34;

/**
 * Procedural Web Audio synthesizer for authentic Brazilian classic engine notes,
 * turbo blow-off valves, tire screech, Christmas tree beeps, gear shifts, and nitro.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private running = false;
  private currentEngine: EngineType = 'boxer4';
  private musicAudio: HTMLAudioElement | null = null;
  private musicAllowed = false;
  private tabHidden = typeof document !== 'undefined' ? document.hidden : false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
    if (this.musicAudio) {
      this.musicAudio.muted = muted;
    }
    this.syncMusicPlayback();
  }

  private ensureMusicAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.musicAudio) {
      const audio = new Audio(MENU_MUSIC_SRC);
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = MENU_MUSIC_VOLUME;
      audio.muted = this.muted;
      this.musicAudio = audio;
    }
    return this.musicAudio;
  }

  public setMusicAllowed(allowed: boolean, resetOnStop = true): void {
    this.musicAllowed = allowed;
    if (!allowed) {
      if (this.musicAudio) {
        this.musicAudio.pause();
        if (resetOnStop) {
          try {
            this.musicAudio.currentTime = 0;
          } catch {
            // Ignore seek before metadata ready
          }
        }
      }
      return;
    }
    this.syncMusicPlayback();
  }

  public setTabHidden(hidden: boolean): void {
    this.tabHidden = hidden;
    this.syncMusicPlayback();
  }

  public syncMusicPlayback(): void {
    if (!this.musicAllowed || this.muted || this.tabHidden) {
      this.musicAudio?.pause();
      return;
    }
    const audio = this.ensureMusicAudio();
    if (!audio) return;
    audio.muted = false;
    audio.volume = MENU_MUSIC_VOLUME;
    if (audio.paused) {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Autoplay blocked until first user gesture; unlock() will retry
        });
      }
    }
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.42;
      this.master.connect(this.ctx.destination);

      // Shared white noise buffer for turbo BOV, tire screech, exhaust pop, nitro
      const sampleRate = this.ctx.sampleRate;
      const len = Math.floor(sampleRate * 1.5);
      this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.initContinuousEngine();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.syncMusicPlayback();
  }

  private initContinuousEngine(): void {
    if (!this.ctx || !this.master) return;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 320;
    this.engineFilter.Q.value = 2.6;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.osc1 = this.ctx.createOscillator();
    this.osc2 = this.ctx.createOscillator();
    this.subOsc = this.ctx.createOscillator();

    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();
    const gSub = this.ctx.createGain();
    g1.gain.value = 0.35;
    g2.gain.value = 0.22;
    gSub.gain.value = 0.28;

    this.osc1.type = 'sawtooth';
    this.osc2.type = 'triangle';
    this.subOsc.type = 'square';

    this.osc1.connect(g1).connect(this.engineFilter);
    this.osc2.connect(g2).connect(this.engineFilter);
    this.subOsc.connect(gSub).connect(this.engineFilter);

    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);

    this.osc1.start();
    this.osc2.start();
    this.subOsc.start();

    // Tire screech loop
    if (this.noiseBuffer) {
      const screechSrc = this.ctx.createBufferSource();
      screechSrc.buffer = this.noiseBuffer;
      screechSrc.loop = true;

      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1850;
      this.screechFilter.Q.value = 8;

      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;

      screechSrc.connect(this.screechFilter).connect(this.screechGain).connect(this.master);
      screechSrc.start();
    }

    this.running = true;
    this.setEngineType(this.currentEngine);
  }

  public setEngineType(type: EngineType): void {
    this.currentEngine = type;
    if (!this.osc1 || !this.osc2 || !this.subOsc || !this.engineFilter) return;

    switch (type) {
      case 'boxer4':
        this.osc1.type = 'sawtooth';
        this.osc2.type = 'square';
        this.subOsc.type = 'triangle';
        this.engineFilter.Q.value = 3.2;
        break;
      case 'ap4':
        this.osc1.type = 'sawtooth';
        this.osc2.type = 'sawtooth';
        this.subOsc.type = 'triangle';
        this.engineFilter.Q.value = 2.4;
        break;
      case 'fire4':
        this.osc1.type = 'sawtooth';
        this.osc2.type = 'triangle';
        this.subOsc.type = 'sawtooth';
        this.engineFilter.Q.value = 2.8;
        break;
      case 'inline6':
        this.osc1.type = 'sawtooth';
        this.osc2.type = 'triangle';
        this.subOsc.type = 'sine';
        this.engineFilter.Q.value = 1.9;
        break;
      case 'v8':
        this.osc1.type = 'sawtooth';
        this.osc2.type = 'square';
        this.subOsc.type = 'sawtooth';
        this.engineFilter.Q.value = 2.2;
        break;
    }
  }

  public updateEngine(
    active: boolean,
    rpm: number,
    redlineRpm: number,
    load: number,
    wheelspin: number,
    nitroActive: boolean,
  ): void {
    if (!this.ctx || !this.running || !this.osc1 || !this.osc2 || !this.subOsc || !this.engineFilter || !this.engineGain) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    const rpmNorm = Math.max(0.12, Math.min(1.2, rpm / redlineRpm));
    let baseFreq = 32;
    let harm2 = 2.0;
    let subMult = 0.5;

    switch (this.currentEngine) {
      case 'boxer4': // classic throaty pulsing VW beetle
        baseFreq = 26 + rpmNorm * 115;
        harm2 = 1.5;
        subMult = 0.5;
        break;
      case 'ap4': // raspy high-rev VW Gol AP
        baseFreq = 34 + rpmNorm * 165;
        harm2 = 2.02;
        subMult = 0.5;
        break;
      case 'fire4':
        baseFreq = 32 + rpmNorm * 150;
        harm2 = 1.98;
        subMult = 0.5;
        break;
      case 'inline6': // deep silky Opala 6-cyl howl
        baseFreq = 38 + rpmNorm * 175;
        harm2 = 1.5;
        subMult = 0.5;
        break;
      case 'v8': // thundering low Maverick 302 rumble
        baseFreq = 28 + rpmNorm * 128;
        harm2 = 1.333;
        subMult = 0.5;
        break;
    }

    this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.025);
    this.osc2.frequency.setTargetAtTime(baseFreq * harm2, now, 0.025);
    this.subOsc.frequency.setTargetAtTime(baseFreq * subMult, now, 0.025);

    const cutoff = 210 + rpmNorm * (nitroActive ? 1400 : 980) + load * 320;
    this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.04);

    const vol = 0.09 + rpmNorm * 0.14 + load * 0.09 + (nitroActive ? 0.06 : 0);
    this.engineGain.gain.setTargetAtTime(vol, now, 0.04);

    if (this.screechGain && this.screechFilter) {
      const screechLevel = Math.min(0.18, wheelspin * 0.16);
      this.screechGain.gain.setTargetAtTime(screechLevel, now, 0.03);
      this.screechFilter.frequency.setTargetAtTime(1650 + wheelspin * 450, now, 0.05);
    }
  }

  public playTreeBeep(isGreen: boolean): void {
    this.unlock();
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isGreen ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isGreen ? 987.77 : 523.25, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(isGreen ? 0.42 : 0.28, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isGreen ? 0.34 : 0.17));
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + (isGreen ? 0.36 : 0.19));
  }

  public playFalseStart(): void {
    this.unlock();
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.linearRampToValueAtTime(118, now + 0.35);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playShift(turboLevel: number, isPerfect: boolean): void {
    this.unlock();
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;

    // Metallic gearbox clunk
    const clunk = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    clunk.type = 'triangle';
    clunk.frequency.setValueAtTime(isPerfect ? 260 : 180, now);
    clunk.frequency.exponentialRampToValueAtTime(75, now + 0.075);
    cg.gain.setValueAtTime(0.28, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    clunk.connect(cg).connect(this.master);
    clunk.start(now);
    clunk.stop(now + 0.1);

    // Exhaust pop on perfect shift
    if (isPerfect && this.noiseBuffer) {
      const pop = this.ctx.createBufferSource();
      pop.buffer = this.noiseBuffer;
      const pf = this.ctx.createBiquadFilter();
      pf.type = 'lowpass';
      pf.frequency.value = 520;
      const pg = this.ctx.createGain();
      pg.gain.setValueAtTime(0.26, now + 0.02);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      pop.connect(pf).connect(pg).connect(this.master);
      pop.start(now + 0.02);
      pop.stop(now + 0.15);
    }

    // Turbo flutter ("TU-TU-TU!") when turbo is installed!
    if (turboLevel > 0 && this.noiseBuffer) {
      const pulses = Math.min(4, 2 + Math.floor(turboLevel / 2));
      for (let i = 0; i < pulses; i++) {
        const start = now + 0.02 + i * 0.095;
        const bov = this.ctx.createBufferSource();
        bov.buffer = this.noiseBuffer;
        const bf = this.ctx.createBiquadFilter();
        bf.type = 'bandpass';
        bf.frequency.setValueAtTime(2400 - i * 260 + turboLevel * 180, start);
        bf.frequency.exponentialRampToValueAtTime(980, start + 0.08);
        bf.Q.value = 4.2;

        const bg = this.ctx.createGain();
        const vol = (0.14 + turboLevel * 0.032) * (1 - i * 0.16);
        bg.gain.setValueAtTime(0.001, start);
        bg.gain.exponentialRampToValueAtTime(vol, start + 0.012);
        bg.gain.exponentialRampToValueAtTime(0.001, start + 0.085);

        bov.connect(bf).connect(bg).connect(this.master);
        bov.start(start);
        bov.stop(start + 0.095);
      }
    }
  }

  public playNitro(): void {
    this.unlock();
    if (!this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.35);
    filter.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.32, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    src.connect(filter).connect(g).connect(this.master);
    src.start(now);
    src.stop(now + 0.95);
  }

  public playFinish(won: boolean): void {
    this.unlock();
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [392, 349.23, 311.13];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.master) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.095;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.24, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playComboBank(comboMult: number): void {
    this.unlock();
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const base = 480 + Math.min(8, comboMult) * 55;
    [base, base * 1.25].forEach((freq, i) => {
      if (!this.ctx || !this.master) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.2, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  public playClippingPing(): void {
    this.unlock();
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    [659.25, 880, 1174.66].forEach((freq, i) => {
      if (!this.ctx || !this.master) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  public playTandemPing(): void {
    this.unlock();
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(1046, now + 0.09);
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.16, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playWallHit(intensity: number): void {
    this.unlock();
    if (!this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const lvl = Math.min(1, Math.max(0.2, intensity));
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(520 * lvl + 160, now);
    filt.frequency.exponentialRampToValueAtTime(90, now + 0.18);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28 * lvl, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    src.connect(filt).connect(g).connect(this.master);
    src.start(now);
    src.stop(now + 0.22);
  }

  public playClick(): void {
    this.unlock();
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.045);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public dispose(): void {
    if (this.musicAudio) {
      this.musicAudio.pause();
      this.musicAudio.removeAttribute('src');
      this.musicAudio.load();
      this.musicAudio = null;
    }
    this.musicAllowed = false;
    try {
      this.osc1?.stop();
      this.osc2?.stop();
      this.subOsc?.stop();
      this.ctx?.close();
    } catch {
      // Ignore already closed
    }
    this.ctx = null;
    this.running = false;
  }
}
