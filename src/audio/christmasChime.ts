import { AUDIO_CONFIG } from '../config/constants';

export interface ChristmasChime {
  isEnabled: () => boolean;
  setEnabled: (next: boolean, withFeedback?: boolean) => boolean;
  toggle: () => boolean;
  preloadFireworkSfx: () => void;
  playFist: () => void;
  playOpenFive: () => void;
  playPinchOpen: () => void;
  playPinchClose: () => void;
  playWishLaunch: () => void;
  playWishOpen: () => void;
  playFireworkLaunch: (isFinale?: boolean) => void;
  playFireworkBurst: () => void;
  playFireworkPop: () => void;
  playFireworkFinale: () => void;
  playFireworkHeartFlare: () => void;
  stopFireworkSfx: () => void;
  dispose: () => void;
}

/**
 * Lightweight Web Audio synthesizer for festive chime feedback + real preloaded
 * firework launch & explosion SFX buffers (polyphonic, zero-latency on PC & mobile).
 */
export function createChristmasChime(): ChristmasChime {
  let ctx: AudioContext | null = null;
  let enabled = false;
  let launchCounter = 0;
  let explodeCounter = 0;
  const decodedBuffers = new Map<string, AudioBuffer>();
  const loadingUrls = new Set<string>();
  const activeSfxNodes = new Set<AudioBufferSourceNode>();
  const activeFallbackAudios = new Set<HTMLAudioElement>();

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

  function loadBufferUrl(url: string): void {
    if (!ctx || decodedBuffers.has(url) || loadingUrls.has(url)) return;
    loadingUrls.add(url);
    const activeCtx = ctx;
    fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr && activeCtx === ctx ? activeCtx.decodeAudioData(arr) : null))
      .then((buf) => {
        if (buf && activeCtx === ctx) {
          decodedBuffers.set(url, buf);
        }
      })
      .catch(() => {})
      .finally(() => {
        loadingUrls.delete(url);
      });
  }

  function preloadFireworkSfx(): void {
    ensureContext();
    if (!ctx) return;
    for (const u of AUDIO_CONFIG.fireworkSfx.launches) loadBufferUrl(u);
    for (const u of AUDIO_CONFIG.fireworkSfx.explosions) loadBufferUrl(u);
    loadBufferUrl(AUDIO_CONFIG.fireworkSfx.finale);
  }

  function playBufferedSfx(
    url: string,
    volume: number,
    playbackRate = 1
  ): boolean {
    if (!enabled) return true;
    ensureContext();
    if (!ctx) return false;

    const buffer = decodedBuffers.get(url);
    if (!buffer) {
      loadBufferUrl(url);
      // Fallback to direct HTMLAudioElement if Web Audio buffer is still decoding
      if (typeof Audio !== 'undefined') {
        try {
          const el = new Audio(url);
          el.volume = Math.min(1, Math.max(0.05, volume));
          el.playbackRate = playbackRate;
          activeFallbackAudios.add(el);
          el.onended = () => activeFallbackAudios.delete(el);
          el.onerror = () => activeFallbackAudios.delete(el);
          void el.play().catch(() => {
            activeFallbackAudios.delete(el);
          });
          return true;
        } catch {
          return false;
        }
      }
      return false;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(playbackRate, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, volume), ctx.currentTime);

    src.connect(gain);
    gain.connect(ctx.destination);
    activeSfxNodes.add(src);
    src.onended = () => {
      activeSfxNodes.delete(src);
      try {
        src.disconnect();
        gain.disconnect();
      } catch {
        // ignore disconnect errors
      }
    };
    src.start(ctx.currentTime);
    return true;
  }

  function stopFireworkSfx(): void {
    activeSfxNodes.forEach((node) => {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // ignore already stopped nodes
      }
    });
    activeSfxNodes.clear();

    activeFallbackAudios.forEach((el) => {
      try {
        el.pause();
        el.currentTime = 0;
      } catch {
        // ignore audio stop errors
      }
    });
    activeFallbackAudios.clear();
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
      preloadFireworkSfx();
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
    preloadFireworkSfx,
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
    playFireworkLaunch: (isFinale = false) => {
      const list = AUDIO_CONFIG.fireworkSfx.launches;
      const url = isFinale ? list[0] : list[launchCounter++ % list.length];
      // Finale rocket flies slightly longer (0.82s vs 0.68s) -> 0.84 rate stretches 0.68s to 0.81s!
      const rate = isFinale ? 0.84 : 0.96 + Math.random() * 0.1;
      const vol = AUDIO_CONFIG.fireworkSfx.launchVolume * (isFinale ? 1.15 : 1);
      playBufferedSfx(url, vol, rate);
    },
    playFireworkBurst: () => {
      const played = playBufferedSfx(
        AUDIO_CONFIG.fireworkSfx.finale,
        AUDIO_CONFIG.fireworkSfx.finaleVolume,
        1
      );
      if (!played) {
        playSoftBoom(0.11, 0.48);
      }
    },
    playFireworkPop: () => {
      const list = AUDIO_CONFIG.fireworkSfx.explosions;
      const url = list[explodeCounter++ % list.length];
      const rate = 0.94 + Math.random() * 0.13;
      const played = playBufferedSfx(
        url,
        AUDIO_CONFIG.fireworkSfx.explodeVolume,
        rate
      );
      if (!played) {
        playSoftBoom(0.085, 0.38);
      }
    },
    playFireworkFinale: () => {
      const played = playBufferedSfx(
        AUDIO_CONFIG.fireworkSfx.finale,
        AUDIO_CONFIG.fireworkSfx.finaleVolume,
        0.96
      );
      if (!played) {
        playSoftBoom(0.125, 0.58);
      }
      // Subtle romantic sparkle chime layered softly behind the finale boom
      playNote(1046.5, 0.14, 0.75, 0.035);
      playNote(1318.51, 0.28, 0.85, 0.03);
      playNote(1567.98, 0.44, 0.95, 0.026);
    },
    playFireworkHeartFlare: () => {
      playBufferedSfx(
        AUDIO_CONFIG.fireworkSfx.explosions[0],
        AUDIO_CONFIG.fireworkSfx.explodeVolume * 0.45,
        1.12
      );
      playNote(1318.51, 0.04, 0.55, 0.032);
      playNote(1567.98, 0.14, 0.65, 0.03);
    },
    stopFireworkSfx,
    dispose: () => {
      enabled = false;
      stopFireworkSfx();
      decodedBuffers.clear();
      loadingUrls.clear();
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
    },
  };
}

