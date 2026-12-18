export const BACKGROUND_TRACKS = ['/audio/sound1.m4a'] as const;

export interface BackgroundMusicController {
  isPlaying: () => boolean;
  play: () => Promise<boolean>;
  pause: () => void;
  dispose: () => void;
}

/**
 * Looping background music player with smooth volume fade-in and autoplay-safe
 * state handling across single or multi-track playlists.
 */
export function createBackgroundMusic(
  tracks: readonly string[] = BACKGROUND_TRACKS,
  targetVolume = 0.42
): BackgroundMusicController {
  let trackIndex = 0;
  let wantPlaying = false;
  let disposed = false;
  let fadeTimer: ReturnType<typeof setInterval> | null = null;

  const clampedTarget = Math.min(1, Math.max(0, targetVolume));
  const audio = tracks.length > 0 ? new Audio(tracks[0]) : null;

  if (audio) {
    audio.preload = 'auto';
    audio.loop = tracks.length <= 1;
    audio.volume = 0;
  }

  function clearFade(): void {
    if (fadeTimer !== null) {
      clearInterval(fadeTimer);
      fadeTimer = null;
    }
  }

  function startFadeIn(): void {
    if (!audio || disposed) return;
    clearFade();
    const startVolume = Math.min(0.02, clampedTarget);
    audio.volume = startVolume;
    const durationMs = 600;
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
      audio.volume = startVolume + (clampedTarget - startVolume) * progress;
      if (progress >= 1) {
        clearFade();
      }
    }, stepMs);
  }

  function handleEnded(): void {
    if (disposed || !audio || tracks.length <= 1 || !wantPlaying) return;
    trackIndex = (trackIndex + 1) % tracks.length;
    audio.src = tracks[trackIndex];
    audio.currentTime = 0;
    void play();
  }

  if (audio && tracks.length > 1) {
    audio.addEventListener('ended', handleEnded);
  }

  async function play(): Promise<boolean> {
    if (disposed || !audio) return false;
    wantPlaying = true;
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
    if (!audio) return;
    if (tracks.length > 1) {
      audio.removeEventListener('ended', handleEnded);
    }
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }

  return {
    isPlaying: () => Boolean(audio && !disposed && wantPlaying && !audio.paused),
    play,
    pause,
    dispose,
  };
}
