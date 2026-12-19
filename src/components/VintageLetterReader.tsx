'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { VINTAGE_LETTER_CONFIG } from '../config/constants';
import {
  COUPLE_EXPERIENCE_LABELS,
  VINTAGE_LETTER_LABELS,
} from '../config/labelConst';

interface VintageLetterPaperProps {
  wishId: string;
  authorName: string;
  recipientName: string | null;
  message: string;
  dateLabel: string;
  accentColor: string;
  accentGlow: string;
  voiceUrl?: string | null;
  onVoicePlayStateChange?: (playing: boolean) => void;
  onWritingCompleteChange?: (done: boolean, meta?: { skipped: boolean }) => void;
}

interface QuillSparkle {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
}

function CornerFiligreeSvg({ className }: { className: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5 59V20C5 11.5 11.5 5 20 5H59"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.78"
      />
      <path
        d="M11 46V22C11 15.8 15.8 11 22 11H46"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.52"
      />
      <path
        d="M13 13C19 13 21 19 16 23C12 26 9 22 12 18.5M13 13C13 19 19 21 23 16C26 12 22 9 18.5 12"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <circle cx="9.5" cy="9.5" r="2.1" fill="currentColor" opacity="0.85" />
      <circle cx="30" cy="7.5" r="1.2" fill="currentColor" opacity="0.6" />
      <circle cx="7.5" cy="30" r="1.2" fill="currentColor" opacity="0.6" />
    </svg>
  );
}

/**
 * High-detail antique 18th-century European feather quill with split gold nib,
 * engraved Victorian brass ferrule, and notched ivory-and-gold-tipped plume.
 * Coordinate system: nib tip sits exactly at (4, 156) inside viewBox 0 0 160 160.
 */
