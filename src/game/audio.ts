class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public play(cue: 'step' | 'hit' | 'spell' | 'combo' | 'loot' | 'hurt' | 'death' | 'level' | 'stairs' | 'hatch' | null) {
    if (!cue || this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    const tone = (
      freqStart: number,
      freqEnd: number,
      duration: number,
      type: OscillatorType,
      volume: number,
      delay = 0
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart * jitter, now + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd * jitter), now + delay + duration);
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(volume, now + delay + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + duration + 0.02);
    };

    switch (cue) {
      case 'step':
        tone(130, 85, 0.055, 'triangle', 0.045);
        break;
      case 'hit':
        tone(210, 75, 0.12, 'sawtooth', 0.11);
        tone(95, 45, 0.09, 'square', 0.06, 0.02);
        break;
      case 'spell':
        tone(420, 760, 0.16, 'sine', 0.09);
        tone(280, 520, 0.14, 'triangle', 0.06, 0.04);
        break;
      case 'combo':
        tone(160, 48, 0.28, 'sawtooth', 0.14);
        tone(520, 960, 0.22, 'triangle', 0.1, 0.03);
        tone(780, 1240, 0.18, 'sine', 0.08, 0.09);
        break;
      case 'loot':
        tone(540, 810, 0.12, 'triangle', 0.09);
        tone(810, 1080, 0.14, 'sine', 0.08, 0.07);
        break;
      case 'hurt':
        tone(150, 62, 0.18, 'sawtooth', 0.13);
        break;
      case 'death':
        tone(220, 110, 0.3, 'sawtooth', 0.12);
        tone(160, 55, 0.5, 'triangle', 0.13, 0.18);
        break;
      case 'level':
      case 'hatch':
        tone(440, 554, 0.14, 'triangle', 0.1);
        tone(554, 659, 0.14, 'triangle', 0.1, 0.1);
        tone(659, 880, 0.22, 'sine', 0.11, 0.2);
        break;
      case 'stairs':
        tone(330, 220, 0.18, 'triangle', 0.09);
        tone(220, 146, 0.24, 'sine', 0.09, 0.12);
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
