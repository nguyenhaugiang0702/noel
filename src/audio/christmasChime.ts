export interface ChristmasChime {
  isEnabled: () => boolean;
  setEnabled: (next: boolean, withFeedback?: boolean) => boolean;
  toggle: () => boolean;
  playFist: () => void;
  playOpenFive: () => void;
  playPinchOpen: () => void;
  playPinchClose: () => void;
  playWishLaunch: () => void;
  playWishOpen: () => void;
  playFireworkBurst: () => void;
  playFireworkPop: () => void;
  playFireworkFinale: () => void;
  dispose: () => void;
}

/**
 * Lightweight Web Audio synthesizer for soft festive chime feedback on gestures.
 */
export function createChristmasChime(): ChristmasChime {
  let ctx: AudioContext | null = null;
  let enabled = false;

  function ensureContext(): void {
    if (!ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function playNote(
    freq: number,
    delay = 0,
    duration = 0.35,
    gainLevel = 0.06
  ): void {
    if (!enabled) return;
    ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** Soft filtered noise thump mimicking a distant festive firework burst */
  function playSoftBoom(gainLevel = 0.09, duration = 0.42): void {
    if (!enabled) return;
    ensureContext();
    if (!ctx) return;

    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.pow(1 - i / sampleCount, 2.3);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(110, ctx.currentTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainLevel, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  function setEnabled(next: boolean, withFeedback = false): boolean {
    enabled = next;
    if (enabled) {
      ensureContext();
      if (withFeedback) {
        playNote(659.25, 0, 0.25);
        playNote(783.99, 0.09, 0.3);
      }
    }
    return enabled;
  }

  return {
    isEnabled: () => enabled,
    setEnabled,
    toggle: () => setEnabled(!enabled, true),
    playFist: () => {
      playNote(392.0, 0, 0.28);
      playNote(329.63, 0.07, 0.35);
    },
    playOpenFive: () => {
      playNote(523.25, 0, 0.25);
      playNote(659.25, 0.06, 0.25);
      playNote(783.99, 0.12, 0.35);
      playNote(1046.5, 0.18, 0.45);
    },
    playPinchOpen: () => {
      playNote(659.25, 0, 0.25);
      playNote(987.77, 0.08, 0.38);
    },
    playPinchClose: () => {
      playNote(783.99, 0, 0.22);
      playNote(523.25, 0.08, 0.3);
    },
    playWishLaunch: () => {
      // Magical rising starlight arpeggio
      playNote(523.25, 0, 0.35, 0.055);
      playNote(659.25, 0.08, 0.35, 0.055);
      playNote(783.99, 0.16, 0.4, 0.06);
      playNote(1046.5, 0.25, 0.55, 0.065);
      playNote(1318.51, 0.36, 0.7, 0.05);
    },
    playWishOpen: () => {
      // Dreamy shimmering bell chord on opening a wish star
      playNote(783.99, 0, 0.45, 0.05);
      playNote(987.77, 0.06, 0.48, 0.055);
      playNote(1174.66, 0.12, 0.52, 0.055);
      playNote(1567.98, 0.2, 0.72, 0.045);
    },
    playFireworkBurst: () => {
      // Celebratory sparkling Christmas firework fanfare
      playNote(523.25, 0, 0.35, 0.06);
      playNote(659.25, 0.07, 0.38, 0.06);
      playNote(783.99, 0.14, 0.45, 0.065);
      playNote(1046.5, 0.22, 0.65, 0.07);
      playNote(1318.51, 0.34, 0.75, 0.055);
      playNote(1567.98, 0.48, 0.9, 0.05);
      playNote(2093.0, 0.64, 0.95, 0.04);
    },
    playFireworkPop: () => {
      playSoftBoom(0.085, 0.38);
      playNote(1174.66, 0.04, 0.32, 0.032);
      playNote(1567.98, 0.11, 0.38, 0.028);
    },
    playFireworkFinale: () => {
      playSoftBoom(0.125, 0.58);
      playNote(523.25, 0.05, 0.55, 0.055);
      playNote(659.25, 0.13, 0.6, 0.055);
      playNote(783.99, 0.22, 0.68, 0.06);
      playNote(1046.5, 0.32, 0.85, 0.065);
      playNote(1318.51, 0.44, 0.95, 0.055);
      playNote(1567.98, 0.58, 1.05, 0.05);
      playNote(2093.0, 0.74, 1.15, 0.042);
    },
    dispose: () => {
      enabled = false;
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
    },
  };
}