function AntiqueQuillSvg() {
  return (
    <svg
      className="antique-quill-svg"
      viewBox="0 0 160 160"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="quillFeatherMain" x1="38" y1="115" x2="148" y2="10" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#efe2c2" />
          <stop offset="35%" stopColor="#fffaf0" />
          <stop offset="72%" stopColor="#f3dfb4" />
          <stop offset="92%" stopColor="#d8a26d" />
          <stop offset="100%" stopColor="#9f483d" />
        </linearGradient>
        <linearGradient id="quillFeatherShadow" x1="55" y1="108" x2="150" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#cdb282" />
          <stop offset="48%" stopColor="#e8d4ad" />
          <stop offset="85%" stopColor="#c48a5b" />
          <stop offset="100%" stopColor="#7a2c2b" />
        </linearGradient>
        <linearGradient id="quillShaft" x1="22" y1="138" x2="144" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#c9973e" />
          <stop offset="22%" stopColor="#f8e3a1" />
          <stop offset="60%" stopColor="#fff5dc" />
          <stop offset="100%" stopColor="#d9b984" />
        </linearGradient>
        <linearGradient id="quillBrass" x1="16" y1="142" x2="54" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7d4f16" />
          <stop offset="28%" stopColor="#e8bd63" />
          <stop offset="52%" stopColor="#fff0ba" />
          <stop offset="78%" stopColor="#b98229" />
          <stop offset="100%" stopColor="#5c360c" />
        </linearGradient>
        <linearGradient id="quillGoldNib" x1="4" y1="156" x2="29" y2="131" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#26140c" />
          <stop offset="14%" stopColor="#8a5a19" />
          <stop offset="46%" stopColor="#f4cb69" />
          <stop offset="74%" stopColor="#fff2c2" />
          <stop offset="100%" stopColor="#b57d24" />
        </linearGradient>
      </defs>

      {/* Upper feather vane with authentic natural barbs & notches */}
      <path
        d="M52 103
           C46 86, 51 64, 65 47
           L69 52 L73 40
           C86 25, 107 14, 127 9
           L124 16 L134 10
           C143 8, 150 9, 154 11
           C148 20, 141 30, 132 39
           C112 60, 82 86, 56 107 Z"
        fill="url(#quillFeatherMain)"
        stroke="#b58d52"
        strokeWidth="0.85"
      />

      {/* Lower feather vane (richer warm shadow side) */}
      <path
        d="M56 107
           C76 111, 98 103, 114 88
           L109 84 L120 81
           C133 69, 143 52, 149 34
           L143 34 L151 25
           C154 19, 155 14, 154 11
           C141 25, 102 68, 56 107 Z"
        fill="url(#quillFeatherShadow)"
        stroke="#9b6f3b"
        strokeWidth="0.85"
      />

      {/* Delicate feather barb lines on upper & lower vanes */}
      <g stroke="#a37a43" strokeWidth="0.65" strokeLinecap="round" opacity="0.52">
        <path d="M64 96 C62 82, 66 68, 74 56" />
        <path d="M74 87 C72 72, 78 55, 89 40" />
        <path d="M85 77 C85 61, 92 45, 105 29" />
        <path d="M97 66 C99 51, 108 36, 121 22" />
        <path d="M111 53 C115 41, 124 29, 136 18" />
        <path d="M70 95 C83 98, 96 95, 107 87" />
        <path d="M83 84 C96 86, 109 81, 121 71" />
        <path d="M96 71 C109 71, 122 64, 132 52" />
        <path d="M110 57 C121 55, 132 47, 141 35" />
      </g>

      {/* Luminous feather quill spine (rachis) */}
      <path
        d="M44 116 C69 91, 110 52, 151 13"
        stroke="url(#quillShaft)"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M45 115 C70 90, 111 51, 150 14"
        stroke="#ffffff"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.72"
      />

      {/* Ornate Victorian engraved brass ferrule / grip collar */}
      <path
        d="M24 130 L45 109 C49 107, 54 111, 51 115 L30 136 C27 137, 23 133, 24 130 Z"
        fill="url(#quillBrass)"
        stroke="#57320d"
        strokeWidth="1"
      />
      {/* Embossed collar rings */}
      <path d="M41 112 L48 119" stroke="#fff0be" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M36 117 L43 124" stroke="#6c4011" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M29 124 L36 131" stroke="#fff0be" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="38.5" cy="121.5" r="1.4" fill="#fff2c6" />

      {/* Split antique gold calligraphy nib (tip anchored at x=4, y=156) */}
      <path
        d="M25 130
           C18 134, 10 144, 4 156
           C16 150, 26 142, 30 135
           Z"
        fill="url(#quillGoldNib)"
        stroke="#5b340d"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      {/* Nib central slit & breather heart hole */}
      <path d="M4.6 155.4 L17.5 142.5" stroke="#2a1308" strokeWidth="1.05" strokeLinecap="round" />
      <circle cx="18.6" cy="141.4" r="1.65" fill="#2a1308" />
      {/* Tiny glistening drop of dark sepia ink at nib tip */}
      <circle cx="4.5" cy="155.5" r="1.8" fill="#2b1409" />
      <circle cx="5.2" cy="154.6" r="0.6" fill="#ffdf9b" opacity="0.85" />
    </svg>
  );
}

