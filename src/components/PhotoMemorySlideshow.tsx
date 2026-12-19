'use client';

import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { COUPLE_MEDIA_CONFIG } from '../config/constants';
import { COMMON_LABELS, COUPLE_EXPERIENCE_LABELS } from '../config/labelConst';
import type { CouplePhotoItem } from '../lib/wishTypes';

interface PhotoMemorySlideshowProps {
  photos: CouplePhotoItem[];
  accentColor: string;
  accentGlow: string;
  anniversaryText?: string | null;
  active?: boolean;
  onReturnToLetter?: () => void;
  onSlideChange?: (currentIndex: number, total: number) => void;
  onAllPhotosPresented?: () => void;
}

const CROSSFADE_MS = 620;

export default function PhotoMemorySlideshow({
  photos,
  accentColor,
  accentGlow,
  anniversaryText,
  active = true,
  onReturnToLetter,
  onSlideChange,
  onAllPhotosPresented,
}: PhotoMemorySlideshowProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [prevPhoto, setPrevPhoto] = useState<CouplePhotoItem | null>(null);
  const [paused, setPaused] = useState(false);
  const [fastMode, setFastMode] = useState(false);
  const [hasCompletedCycle, setHasCompletedCycle] = useState(false);
  const [typedCount, setTypedCount] = useState(0);
  const [holdProgress, setHoldProgress] = useState(0); // 0..1 bar before advancing
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const crossfadeTimerRef = useRef<number | null>(null);
  const captionBoxRef = useRef<HTMLDivElement | null>(null);
  const hasReportedCompleteRef = useRef(false);
  const skipTypingNextSlideRef = useRef(false);

  const safeIndex = photos.length > 0 ? currentIndex % photos.length : 0;
  const activePhoto = photos[safeIndex] ?? null;
  const isLastPhoto = photos.length > 0 && safeIndex === photos.length - 1;

  const captionText = useMemo(() => {
    if (!activePhoto) return '';
    if (activePhoto.caption && activePhoto.caption.trim()) {
      return activePhoto.caption.trim();
    }
    if (
      activePhoto.title &&
      activePhoto.title.trim() &&
      activePhoto.title.trim() !== 'Kỷ niệm Giáng Sinh'
    ) {
      return activePhoto.title.trim();
    }
    return COUPLE_EXPERIENCE_LABELS.slideshowDefaultCaption;
  }, [activePhoto]);

  const hasCustomCaption = Boolean(activePhoto?.caption?.trim());
  const chars = useMemo(() => Array.from(captionText), [captionText]);
  const isTyping = hasCustomCaption && typedCount < chars.length;

  // Reset index cleanly if photos list changes or slideshow enters active phase
  useEffect(() => {
    setCurrentIndex(0);
    setPrevPhoto(null);
    setPaused(false);
    setFastMode(false);
    setHasCompletedCycle(false);
    setTypedCount(0);
    setHoldProgress(0);
    hasReportedCompleteRef.current = false;
    skipTypingNextSlideRef.current = false;
  }, [photos, active]);

  // Notify parent of active slide progress
  useEffect(() => {
    if (!active || photos.length === 0) return;
    onSlideChange?.(safeIndex, photos.length);
  }, [active, safeIndex, photos.length, onSlideChange]);

  // Reset caption typing whenever active slide changes
  useEffect(() => {
    if (!active) {
      setTypedCount(0);
      setHoldProgress(0);
      return;
    }
    const skipTyping = skipTypingNextSlideRef.current;
    skipTypingNextSlideRef.current = false;
    setTypedCount(hasCustomCaption && !skipTyping ? 0 : chars.length);
    setHoldProgress(0);
    if (captionBoxRef.current) {
      captionBoxRef.current.scrollTop = 0;
    }
  }, [active, safeIndex, hasCustomCaption, chars.length]);

  // Keep caption text visible inside fixed-height caption box while typing
  useEffect(() => {
    if (!active || !isTyping || !captionBoxRef.current) return;
    captionBoxRef.current.scrollTop = captionBoxRef.current.scrollHeight;
  }, [active, typedCount, isTyping]);

  useEffect(() => {
    return () => {
      if (crossfadeTimerRef.current !== null) {
        window.clearTimeout(crossfadeTimerRef.current);
      }
    };
  }, []);

  function transitionToIndex(nextIndex: number): void {
    if (photos.length <= 1) return;
    const normalized = (nextIndex + photos.length) % photos.length;
    if (normalized === safeIndex) return;
    setPrevPhoto(activePhoto);
    setCurrentIndex(normalized);
    if (crossfadeTimerRef.current !== null) {
      window.clearTimeout(crossfadeTimerRef.current);
    }
    crossfadeTimerRef.current = window.setTimeout(() => {
      setPrevPhoto(null);
      crossfadeTimerRef.current = null;
    }, CROSSFADE_MS);
  }

  function handleSkipToFinale(): void {
    if (!active || photos.length === 0) return;
    const lastIdx = photos.length - 1;
    setPaused(false);
    if (safeIndex !== lastIdx) {
      skipTypingNextSlideRef.current = true;
      transitionToIndex(lastIdx);
    } else {
      setTypedCount(chars.length);
    }
    if (!hasReportedCompleteRef.current) {
      hasReportedCompleteRef.current = true;
      setHasCompletedCycle(true);
      onAllPhotosPresented?.();
    }
  }

  function handleReplayFromStart(): void {
    if (!active || photos.length === 0) return;
    setPaused(false);
    skipTypingNextSlideRef.current = false;
    if (safeIndex !== 0) {
      transitionToIndex(0);
    } else {
      setTypedCount(hasCustomCaption ? 0 : chars.length);
      setHoldProgress(0);
    }
  }

  // Step 1: Typewriter reveal for the current photo's meaning
  useEffect(() => {
    if (!active || paused || lightboxOpen || !activePhoto || !isTyping) return;

    const prevChar = typedCount > 0 ? chars[typedCount - 1] : '';
    const speedDiv = fastMode ? COUPLE_MEDIA_CONFIG.photoFastSpeedMultiplier : 1;
    const baseDelay = COUPLE_MEDIA_CONFIG.photoCaptionCharDelayMs / speedDiv;
    let delay: number = typedCount === 0 ? (fastMode ? 80 : 320) : baseDelay;
    if (prevChar === '\n') delay = baseDelay * (fastMode ? 2.0 : 4.2);
    else if ('.!?…'.includes(prevChar)) delay = baseDelay * (fastMode ? 1.8 : 3.6);
    else if (',;:'.includes(prevChar)) delay = baseDelay * (fastMode ? 1.4 : 2.1);

    const step = fastMode ? 2 : 1;
    const timer = window.setTimeout(() => {
      setTypedCount((prev) => Math.min(chars.length, prev + step));
    }, Math.max(8, Math.round(delay)));

    return () => window.clearTimeout(timer);
  }, [
    active,
    paused,
    fastMode,
    lightboxOpen,
    activePhoto,
    isTyping,
    typedCount,
    chars,
  ]);

  // Notify parent once the final photo finishes presenting its meaning (triggers fireworks finale!)
  useEffect(() => {
    if (
      !active ||
      !isLastPhoto ||
      isTyping ||
      paused ||
      lightboxOpen ||
      hasReportedCompleteRef.current
    ) {
      return;
    }

    const revealDelayMs = fastMode
      ? 220
      : hasCustomCaption
      ? 650
      : Math.min(2200, COUPLE_MEDIA_CONFIG.photoNoCaptionHoldMs);

    const timer = window.setTimeout(() => {
      if (!hasReportedCompleteRef.current) {
        hasReportedCompleteRef.current = true;
        setHasCompletedCycle(true);
        onAllPhotosPresented?.();
      }
    }, revealDelayMs);

    return () => window.clearTimeout(timer);
  }, [
    active,
    isLastPhoto,
    isTyping,
    paused,
    fastMode,
    lightboxOpen,
    hasCustomCaption,
    onAllPhotosPresented,
  ]);

  // Step 2: Once caption finishes typing, pause briefly so user reads it, then smoothly advance (infinite loop)
  useEffect(() => {
    if (
      !active ||
      paused ||
      lightboxOpen ||
      !activePhoto ||
      isTyping ||
      photos.length <= 1
    ) {
      return;
    }

    const holdDuration = fastMode
      ? hasCustomCaption
        ? COUPLE_MEDIA_CONFIG.photoFastHoldAfterDoneMs
        : COUPLE_MEDIA_CONFIG.photoFastNoCaptionHoldMs
      : hasCustomCaption
      ? COUPLE_MEDIA_CONFIG.photoCaptionHoldAfterDoneMs
      : COUPLE_MEDIA_CONFIG.photoNoCaptionHoldMs;

    let rafId = 0;
    const startTs = performance.now();

    function tick(now: number): void {
      const progress = Math.min(1, (now - startTs) / holdDuration);
      setHoldProgress(progress);
      if (progress >= 1) {
        setPrevPhoto(activePhoto);
        setCurrentIndex((idx) => (idx + 1) % photos.length);
        if (crossfadeTimerRef.current !== null) {
          window.clearTimeout(crossfadeTimerRef.current);
        }
        crossfadeTimerRef.current = window.setTimeout(() => {
          setPrevPhoto(null);
          crossfadeTimerRef.current = null;
        }, CROSSFADE_MS);
        return;
      }
      rafId = requestAnimationFrame(tick);
    }

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    active,
    paused,
    fastMode,
    lightboxOpen,
    activePhoto,
    isTyping,
    hasCustomCaption,
    photos.length,
  ]);

  if (!activePhoto) return null;

  const visibleCaption = hasCustomCaption
    ? chars.slice(0, typedCount).join('')
    : captionText;

  return (
    <div
      className="memory-album-card glass"
      style={
        {
          '--album-accent': accentColor,
          '--album-glow': accentGlow,
        } as CSSProperties
      }
    >
      <div className="memory-album-header">
        <span className="memory-album-label">
          ✨ {COUPLE_EXPERIENCE_LABELS.slideshowHeader}
        </span>
        <div className="memory-header-right">
          {active && (
            <>
              <button
                type="button"
                className={`memory-speed-btn ${fastMode ? 'is-active' : ''}`}
                aria-pressed={fastMode}
                onClick={() => setFastMode((prev) => !prev)}
              >
                {fastMode
                  ? COUPLE_EXPERIENCE_LABELS.slideshowFastOnBtn
                  : COUPLE_EXPERIENCE_LABELS.slideshowFastOffBtn}
              </button>
              {!hasCompletedCycle ? (
                <button
                  type="button"
                  className="memory-speed-btn"
                  onClick={handleSkipToFinale}
                >
                  {COUPLE_EXPERIENCE_LABELS.slideshowSkipAllBtn}
                </button>
              ) : (
                <button
                  type="button"
                  className="memory-speed-btn"
                  onClick={handleReplayFromStart}
                >
                  {COUPLE_EXPERIENCE_LABELS.slideshowReplayAllBtn}
                </button>
              )}
            </>
          )}
          <span className="memory-album-counter">
            {active ? `${safeIndex + 1} / ${photos.length}` : `${photos.length} ảnh`}
          </span>
        </div>
      </div>

      {anniversaryText && (
        <div className="memory-anniversary-ribbon">{anniversaryText}</div>
      )}

      {!active ? (
        <div className="memory-locked-stage">
          {/* Soft atmospheric blurred silhouette of first photo (no spoiler) */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photos[0].url}
            alt=""
            aria-hidden="true"
            className="memory-locked-backdrop"
          />
          <div className="memory-locked-content">
            <div className="memory-locked-emblem" aria-hidden="true">
              🎞️
            </div>
            <h3 className="memory-locked-title">
              {COUPLE_EXPERIENCE_LABELS.albumWaitingTitle(photos.length)}
            </h3>
            <p className="memory-locked-subtitle">
              {COUPLE_EXPERIENCE_LABELS.albumWaitingSubtitle}
            </p>
            <div className="memory-locked-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            {onReturnToLetter && (
              <button
                type="button"
                className="btn glass btn-sm memory-return-letter-btn"
                onClick={onReturnToLetter}
              >
                {COUPLE_EXPERIENCE_LABELS.albumReturnToLetterBtn}
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div
            className="memory-polaroid-frame memory-stage-unveil"
            onClick={() => {
              if (isTyping) {
                setTypedCount(chars.length);
              }
            }}
            title={isTyping ? 'Chạm để hiện trọn dòng ý nghĩa ngay' : undefined}
          >
            <div className="memory-photo-viewport">
              {/* Soft blurred ambient fill behind uncropped contain image */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={`bg-${safeIndex}-${activePhoto.url}`}
                src={activePhoto.url}
                alt=""
                aria-hidden="true"
                className="memory-photo-backdrop"
              />
              {prevPhoto && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  key={`prev-${prevPhoto.url}`}
                  src={prevPhoto.url}
                  alt={prevPhoto.title}
                  className="memory-photo-img is-fading-out"
                />
              )}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={`cur-${safeIndex}-${activePhoto.url}`}
                src={activePhoto.url}
                alt={activePhoto.title}
                className={`memory-photo-img is-active ${paused ? 'is-paused' : ''}`}
              />

              <button
                type="button"
                className="memory-zoom-btn"
                aria-label="Xem lớn tấm ảnh này"
                title="Xem lớn"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxOpen(true);
                }}
              >
                🔍
              </button>
            </div>

            <div className="memory-caption-box" ref={captionBoxRef}>
              <p className="memory-caption-text">
                {visibleCaption}
                {isTyping && (
                  <span className="memory-caption-caret" aria-hidden="true" />
                )}
              </p>
            </div>

            {photos.length > 1 && (
              <div className="memory-progress-track" aria-hidden="true">
                <div
                  className="memory-progress-fill"
                  style={{
                    width: `${
                      isTyping
                        ? Math.round((typedCount / Math.max(1, chars.length)) * 65)
                        : Math.round(65 + holdProgress * 35)
                    }%`,
                  }}
                />
              </div>
            )}
          </div>

          {photos.length > 1 && (
            <div className="memory-album-controls">
              <button
                type="button"
                className="memory-ctrl-btn"
                aria-label="Ảnh trước"
                onClick={() => transitionToIndex(safeIndex - 1)}
              >
                ‹
              </button>

              <button
                type="button"
                className="memory-ctrl-btn memory-ctrl-play"
                onClick={() => setPaused((p) => !p)}
              >
                {paused ? '▶ Chạy tiếp' : '⏸ Tạm dừng'}
              </button>

              <button
                type="button"
                className="memory-ctrl-btn"
                aria-label="Ảnh kế tiếp"
                onClick={() => transitionToIndex(safeIndex + 1)}
              >
                ›
              </button>
            </div>
          )}
        </>
      )}

      {lightboxOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="photo-lightbox-backdrop"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="photo-lightbox-card glass"
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="photo-lightbox-top">
                <span className="photo-lightbox-title">
                  Kỷ niệm #{safeIndex + 1}/{photos.length}
                </span>
                <button
                  type="button"
                  className="modal-close"
                  aria-label={COMMON_LABELS.closeAria}
                  onClick={() => setLightboxOpen(false)}
                >
                  ✕
                </button>
              </div>
              <div className="photo-lightbox-stage">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={activePhoto.url} alt={activePhoto.title} />
              </div>
              {captionText && (
                <div className="photo-lightbox-footer memory-lightbox-caption">
                  <p>{captionText}</p>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
