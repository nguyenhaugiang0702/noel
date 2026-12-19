import { AUDIO_CONFIG } from '../config/constants';
import { SOUND_ENTRY_OVERLAY } from '../config/labelConst';

export const AUDIO_TRACKS_ENDPOINT = AUDIO_CONFIG.tracksEndpoint;
export { SOUND_ENTRY_OVERLAY };

export interface BackgroundMusicController {
  isPlaying: () => boolean;
  getTrackIndex: () => number;
  getTrackCount: () => number;
  setTracks: (nextTracks: readonly string[]) => Promise<boolean>;
  setVolumeMultiplier: (multiplier: number) => void;
  play: () => Promise<boolean>;
  nextTrack: () => Promise<boolean>;
  pause: () => void;
  dispose: () => void;
}

/**
 * Looping background music player with smooth volume fade-in, dynamic tracklist
 * updates, and autoplay-safe state handling across single or multi-track playlists.
 */
export function createBackgroundMusic(
  initialTracks: readonly string[] = [],
  targetVolume = AUDIO_CONFIG.defaultVolume,
  onTrackChange?: (index: number) => void
): BackgroundMusicController {
  let tracks = [...initialTracks];
  let trackIndex = 0;
  let wantPlaying = false;
  let disposed = false;
  let fadeTimer: ReturnType<typeof setInterval> | null = null;
  let volumeMultiplier = 1;

  const baseTarget = Math.min(1, Math.max(0, targetVolume));
  const getEffectiveTarget = () =>
    Math.min(1, Math.max(0, baseTarget * volumeMultiplier));
  const audio = typeof Audio !== 'undefined' ? new Audio() : null;

  // Web Audio API GainNode enables real volume ducking on iOS Safari & mobile WebViews
  // where HTMLAudioElement.volume is read-only (fixed at 1.0).
  let audioCtx: AudioContext | null = null;
  let sourceNode: MediaElementAudioSourceNode | null = null;
  let gainNode: GainNode | null = null;
  let usingWebAudioGain = false;

  if (audio) {
    audio.crossOrigin = 'anonymous';
    audio.preload = 'auto';
    audio.volume = 0;
    audio.setAttribute('playsinline', '');
    audio.loop = tracks.length <= 1;
    if (tracks.length > 0) {
      audio.src = tracks[0];
    }
  }

  function ensureAudioGraph(): void {
    if (usingWebAudioGain || !audio || typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      audioCtx = new AudioCtx();
      sourceNode = audioCtx.createMediaElementSource(audio);
      gainNode = audioCtx.createGain();
      gainNode.gain.value = getEffectiveTarget();
      sourceNode.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      audio.volume = 1;
      usingWebAudioGain = true;
    } catch {
      usingWebAudioGain = false;
    }
  }

  function resumeAudioCtx(): void {
    if (audioCtx && audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
  }

  function syncLoopFlag(): void {
    if (!audio) return;
    const shouldLoopSingle = tracks.length <= 1;
    audio.loop = shouldLoopSingle;
    if (shouldLoopSingle) {
      audio.setAttribute('loop', '');
    } else {
      audio.removeAttribute('loop');
    }
  }

  function clearFade(): void {
    if (fadeTimer !== null) {
      clearInterval(fadeTimer);
      fadeTimer = null;
    }
  }

  function fadeToVolume(destVolume: number, durationMs: number): void {
    if (!audio || disposed) return;
    clearFade();
    const clampedDest = Math.min(1, Math.max(0, destVolume));

    if (usingWebAudioGain && gainNode && audioCtx) {
      resumeAudioCtx();
      const now = audioCtx.currentTime;
      const currentGain = Number.isFinite(gainNode.gain.value)
        ? gainNode.gain.value
        : clampedDest;
      gainNode.gain.cancelScheduledValues(now);
      gainNode.gain.setValueAtTime(currentGain, now);
      gainNode.gain.linearRampToValueAtTime(
        clampedDest,
        now + Math.max(0.02, durationMs / 1000)
      );
      return;
    }

    const startVolume = audio.volume;
    const stepMs = 40;
    const totalSteps = Math.max(1, Math.round(durationMs / stepMs));
    let step = 0;

    fadeTimer = setInterval(() => {
      if (disposed || !wantPlaying || audio.paused) {
        clearFade();
        return;
      }
      step += 1;
      const progress = Math.min(1, step / totalSteps);
      audio.volume = startVolume + (clampedDest - startVolume) * progress;
      if (progress >= 1) {
        clearFade();
      }
    }, stepMs);
  }

  function startFadeIn(): void {
    if (!audio || disposed) return;
    const effective = getEffectiveTarget();
    if (usingWebAudioGain && gainNode && audioCtx) {
      resumeAudioCtx();
      const now = audioCtx.currentTime;
      gainNode.gain.cancelScheduledValues(now);
      gainNode.gain.setValueAtTime(Math.min(0.02, effective), now);
      gainNode.gain.linearRampToValueAtTime(
        effective,
        now + Math.max(0.05, AUDIO_CONFIG.fadeInDurationMs / 1000)
      );
      return;
    }
    audio.volume = Math.min(0.02, effective);
    fadeToVolume(effective, AUDIO_CONFIG.fadeInDurationMs);
  }

  function setVolumeMultiplier(multiplier: number): void {
    volumeMultiplier = Math.min(1, Math.max(0, multiplier));
    if (!audio || disposed) return;
    if (usingWebAudioGain && gainNode && audioCtx) {
      resumeAudioCtx();
      fadeToVolume(getEffectiveTarget(), 260);
      return;
    }
    if (wantPlaying && !audio.paused) {
      fadeToVolume(getEffectiveTarget(), 260);
    }
  }

  function safeResetTime(): void {
    if (!audio) return;
    try {
      audio.currentTime = 0;
    } catch {
      // Ignore seek errors before media metadata is ready
    }
  }

  async function replaySingleTrack(): Promise<boolean> {
    if (disposed || !audio || !wantPlaying || tracks.length === 0) return false;
    syncLoopFlag();
    safeResetTime();
    if (audio.readyState < 2) {
      audio.load();
    }
    try {
      ensureAudioGraph();
      resumeAudioCtx();
      if (usingWebAudioGain && gainNode && audioCtx) {
        const now = audioCtx.currentTime;
        gainNode.gain.cancelScheduledValues(now);
        gainNode.gain.setValueAtTime(getEffectiveTarget(), now);
      } else {
        audio.volume = getEffectiveTarget();
      }
      await audio.play();
      if (disposed || !wantPlaying) {
        audio.pause();
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  function handleEnded(): void {
    if (disposed || !audio || !wantPlaying || tracks.length === 0) return;
    // Guaranteed single-track replay fallback (handles mobile/WebView browsers where
    // native audio.loop can still fire 'ended' on remote MP3/M4A URLs)
    if (tracks.length === 1) {
      void replaySingleTrack();
      return;
    }
    trackIndex = (trackIndex + 1) % tracks.length;
    onTrackChange?.(trackIndex);
    audio.src = tracks[trackIndex];
    safeResetTime();
    void play();
  }

  if (audio) {
    audio.addEventListener('ended', handleEnded);
  }

  async function play(): Promise<boolean> {
    if (disposed || !audio) return false;
    wantPlaying = true;
    if (tracks.length === 0) return false;

    syncLoopFlag();
    const targetTrack = tracks[trackIndex] ?? tracks[0];
    if (!audio.getAttribute('src')) {
      audio.src = targetTrack;
    }

    ensureAudioGraph();
    resumeAudioCtx();

    try {
      await audio.play();
      if (disposed || !wantPlaying) {
        audio.pause();
        return false;
      }
      startFadeIn();
      return true;
    } catch {
      wantPlaying = false;
      clearFade();
      return false;
    }
  }

  async function setTracks(nextTracks: readonly string[]): Promise<boolean> {
    if (disposed || !audio) return false;

    const prevUrl = tracks[trackIndex];
    tracks = [...nextTracks];

    if (tracks.length === 0) {
      clearFade();
      if (!audio.paused) audio.pause();
      audio.removeAttribute('src');
      audio.load();
      syncLoopFlag();
      trackIndex = 0;
      onTrackChange?.(0);
      return false;
    }

    syncLoopFlag();

    let srcChanged = false;
    const keptIdx = prevUrl ? tracks.indexOf(prevUrl) : -1;
    if (keptIdx !== -1) {
      trackIndex = keptIdx;
      onTrackChange?.(trackIndex);
    } else {
      trackIndex = 0;
      onTrackChange?.(0);
      clearFade();
      audio.src = tracks[0];
      safeResetTime();
      audio.load();
      srcChanged = true;
    }

    if (wantPlaying && (srcChanged || audio.paused)) {
      return play();
    }

    return Boolean(!disposed && wantPlaying && !audio.paused);
  }

  async function nextTrack(): Promise<boolean> {
    if (disposed || !audio || tracks.length === 0) return false;
    syncLoopFlag();
    if (tracks.length > 1) {
      trackIndex = (trackIndex + 1) % tracks.length;
      onTrackChange?.(trackIndex);
      audio.src = tracks[trackIndex];
    } else if (!audio.getAttribute('src')) {
      audio.src = tracks[0];
    }
    safeResetTime();
    return play();
  }

  function pause(): void {
    wantPlaying = false;
    clearFade();
    if (audio && !audio.paused) {
      audio.pause();
    }
  }

  function dispose(): void {
    disposed = true;
    wantPlaying = false;
    clearFade();
    if (sourceNode) {
      try {
        sourceNode.disconnect();
      } catch {
        // ignore disconnect errors
      }
      sourceNode = null;
    }
    if (gainNode) {
      try {
        gainNode.disconnect();
      } catch {
        // ignore disconnect errors
      }
      gainNode = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    usingWebAudioGain = false;
    if (!audio) return;
    audio.removeEventListener('ended', handleEnded);
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }

  return {
    isPlaying: () => Boolean(audio && !disposed && wantPlaying && !audio.paused),
    getTrackIndex: () => trackIndex,
    getTrackCount: () => tracks.length,
    setTracks,
    setVolumeMultiplier,
    play,
    nextTrack,
    pause,
    dispose,
  };
}
