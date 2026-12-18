export const AUDIO_TRACKS_ENDPOINT = '/api/audio-tracks';

export const SOUND_ENTRY_OVERLAY = {
  badge: '✨ Merry Christmas ✨',
  title: 'Chạm vào màn hình để mở không gian Giáng Sinh',
  subtitle: 'Âm nhạc Noel sẽ tự động phát để trải nghiệm trọn vẹn hơn',
  cta: '🎵 Chạm bất kỳ đâu để bắt đầu',
} as const;

export interface BackgroundMusicController {
  isPlaying: () => boolean;
  getTrackIndex: () => number;
  getTrackCount: () => number;
  setTracks: (nextTracks: readonly string[]) => Promise<boolean>;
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
  targetVolume = 0.42,
  onTrackChange?: (index: number) => void
): BackgroundMusicController {
  let tracks = [...initialTracks];
  let trackIndex = 0;
  let wantPlaying = false;
  let disposed = false;
  let fadeTimer: ReturnType<typeof setInterval> | null = null;

  const clampedTarget = Math.min(1, Math.max(0, targetVolume));
  const audio = typeof Audio !== 'undefined' ? new Audio() : null;

  if (audio) {
    audio.preload = 'auto';
    audio.volume = 0;
    audio.loop = tracks.length <= 1;
    if (tracks.length > 0) {
      audio.src = tracks[0];
    }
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
    if (disposed || !audio || !wantPlaying || tracks.length <= 1) return;
    trackIndex = (trackIndex + 1) % tracks.length;
    onTrackChange?.(trackIndex);
    audio.src = tracks[trackIndex];
    audio.currentTime = 0;
    void play();
  }

  if (audio) {
    audio.addEventListener('ended', handleEnded);
  }

  async function play(): Promise<boolean> {
    if (disposed || !audio) return false;
    wantPlaying = true;
    if (tracks.length === 0) return false;

    const targetTrack = tracks[trackIndex] ?? tracks[0];
    if (!audio.getAttribute('src')) {
      audio.src = targetTrack;
    }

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
      trackIndex = 0;
      onTrackChange?.(0);
      return false;
    }

    audio.loop = tracks.length <= 1;

    const keptIdx = prevUrl ? tracks.indexOf(prevUrl) : -1;
    if (keptIdx !== -1) {
      trackIndex = keptIdx;
      onTrackChange?.(trackIndex);
    } else {
      trackIndex = 0;
      onTrackChange?.(0);
      audio.src = tracks[0];
      audio.currentTime = 0;
    }

    if (wantPlaying && audio.paused) {
      return play();
    }

    return Boolean(!disposed && wantPlaying && !audio.paused);
  }

  async function nextTrack(): Promise<boolean> {
    if (disposed || !audio || tracks.length === 0) return false;
    if (tracks.length > 1) {
      trackIndex = (trackIndex + 1) % tracks.length;
      onTrackChange?.(trackIndex);
      audio.src = tracks[trackIndex];
    } else if (!audio.getAttribute('src')) {
      audio.src = tracks[0];
    }
    audio.currentTime = 0;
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
    play,
    nextTrack,
    pause,
    dispose,
  };
}