export default function VintageLetterPaper({
  wishId,
  authorName,
  recipientName,
  message,
  dateLabel,
  accentColor,
  accentGlow,
  voiceUrl,
  onVoicePlayStateChange,
  onWritingCompleteChange,
}: VintageLetterPaperProps) {
  const salutation = recipientName
    ? VINTAGE_LETTER_LABELS.salutationWithRecipient(recipientName)
    : VINTAGE_LETTER_LABELS.salutationDefault;
  const signaturePrefix = VINTAGE_LETTER_LABELS.signaturePrefix;

  const chars = useMemo(() => Array.from(message), [message]);
  const [visibleCount, setVisibleCount] = useState(0);
  const [replayNonce, setReplayNonce] = useState(0);
  const [sparkles, setSparkles] = useState<QuillSparkle[]>([]);

  // Voice message inline player state
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [voiceTime, setVoiceTime] = useState(0);
  const [voiceDuration, setVoiceDuration] = useState(0);

  const paperRef = useRef<HTMLDivElement | null>(null);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const caretRef = useRef<HTMLSpanElement | null>(null);
  const signatureAnchorRef = useRef<HTMLSpanElement | null>(null);
  const quillElRef = useRef<HTMLDivElement | null>(null);
  const shadowElRef = useRef<HTMLDivElement | null>(null);

  const userScrolledRef = useRef(false);
  const skippedRef = useRef(false);
  const isWriting = visibleCount < chars.length;
  const isWritingRef = useRef(isWriting);
  isWritingRef.current = isWriting;

  useEffect(() => {
    onWritingCompleteChange?.(!isWriting && chars.length > 0, {
      skipped: skippedRef.current,
    });
  }, [isWriting, chars.length, onWritingCompleteChange]);

  // Ensure BGM ducking always resets on unmount or wish switch
  useEffect(() => {
    return () => {
      if (voiceAudioRef.current) {
        voiceAudioRef.current.pause();
      }
      onVoicePlayStateChange?.(false);
    };
  }, [wishId, onVoicePlayStateChange]);

  function toggleVoicePlayback(): void {
    const audio = voiceAudioRef.current;
    if (!audio) return;
    if (voicePlaying) {
      audio.pause();
      onVoicePlayStateChange?.(false);
    } else {
      // Duck BGM synchronously inside the tap gesture so iOS Safari / mobile WebViews
      // resume AudioContext & lower BGM immediately before voice audio starts
      onVoicePlayStateChange?.(true);
      void audio.play().catch(() => {
        setVoicePlaying(false);
        onVoicePlayStateChange?.(false);
      });
    }
  }

  function formatAudioTime(sec: number): string {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  // Reset typing animation cleanly when switching wishes or clicking Replay
  useEffect(() => {
    skippedRef.current = false;
    setVisibleCount(0);
    setSparkles([]);
    userScrolledRef.current = false;
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTop = 0;
    }
  }, [wishId, message, replayNonce]);

  // Adaptive character-by-character poetic typing cadence with natural punctuation pauses
  useEffect(() => {
    if (visibleCount >= chars.length) return;

    const totalLen = chars.length;
    const baseDelay =
      totalLen > 900
        ? VINTAGE_LETTER_CONFIG.baseDelayVeryLongMs
        : totalLen > 400
        ? VINTAGE_LETTER_CONFIG.baseDelayLongMs
        : totalLen > 160
        ? VINTAGE_LETTER_CONFIG.baseDelayMediumMs
        : VINTAGE_LETTER_CONFIG.baseDelayShortMs;

    const prevChar = visibleCount > 0 ? chars[visibleCount - 1] : '';
    let delay: number =
      visibleCount === 0 ? VINTAGE_LETTER_CONFIG.initialDelayMs : baseDelay;
    if (prevChar === '\n') delay = baseDelay * 5.2;
    else if ('.!?…'.includes(prevChar)) delay = baseDelay * 4.2;
    else if (',;:'.includes(prevChar)) delay = baseDelay * 2.4;
    else if (prevChar === ' ') delay = Math.max(10, baseDelay * 0.65);

    const timer = window.setTimeout(() => {
      // For very long letters, reveal 2 chars per tick for silky pacing
      const step =
        totalLen > VINTAGE_LETTER_CONFIG.fastStepThresholdChars &&
        visibleCount > 40
          ? 2
          : 1;
      setVisibleCount((prev) => Math.min(chars.length, prev + step));
    }, delay);

    return () => window.clearTimeout(timer);
  }, [visibleCount, chars]);

  // Auto-scroll parchment smoothly while the quill writes downward on long letters
  useEffect(() => {
    if (!isWriting || userScrolledRef.current) return;
    const scrollEl = scrollAreaRef.current;
    const caretEl = caretRef.current;
    if (!scrollEl || !caretEl) return;

    const scrollRect = scrollEl.getBoundingClientRect();
    const caretRect = caretEl.getBoundingClientRect();
    const distFromBottom = scrollRect.bottom - caretRect.bottom;
    if (distFromBottom < 48) {
      scrollEl.scrollTop += 48 - distFromBottom + 10;
    }
  }, [visibleCount, isWriting]);

  // Subtle golden ink sparkles drifting off the nib every ~6 characters
  const sparkleIdRef = useRef(0);
  useEffect(() => {
    if (
      !isWriting ||
      visibleCount === 0 ||
      visibleCount % VINTAGE_LETTER_CONFIG.sparkleEveryChars !== 0
    ) {
      return;
    }
    const paperEl = paperRef.current;
    const caretEl = caretRef.current;
    if (!paperEl || !caretEl) return;

    const pRect = paperEl.getBoundingClientRect();
    const cRect = caretEl.getBoundingClientRect();
    const x = cRect.left - pRect.left;
    const y = cRect.bottom - pRect.top - 4;
    if (y < 0 || y > pRect.height) return;

    const id = ++sparkleIdRef.current;
    const dx = (Math.random() - 0.5) * 26;
    const dy = -12 - Math.random() * 18;
    setSparkles((prev) => [...prev.slice(-7), { id, x, y, dx, dy }]);
  }, [visibleCount, isWriting]);

  // 60fps floating mid-air quill tracker with line-return lift arc & handwriting motion
  useEffect(() => {
    let rafId = 0;
    let initialized = false;
    let curX = 60;
    let curY = 120;
    let prevTargetX = 60;
    let prevTargetY = 120;
    let liftArc = 1; // 0 = touching paper, 1 = floating in mid-air
    let lastTs = 0;

    function tick(ts: number): void {
      if (!lastTs) lastTs = ts;
      const dt = Math.min((ts - lastTs) / 1000, 0.05);
      lastTs = ts;
      const t = ts / 1000;

      const paperEl = paperRef.current;
      const quillEl = quillElRef.current;
      const shadowEl = shadowElRef.current;

      if (paperEl && quillEl && shadowEl) {
        const pRect = paperEl.getBoundingClientRect();
        const writing = isWritingRef.current;
        const anchorEl = writing
          ? caretRef.current
          : signatureAnchorRef.current ?? caretRef.current;

        let targetX = pRect.width - 54;
        let targetY = pRect.height - 44;

        if (anchorEl) {
          const aRect = anchorEl.getBoundingClientRect();
          targetX = aRect.left - pRect.left + (writing ? 1 : 18);
          targetY = aRect.bottom - pRect.top - (writing ? 5 : 10);
        }

        // Clamp within paper frame cleanly
        targetX = Math.max(18, Math.min(pRect.width - 14, targetX));
        targetY = Math.max(46, Math.min(pRect.height - 20, targetY));

        if (!initialized) {
          initialized = true;
          curX = targetX + 34;
          curY = targetY - 46;
          prevTargetX = targetX;
          prevTargetY = targetY;
        }

        // Detect line wrap (carriage return) to lift the quill gracefully through mid-air
        const jumpDist = Math.hypot(targetX - prevTargetX, targetY - prevTargetY);
        if (writing && jumpDist > 42) {
          liftArc = 1;
        }
        prevTargetX = targetX;
        prevTargetY = targetY;

        const targetLift = writing ? 0 : 1;
        const liftSpeed = writing ? 8.5 : 3.2;
        liftArc += (targetLift - liftArc) * Math.min(1, dt * liftSpeed);

        const followSpeed = writing ? 22 : 5.5;
        curX += (targetX - curX) * Math.min(1, dt * followSpeed);
        curY += (targetY - curY) * Math.min(1, dt * followSpeed);

        // Organic floating + calligraphy stroke motion
        const strokeX = writing
          ? Math.sin(t * 28) * 2.1 * (1 - liftArc)
          : Math.sin(t * 1.4) * 3.5;
        const strokeY = writing
          ? Math.cos(t * 22) * 1.7 * (1 - liftArc) - liftArc * 26
          : -18 - Math.sin(t * 2.2) * 6.5;

        const tiltDeg = writing
          ? -3 + Math.sin(t * 17) * 4.5 + liftArc * 10
          : 6 + Math.sin(t * 1.7) * 3.8;

        const nibX = curX + strokeX;
        const nibY = curY + strokeY;

        // Place exact SVG nib tip (4px from left, 4px from bottom of 136px SVG) on (nibX, nibY)
        quillEl.style.transform = `translate3d(${(nibX - 3.5).toFixed(1)}px, ${(nibY - 132.5).toFixed(1)}px, 0) rotate(${tiltDeg.toFixed(2)}deg)`;

        // Ground shadow directly beneath the quill on the parchment expands as pen lifts
        const shadowScale = 0.72 + liftArc * 0.55;
        const shadowOpacity = writing ? 0.34 - liftArc * 0.14 : 0.18;
        const shadowOffsetX = 12 + liftArc * 14;
        const shadowOffsetY = 2 + liftArc * 10;
        shadowEl.style.transform = `translate3d(${(curX + shadowOffsetX).toFixed(1)}px, ${(curY + shadowOffsetY).toFixed(1)}px, 0) scale(${shadowScale.toFixed(2)})`;
        shadowEl.style.opacity = shadowOpacity.toFixed(2);
      }

      rafId = requestAnimationFrame(tick);
    }

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [wishId, replayNonce]);

  const revealedText = useMemo(
    () => chars.slice(0, visibleCount).join(''),
    [chars, visibleCount]
  );

  function handleRevealAll(): void {
    if (isWriting) {
      skippedRef.current = true;
      setVisibleCount(chars.length);
    }
  }

  function handleReplay(): void {
    setReplayNonce((n) => n + 1);
  }

  return (
    <div
      ref={paperRef}
      className={`parchment-sheet ${isWriting ? 'is-writing' : 'is-complete'}`}
      onClick={handleRevealAll}
      title={isWriting ? VINTAGE_LETTER_LABELS.revealAllTooltip : undefined}
    >
      {/* Subtle vintage paper grain & antique inner border */}
      <div className="parchment-grain" aria-hidden="true" />
      <div className="parchment-inner-border" aria-hidden="true" />

      {/* Four baroque European corner filigree ornaments */}
      <CornerFiligreeSvg className="parchment-filigree filigree-tl" />
      <CornerFiligreeSvg className="parchment-filigree filigree-tr" />
      <CornerFiligreeSvg className="parchment-filigree filigree-bl" />
      <CornerFiligreeSvg className="parchment-filigree filigree-br" />

      {/* Header row with embossed crimson wax seal & romantic date */}
      <div className="letter-top-meta">
        <div
          className="letter-wax-seal"
          style={{
            boxShadow: `0 4px 12px rgba(72, 12, 18, 0.45), 0 0 18px ${accentGlow}44`,
          }}
          aria-hidden="true"
        >
          <span className="letter-wax-seal-ring" />
          <span className="letter-wax-seal-glyph" style={{ color: accentColor }}>
            ✦
          </span>
        </div>

        <div className="letter-top-right">
          {dateLabel && (
            <span className="letter-date-script">
              {VINTAGE_LETTER_LABELS.datePrefix} • {dateLabel}
            </span>
          )}
          <div className="letter-speed-controls" onClick={(e) => e.stopPropagation()}>
            {isWriting ? (
              <button
                type="button"
                className="letter-mini-btn"
                onClick={handleRevealAll}
              >
                {VINTAGE_LETTER_LABELS.revealAllBtn}
              </button>
            ) : (
              <button
                type="button"
                className="letter-mini-btn"
                onClick={handleReplay}
              >
                {VINTAGE_LETTER_LABELS.replayBtn}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Optional Vintage Voice Message Player (ducks BGM automatically while playing) */}
      {voiceUrl && (
        <div
          className={`letter-voice-strip ${voicePlaying ? 'is-playing' : ''}`}
          role="button"
          tabIndex={0}
          aria-label={
            voicePlaying
              ? 'Tạm dừng lời nhắn giọng nói'
              : 'Phát lời nhắn giọng nói'
          }
          onClick={(e) => {
            e.stopPropagation();
            toggleVoicePlayback();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              toggleVoicePlayback();
            }
          }}
        >
          <audio
            ref={voiceAudioRef}
            src={voiceUrl}
            preload="metadata"
            playsInline
            onPlay={() => {
              setVoicePlaying(true);
              onVoicePlayStateChange?.(true);
            }}
            onPause={() => {
              setVoicePlaying(false);
              onVoicePlayStateChange?.(false);
            }}
            onEnded={() => {
              setVoicePlaying(false);
              setVoiceTime(0);
              onVoicePlayStateChange?.(false);
            }}
            onLoadedMetadata={(e) => {
              const dur = e.currentTarget.duration;
              if (Number.isFinite(dur)) setVoiceDuration(dur);
            }}
            onTimeUpdate={(e) => {
              setVoiceTime(e.currentTarget.currentTime);
            }}
          />
          <button
            type="button"
            className="letter-voice-play-btn"
            aria-label={voicePlaying ? 'Tạm dừng lời nhắn giọng nói' : 'Phát lời nhắn giọng nói'}
            onClick={(e) => {
              e.stopPropagation();
              toggleVoicePlayback();
            }}
          >
            {voicePlaying ? '⏸' : '▶'}
          </button>
          <div className="letter-voice-meta">
            <span className="letter-voice-title">
              {COUPLE_EXPERIENCE_LABELS.voicePlayerTitle(authorName)}
            </span>
            <div className="letter-voice-progress-row">
              <div className="letter-voice-bar">
                <div
                  className="letter-voice-bar-fill"
                  style={{
                    width: `${
                      voiceDuration > 0
                        ? Math.min(100, (voiceTime / voiceDuration) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
              <span className="letter-voice-time">
                {formatAudioTime(voiceTime)}
                {voiceDuration > 0 ? ` / ${formatAudioTime(voiceDuration)}` : ''}
              </span>
            </div>
          </div>
          <div className="letter-voice-waves" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
        </div>
      )}

      {/* Scrollable antique ruled paper writing stage */}
      <div
        ref={scrollAreaRef}
        className="letter-scroll-stage"
        onWheel={() => {
          if (isWriting) userScrolledRef.current = true;
        }}
        onTouchMove={() => {
          if (isWriting) userScrolledRef.current = true;
        }}
      >
        <p className="letter-salutation">{salutation}</p>

        <div className="letter-body-ruled">
          <p className="letter-body-text">
            {revealedText}
            <span ref={caretRef} className="letter-ink-caret" aria-hidden="true" />
          </p>
        </div>

        <div className={`letter-signature-block ${!isWriting ? 'is-visible' : ''}`}>
          <span className="letter-signature-prefix">{signaturePrefix}</span>
          <span className="letter-signature-name">
            {authorName}
            <span
              ref={signatureAnchorRef}
              className="letter-signature-anchor"
              aria-hidden="true"
            />
          </span>
          <svg
            className="letter-signature-flourish"
            viewBox="0 0 140 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M4 10 C34 4, 72 3, 108 8 C122 10, 132 7, 136 4"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>

      {/* Floating mid-air antique European quill + soft shadow + golden ink motes */}
      <div className="floating-quill-layer" aria-hidden="true">
        {sparkles.map((sp) => (
          <span
            key={sp.id}
            className="quill-ink-sparkle"
            style={
              {
                left: `${sp.x}px`,
                top: `${sp.y}px`,
                '--sp-dx': `${sp.dx.toFixed(1)}px`,
                '--sp-dy': `${sp.dy.toFixed(1)}px`,
                color: accentColor,
              } as React.CSSProperties
            }
          >
            ✦
          </span>
        ))}
        <div ref={shadowElRef} className="floating-quill-shadow" />
        <div ref={quillElRef} className="floating-quill-pen">
          <AntiqueQuillSvg />
        </div>
      </div>
    </div>
  );
}
