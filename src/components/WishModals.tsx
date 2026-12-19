'use client';

import {
  type CSSProperties,
  type ChangeEvent,
  type FormEvent,
  type TextareaHTMLAttributes,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import QRCode from 'qrcode';
import DatePicker, { registerLocale } from 'react-datepicker';
import { vi } from 'date-fns/locale/vi';
import {
  type CouplePhotoItem,
  type CoupleRoomSummary,
  STAR_COLOR_LIST,
  STAR_COLOR_SPECS,
  type StarColor,
  WISH_TEXT_LIMITS,
  type WishItem,
} from '../lib/wishTypes';
import {
  ADMIN_UI_CONFIG,
  COUPLE_MEDIA_CONFIG,
  COUPLE_ROOM_CONFIG,
  PHOTO_FRAME_CONFIG,
} from '../config/constants';
import {
  COMMON_LABELS,
  COUPLE_EXPERIENCE_LABELS,
  MODAL_LABELS,
} from '../config/labelConst';
import {
  type CompressedPhotoResult,
  compressImageFile,
} from '../lib/imageCompress';
import {
  hasCompletedTour,
  hasReadWish,
  markTourCompleted,
  markWishRead,
} from '../lib/wishReadProgress';
import VintageLetterPaper from './VintageLetterReader';
import PhotoMemorySlideshow from './PhotoMemorySlideshow';
import OnboardingTour from './OnboardingTour';

export function computeDaysTogether(
  dateStr: string | null | undefined
): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const start = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(start.getTime())) return null;
  const now = new Date();
  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const diffDays = Math.floor(
    (todayMidnight.getTime() - start.getTime()) / 86400000
  );
  if (diffDays < 0) return null;
  return diffDays + 1;
}

function formatVietnameseDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(d);
  } catch {
    return '';
  }
}

function buildShareUrl(path: string): string {
  if (typeof window === 'undefined') return path;
  return `${window.location.origin}${path}`;
}

let busyCursorRefCount = 0;

/**
 * Sets global wait/loading cursor while a modal is submitting or processing.
 */
function useBusyCursor(active: boolean): void {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    busyCursorRefCount += 1;
    document.documentElement.classList.add('is-cursor-busy');
    document.body.classList.add('is-cursor-busy');
    return () => {
      busyCursorRefCount = Math.max(0, busyCursorRefCount - 1);
      if (busyCursorRefCount === 0) {
        document.documentElement.classList.remove('is-cursor-busy');
        document.body.classList.remove('is-cursor-busy');
      }
    };
  }, [active]);
}

function ModalBusyOverlay({ label }: { label: string }) {
  return (
    <div
      className="modal-busy-shield"
      role="status"
      aria-live="polite"
      aria-busy="true"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="modal-busy-pill glass">
        <span className="modal-busy-spinner" aria-hidden="true" />
        <span>{label}</span>
      </div>
    </div>
  );
}

interface AutoGrowTextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  value: string;
}

/**
 * Textarea that automatically grows and shrinks to fit typed or pasted lines
 * without resetting the enclosing modal's scroll position.
 */
function AutoGrowTextarea({
  value,
  className = '',
  ...props
}: AutoGrowTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const syncHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    const scrollParent = el.closest('.modal-body') ?? el.closest('.modal-card');
    const prevScrollTop = scrollParent ? scrollParent.scrollTop : 0;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
    if (scrollParent) {
      scrollParent.scrollTop = prevScrollTop;
    }
  }, []);

  useLayoutEffect(() => {
    syncHeight();
  }, [value, syncHeight]);

  useEffect(() => {
    window.addEventListener('resize', syncHeight);
    return () => window.removeEventListener('resize', syncHeight);
  }, [syncHeight]);

  return (
    <textarea
      ref={textareaRef}
      value={value}
      className={`auto-grow-textarea ${className}`.trim()}
      {...props}
    />
  );
}

registerLocale('vi', vi);

function getDefaultUnlockDate(): Date {
  const d = new Date(
    Date.now() + COUPLE_ROOM_CONFIG.defaultUnlockOffsetHours * 60 * 60 * 1000
  );
  d.setSeconds(0, 0);
  return d;
}

function formatDateDisplay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function toIsoDateOnly(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseIsoDateOnly(dateStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, day] = dateStr.split('-').map(Number);
  const d = new Date(y, m - 1, day);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDateTimeDisplay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

interface UnlockDateTimeModalProps {
  initialValue: Date | null;
  onConfirm: (date: Date) => void;
  onClear: () => void;
  onClose: () => void;
}

function UnlockDateTimeModal({
  initialValue,
  onConfirm,
  onClear,
  onClose,
}: UnlockDateTimeModalProps) {
  const [draft, setDraft] = useState<Date>(() =>
    initialValue ? new Date(initialValue) : getDefaultUnlockDate()
  );

  const minDate = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
  }, []);

  const now = new Date();
  const isToday = isSameCalendarDay(draft, now);
  const currentHour = now.getHours();
  const currentMinute = now.getMinutes();

  function handleDaySelect(picked: Date | null): void {
    if (!picked) return;
    const next = new Date(picked);
    next.setHours(draft.getHours(), draft.getMinutes(), 0, 0);
    if (next.getTime() <= Date.now()) {
      const safe = getDefaultUnlockDate();
      if (isSameCalendarDay(next, safe)) {
        next.setHours(safe.getHours(), safe.getMinutes(), 0, 0);
      } else {
        const soon = new Date(Date.now() + 5 * 60 * 1000);
        if (isSameCalendarDay(next, soon)) {
          next.setHours(soon.getHours(), soon.getMinutes(), 0, 0);
        } else {
          next.setHours(23, 59, 0, 0);
        }
      }
    }
    setDraft(next);
  }

  function handleHourChange(hour: number): void {
    const next = new Date(draft);
    next.setHours(hour);
    if (isSameCalendarDay(next, now) && hour === now.getHours() && next.getMinutes() <= now.getMinutes()) {
      next.setMinutes(Math.min(59, now.getMinutes() + 1));
    }
    setDraft(next);
  }

  function handleMinuteChange(minute: number): void {
    const next = new Date(draft);
    next.setMinutes(minute, 0, 0);
    setDraft(next);
  }

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="photo-lightbox-backdrop noel-calendar-modal-backdrop"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="noel-calendar-modal-card glass"
        role="dialog"
        aria-modal="true"
        aria-label="Chọn ngày giờ hẹn mở quà"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="photo-lightbox-top">
          <span className="photo-lightbox-title">
            {MODAL_LABELS.unlockDatePicker.title}
          </span>
          <button
            type="button"
            className="modal-close"
            aria-label={MODAL_LABELS.unlockDatePicker.closeAria}
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="modal-body noel-calendar-body">
          <div className="noel-calendar-preview">
            <span>📅</span>
            <strong>{formatDateTimeDisplay(draft)}</strong>
          </div>

          <div className="noel-calendar-inline-wrap">
            <DatePicker
              inline
              locale="vi"
              selected={draft}
              onChange={handleDaySelect}
              minDate={minDate}
              disabledKeyboardNavigation
              calendarClassName="noel-datepicker-calendar"
            />
          </div>

          <div className="noel-time-picker-row">
            <span className="noel-time-label">🕒 Giờ mở:</span>
            <div className="noel-time-selects">
              <select
                className="noel-time-select"
                aria-label="Chọn giờ"
                value={draft.getHours()}
                onChange={(e) => handleHourChange(Number(e.target.value))}
              >
                {Array.from({ length: 24 }, (_, h) => (
                  <option
                    key={h}
                    value={h}
                    disabled={isToday && h < currentHour}
                  >
                    {String(h).padStart(2, '0')} giờ
                  </option>
                ))}
              </select>
              <span className="noel-time-colon">:</span>
              <select
                className="noel-time-select"
                aria-label="Chọn phút"
                value={draft.getMinutes()}
                onChange={(e) => handleMinuteChange(Number(e.target.value))}
              >
                {Array.from({ length: 60 }, (_, m) => (
                  <option
                    key={m}
                    value={m}
                    disabled={
                      isToday &&
                      draft.getHours() === currentHour &&
                      m <= currentMinute
                    }
                  >
                    {String(m).padStart(2, '0')} phút
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className="btn glass btn-sm"
              onClick={() => setDraft(getDefaultUnlockDate())}
            >
              +2h
            </button>
          </div>
        </div>

        <div className="photo-lightbox-footer">
          <button
            type="button"
            className="btn glass btn-sm"
            onClick={onClear}
          >
            {MODAL_LABELS.unlockDatePicker.clearBtn}
          </button>
          <button
            type="button"
            className="btn btn-gold btn-sm"
            onClick={() => onConfirm(draft)}
          >
            {MODAL_LABELS.unlockDatePicker.confirmBtn}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

interface AnniversaryDateModalProps {
  initialValue: string;
  onConfirm: (isoDate: string) => void;
  onClear: () => void;
  onClose: () => void;
}

function AnniversaryDateModal({
  initialValue,
  onConfirm,
  onClear,
  onClose,
}: AnniversaryDateModalProps) {
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(23, 59, 59, 999);
    return d;
  }, []);

  const [draft, setDraft] = useState<Date>(
    () => parseIsoDateOnly(initialValue) ?? new Date()
  );

  const isoPreview = toIsoDateOnly(draft);
  const daysTogether = computeDaysTogether(isoPreview);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="photo-lightbox-backdrop noel-calendar-modal-backdrop"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="noel-calendar-modal-card glass"
        role="dialog"
        aria-modal="true"
        aria-label="Chọn ngày bắt đầu yêu nhau"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="photo-lightbox-top">
          <span className="photo-lightbox-title">
            ❤️ Chọn ngày bắt đầu yêu nhau
          </span>
          <button
            type="button"
            className="modal-close"
            aria-label={MODAL_LABELS.unlockDatePicker.closeAria}
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="modal-body noel-calendar-body">
          <div className="noel-calendar-preview">
            <span>📅</span>
            <strong>{formatDateDisplay(draft)}</strong>
            {daysTogether !== null && (
              <span className="noel-calendar-days-badge">
                • ❤️ {daysTogether} ngày
              </span>
            )}
          </div>

          <div className="noel-calendar-inline-wrap">
            <DatePicker
              inline
              locale="vi"
              selected={draft}
              onChange={(picked: Date | null) => {
                if (picked) setDraft(picked);
              }}
              maxDate={today}
              showMonthDropdown
              showYearDropdown
              dropdownMode="select"
              disabledKeyboardNavigation
              calendarClassName="noel-datepicker-calendar"
            />
          </div>
        </div>

        <div className="photo-lightbox-footer">
          <button
            type="button"
            className="btn glass btn-sm"
            onClick={onClear}
          >
            ✕ Bỏ chọn
          </button>
          <button
            type="button"
            className="btn btn-gold btn-sm"
            onClick={() => onConfirm(isoPreview)}
          >
            {MODAL_LABELS.unlockDatePicker.confirmBtn}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ============================================================================
 * Shared 5x2 Photo Upload Grid (max 10 photos) + Full-Size Lightbox Preview
 * ========================================================================== */
const MAX_UPLOAD_PHOTOS = PHOTO_FRAME_CONFIG.maxUploadPhotos;

interface PhotoUploadGridProps {
  photos: CompressedPhotoResult[];
  compressing: boolean;
  onSelectFiles: (e: ChangeEvent<HTMLInputElement>) => void;
  onRemovePhoto: (index: number) => void;
}

function PhotoUploadGrid({
  photos,
  compressing,
  onSelectFiles,
  onRemovePhoto,
}: PhotoUploadGridProps) {
  const [previewIdx, setPreviewIdx] = useState<number | null>(null);
  const activePhoto =
    previewIdx !== null && photos[previewIdx] ? photos[previewIdx] : null;

  function handleRemove(index: number): void {
    if (previewIdx !== null) {
      if (photos.length <= 1) {
        setPreviewIdx(null);
      } else if (previewIdx >= photos.length - 1) {
        setPreviewIdx(photos.length - 2);
      }
    }
    onRemovePhoto(index);
  }

  return (
    <>
      <div className="photo-upload-grid">
        {photos.map((p, idx) => (
          <div className="photo-thumb" key={p.id}>
            <button
              type="button"
              className="photo-thumb-preview-btn"
              onClick={() => setPreviewIdx(idx)}
              title={`Xem lớn: ${p.title}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.previewUrl} alt={p.title} />
              <span className="photo-thumb-index">#{idx + 1}</span>
              <span className="photo-thumb-zoom">🔍</span>
            </button>
            <button
              type="button"
              className="photo-thumb-remove"
              onClick={(e) => {
                e.stopPropagation();
                handleRemove(idx);
              }}
              aria-label="Xóa ảnh"
            >
              ✕
            </button>
          </div>
        ))}

        {photos.length < MAX_UPLOAD_PHOTOS && (
          <label className="photo-add-tile">
            <input
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={onSelectFiles}
              disabled={compressing}
            />
            <span className="photo-add-icon">{compressing ? '⏳' : '➕'}</span>
            <small>{compressing ? 'Đang nén...' : 'Thêm ảnh'}</small>
          </label>
        )}
      </div>

      {activePhoto &&
        previewIdx !== null &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="photo-lightbox-backdrop"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="photo-lightbox-card glass"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="photo-lightbox-top">
                <span className="photo-lightbox-title">
                  Ảnh #{previewIdx + 1}/{photos.length} — {activePhoto.title}
                </span>
                <button
                  type="button"
                  className="modal-close"
                  aria-label="Đóng xem ảnh"
                  onClick={() => setPreviewIdx(null)}
                >
                  ✕
                </button>
              </div>

              <div className="photo-lightbox-stage">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={activePhoto.previewUrl} alt={activePhoto.title} />
              </div>

              <div className="photo-lightbox-footer">
                {photos.length > 1 ? (
                  <div className="wish-nav-group">
                    <button
                      type="button"
                      className="btn glass btn-sm"
                      onClick={() =>
                        setPreviewIdx(
                          (previewIdx - 1 + photos.length) % photos.length
                        )
                      }
                    >
                      ‹ Trước
                    </button>
                    <button
                      type="button"
                      className="btn glass btn-sm"
                      onClick={() =>
                        setPreviewIdx((previewIdx + 1) % photos.length)
                      }
                    >
                      Sau ›
                    </button>
                  </div>
                ) : (
                  <div />
                )}

                <button
                  type="button"
                  className="btn glass btn-sm"
                  onClick={() => handleRemove(previewIdx)}
                >
                  🗑️ Xóa ảnh này
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

/* ============================================================================
 * 1. Wish Composer Modal (Public Sky)
 * ========================================================================== */
interface WishComposerModalProps {
  supabaseConfigured: boolean;
  onClose: () => void;
  onWishCreated: (wish: WishItem) => void;
}

export function WishComposerModal({
  supabaseConfigured,
  onClose,
  onWishCreated,
}: WishComposerModalProps) {
  const [authorName, setAuthorName] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [message, setMessage] = useState('');
  const [starColor, setStarColor] = useState<StarColor>('gold');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showWishTour, setShowWishTour] = useState(false);

  useBusyCursor(submitting);

  useEffect(() => {
    if (hasCompletedTour('wishForm')) return;
    const t = window.setTimeout(() => setShowWishTour(true), 240);
    return () => window.clearTimeout(t);
  }, []);

  function handleSafeClose(): void {
    if (submitting) return;
    onClose();
  }

  async function handleSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (submitting) return;
    setError('');

    const cleanAuthor = authorName.trim();
    const cleanRecipient = recipientName.trim();
    const cleanMsg = message.trim();

    if (!cleanAuthor) {
      setError('Vui lòng nhập tên hoặc biệt danh của bạn.');
      return;
    }
    if (cleanMsg.length < 3) {
      setError('Hãy viết lời chúc dài hơn 3 ký tự nhé.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/public-wishes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          authorName: cleanAuthor,
          recipientName: cleanRecipient || null,
          message: cleanMsg,
          starColor,
        }),
      });
      const data = (await res.json()) as {
        wish?: WishItem;
        error?: string;
      };

      if (!res.ok || !data.wish) {
        setError(data.error || 'Chưa thể thả điều ước lúc này. Thử lại nhé!');
        setSubmitting(false);
        return;
      }

      onWishCreated(data.wish);
      onClose();
    } catch {
      setError(COMMON_LABELS.networkErrorRetry);
      setSubmitting(false);
    }
  }

  return (
    <div className={`modal-backdrop ${submitting ? 'is-busy' : ''}`}>
      <div
        className="modal-card glass"
        role="dialog"
        aria-modal="true"
        aria-busy={submitting}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2>{MODAL_LABELS.wishComposer.title}</h2>
            <p className="modal-subtitle">
              {MODAL_LABELS.wishComposer.subtitle}
            </p>
          </div>
          <div className="modal-header-actions">
            <button
              type="button"
              className="modal-guide-btn"
              disabled={submitting}
              title="Hướng dẫn từng bước tạo điều ước"
              onClick={() => setShowWishTour(true)}
            >
              ❓ Hướng dẫn
            </button>
            <button
              type="button"
              className="modal-close"
              aria-label={COMMON_LABELS.closeAria}
              disabled={submitting}
              onClick={handleSafeClose}
            >
              ✕
            </button>
          </div>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="modal-body">
            {!supabaseConfigured && (
              <div className="modal-notice">
                ⚠️ Chưa điền khóa Supabase trong <code>.env.local</code> nên
                chưa thể lưu điều ước lên cơ sở dữ liệu.
              </div>
            )}

            <fieldset className="modal-fieldset" disabled={submitting}>
              <div className="form-row-2" data-tour="wish-names">
                <label className="field">
                  <span>Từ bạn *</span>
                  <input
                    type="text"
                    maxLength={40}
                    placeholder="VD: Minh"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    required
                  />
                </label>

                <label className="field">
                  <span>Gửi đến (tuỳ chọn)</span>
                  <input
                    type="text"
                    maxLength={40}
                    placeholder="VD: Lan ❤️"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                  />
                </label>
              </div>

              <label className="field" data-tour="wish-message">
                <span>
                  Lời chúc / Điều ước * ({message.length}/
                  {WISH_TEXT_LIMITS.publicMessageMax})
                </span>
                <AutoGrowTextarea
                  rows={3}
                  maxLength={WISH_TEXT_LIMITS.publicMessageMax}
                  placeholder="Viết điều ước Giáng Sinh ngọt ngào của bạn..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                />
              </label>

              <div className="field" data-tour="wish-color">
                <span>Chọn màu ngôi sao phát sáng</span>
                <div className="color-picker-row">
                  {STAR_COLOR_LIST.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`color-chip ${starColor === c.id ? 'selected' : ''}`}
                      onClick={() => setStarColor(c.id)}
                      title={c.label}
                    >
                      <span
                        className="color-dot"
                        style={{
                          background: c.hex,
                          boxShadow: `0 0 12px ${c.glowHex}`,
                        }}
                      />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {error && <p className="form-error">{error}</p>}
            </fieldset>
          </div>

          <div className="modal-footer">
            <div className="modal-actions">
              <button
                type="button"
                className="btn glass"
                disabled={submitting}
                onClick={handleSafeClose}
              >
                {COMMON_LABELS.cancel}
              </button>
              <button
                type="submit"
                className="btn btn-gold"
                data-tour="wish-submit"
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <span className="btn-inline-spinner" aria-hidden="true" />
                    {MODAL_LABELS.wishComposer.submittingBtn}
                  </>
                ) : (
                  MODAL_LABELS.wishComposer.submitBtn
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
      {showWishTour && !submitting && (
        <OnboardingTour
          mode="wishForm"
          onFinish={() => {
            markTourCompleted('wishForm');
            setShowWishTour(false);
          }}
          onSkip={() => {
            markTourCompleted('wishForm');
            setShowWishTour(false);
          }}
        />
      )}
      {submitting && (
        <ModalBusyOverlay label={MODAL_LABELS.wishComposer.busyOverlay} />
      )}
    </div>
  );
}

/* ============================================================================
 * 2. Create Private Couple Room Modal (/c/[slug]) + QR Share Screen
 * ========================================================================== */
export interface FireworksPreviewPayload {
  days: number | null;
  senderName?: string | null;
  receiverName?: string | null;
}

interface CoupleCreatorModalProps {
  supabaseConfigured: boolean;
  hidden?: boolean;
  fireworksRunning?: boolean;
  onPreviewFireworks?: (payload: FireworksPreviewPayload) => void;
  onClose: () => void;
}

export function CoupleCreatorModal({
  supabaseConfigured,
  hidden = false,
  fireworksRunning = false,
  onPreviewFireworks,
  onClose,
}: CoupleCreatorModalProps) {
  const [senderName, setSenderName] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [title, setTitle] = useState('');
  const [anniversaryDate, setAnniversaryDate] = useState('');
  const [showAnniversaryPicker, setShowAnniversaryPicker] = useState(false);
  const [message, setMessage] = useState('');
  const [starColor, setStarColor] = useState<StarColor>('rose');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [unlockAt, setUnlockAt] = useState<Date | null>(null);
  const [showUnlockPicker, setShowUnlockPicker] = useState(false);
  const [photos, setPhotos] = useState<CompressedPhotoResult[]>([]);
  const [photoCaptions, setPhotoCaptions] = useState<Record<string, string>>(
    {}
  );
  const photosRef = useRef<CompressedPhotoResult[]>([]);
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Custom song (.mp3/.m4a) file upload only
  const [customAudioFile, setCustomAudioFile] = useState<File | null>(null);
  const [customAudioUrl, setCustomAudioUrl] = useState('');
  const customAudioUrlRef = useRef('');

  // In-browser voice message recorder (max 60s)
  const [voiceFile, setVoiceFile] = useState<File | null>(null);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState('');
  const voicePreviewUrlRef = useRef('');
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [voiceError, setVoiceError] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recTimerRef = useRef<number | null>(null);
  const recChunksRef = useRef<Blob[]>([]);

  // Live draft preview modal & step-by-step creation tour
  const [showDraftPreview, setShowDraftPreview] = useState(false);
  const [showCoupleTour, setShowCoupleTour] = useState(false);

  useBusyCursor(submitting || compressing);

  useEffect(() => {
    if (hasCompletedTour('coupleForm')) return;
    const t = window.setTimeout(() => setShowCoupleTour(true), 240);
    return () => window.clearTimeout(t);
  }, []);

  function stopVoiceRecorder(discard = false): void {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      if (discard) {
        recorder.ondataavailable = null;
        recorder.onstop = null;
      }
      try {
        recorder.stop();
      } catch {
        // Ignore stop errors if already inactive
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setIsRecordingVoice(false);
  }

  function handleSafeClose(): void {
    if (submitting) return;
    stopVoiceRecorder(true);
    onClose();
  }

  // Share step state after creation
  const [createdSlug, setCreatedSlug] = useState<string | null>(null);
  const [uploadedPhotoWarning, setUploadedPhotoWarning] = useState(false);
  const [uploadedMediaWarning, setUploadedMediaWarning] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const shareUrl = useMemo(
    () => (createdSlug ? buildShareUrl(`/c/${createdSlug}`) : ''),
    [createdSlug]
  );

  const previewDaysTogether = useMemo(
    () => computeDaysTogether(anniversaryDate),
    [anniversaryDate]
  );

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    customAudioUrlRef.current = customAudioUrl;
  }, [customAudioUrl]);

  useEffect(() => {
    voicePreviewUrlRef.current = voicePreviewUrl;
  }, [voicePreviewUrl]);

  useEffect(() => {
    return () => {
      photosRef.current.forEach((p) => {
        if (p.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(p.previewUrl);
        }
      });
      if (customAudioUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(customAudioUrlRef.current);
      }
      if (voicePreviewUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(voicePreviewUrlRef.current);
      }
      if (recTimerRef.current !== null) {
        window.clearInterval(recTimerRef.current);
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (!shareUrl || qrDataUrl) return;
    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#08142b', light: '#fff9ee' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [shareUrl, qrDataUrl]);

  function handleCustomAudioChange(e: ChangeEvent<HTMLInputElement>): void {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    setError('');
    if (file.size > COUPLE_MEDIA_CONFIG.maxAudioBytes) {
      setError('File nhạc nền tối đa 8MB để tải mượt trên điện thoại nhé.');
      inputEl.value = '';
      return;
    }
    if (customAudioUrl.startsWith('blob:')) {
      URL.revokeObjectURL(customAudioUrl);
    }
    setCustomAudioFile(file);
    setCustomAudioUrl(URL.createObjectURL(file));
    inputEl.value = '';
  }

  function handleClearCustomAudio(): void {
    if (customAudioUrl.startsWith('blob:')) {
      URL.revokeObjectURL(customAudioUrl);
    }
    setCustomAudioFile(null);
    setCustomAudioUrl('');
  }

  async function handleStartVoiceRecording(): Promise<void> {
    setVoiceError('');
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceError(
        'Trình duyệt này chưa hỗ trợ ghi âm trực tiếp (cần HTTPS hoặc Chrome/Safari mới). Bạn vẫn có thể chọn file ghi âm có sẵn.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const candidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const chosenMime =
        candidates.find(
          (m) =>
            typeof MediaRecorder.isTypeSupported === 'function' &&
            MediaRecorder.isTypeSupported(m)
        ) || '';

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      recChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recChunksRef.current.push(ev.data);
        }
      };
      recorder.onstop = () => {
        const chunks = recChunksRef.current;
        if (chunks.length > 0) {
          const finalType =
            recorder.mimeType || chosenMime || 'audio/webm';
          const baseMime = finalType.split(';')[0].trim().toLowerCase();
          const ext = baseMime.includes('mp4')
            ? 'm4a'
            : baseMime.includes('ogg')
            ? 'ogg'
            : 'webm';
          const blob = new Blob(chunks, { type: baseMime });
          const nextFile = new File([blob], `voice-wish.${ext}`, {
            type: baseMime,
          });
          if (voicePreviewUrlRef.current.startsWith('blob:')) {
            URL.revokeObjectURL(voicePreviewUrlRef.current);
          }
          setVoiceFile(nextFile);
          setVoicePreviewUrl(URL.createObjectURL(blob));
        }
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
        setIsRecordingVoice(false);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecordingSec(0);
      setIsRecordingVoice(true);

      const maxSec = COUPLE_MEDIA_CONFIG.maxVoiceDurationSec;
      recTimerRef.current = window.setInterval(() => {
        setRecordingSec((prev) => {
          const next = prev + 1;
          if (next >= maxSec) {
            stopVoiceRecorder(false);
          }
          return next;
        });
      }, 1000);
    } catch {
      setVoiceError(
        'Không truy cập được micro. Hãy cấp quyền Micro cho trình duyệt hoặc chọn file ghi âm sẵn nhé.'
      );
    }
  }

  function handleVoiceFileSelect(e: ChangeEvent<HTMLInputElement>): void {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    setVoiceError('');
    if (file.size > COUPLE_MEDIA_CONFIG.maxVoiceBytes) {
      setVoiceError('File ghi âm tối đa 4MB (~60 giây).');
      inputEl.value = '';
      return;
    }
    if (voicePreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(voicePreviewUrl);
    }
    setVoiceFile(file);
    setVoicePreviewUrl(URL.createObjectURL(file));
    inputEl.value = '';
  }

  function handleClearVoice(): void {
    stopVoiceRecorder(true);
    if (voicePreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(voicePreviewUrl);
    }
    setVoiceFile(null);
    setVoicePreviewUrl('');
    setRecordingSec(0);
    setVoiceError('');
  }

  async function handlePhotosSelect(
    e: ChangeEvent<HTMLInputElement>
  ): Promise<void> {
    const inputEl = e.currentTarget;
    const fileList = inputEl.files;
    if (!fileList?.length) return;
    setError('');
    setCompressing(true);

    try {
      const remaining = Math.max(0, MAX_UPLOAD_PHOTOS - photos.length);
      const picked = Array.from(fileList).slice(0, remaining);
      const compressed = await Promise.all(
        picked.map((file) => compressImageFile(file))
      );
      const valid = compressed.filter(
        (item): item is CompressedPhotoResult => item !== null
      );

      if (valid.length < picked.length) {
        setError(COMMON_LABELS.photoUnsupportedError);
      }

      if (valid.length > 0) {
        setPhotos((prev) => [...prev, ...valid].slice(0, MAX_UPLOAD_PHOTOS));
      }
    } catch {
      setError(COMMON_LABELS.photoProcessError);
    } finally {
      setCompressing(false);
      inputEl.value = '';
    }
  }

  function removePhoto(index: number): void {
    const removed = photos[index];
    if (removed?.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(removed.previewUrl);
    }
    if (removed) {
      setPhotoCaptions((prev) => {
        const next = { ...prev };
        delete next[removed.id];
        return next;
      });
    }
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  }

  function handleToggleAdvanced(): void {
    const next = !showAdvanced;
    setShowAdvanced(next);
    if (next) {
      setUnlockAt(getDefaultUnlockDate());
    } else {
      setUnlockAt(null);
      setPasscode('');
      setShowUnlockPicker(false);
    }
  }

  async function handleCreate(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (submitting || compressing) return;
    if (isRecordingVoice) {
      setError('Hãy bấm "Dừng ghi" trước khi tạo link nhé.');
      return;
    }
    setError('');

    if (!senderName.trim() || !receiverName.trim()) {
      setError('Hãy nhập đủ tên của bạn và tên người thương nhé.');
      return;
    }
    if (message.trim().length < 3) {
      setError('Hãy viết lời chúc Giáng Sinh gửi tới người ấy.');
      return;
    }

    const activePasscode = showAdvanced ? passcode.trim() : '';
    const activeUnlockAt = showAdvanced ? unlockAt : null;

    if (activePasscode && !/^[a-zA-Z0-9]{4,12}$/.test(activePasscode)) {
      setError('Mật mã cần dài 4–12 ký tự (chữ hoặc số, không dấu cách).');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('senderName', senderName.trim());
      formData.append('receiverName', receiverName.trim());
      if (title.trim()) formData.append('title', title.trim());
      if (anniversaryDate.trim()) {
        formData.append('anniversaryDate', anniversaryDate.trim());
      }
      formData.append('message', message.trim());
      formData.append('starColor', starColor);
      if (activePasscode) formData.append('passcode', activePasscode);
      if (activeUnlockAt && !Number.isNaN(activeUnlockAt.getTime())) {
        formData.append('unlockAt', activeUnlockAt.toISOString());
      }

      if (photos.length) {
        formData.append(
          'photoMeta',
          JSON.stringify(
            photos.map((p) => ({
              title: p.title,
              aspect: p.aspect,
              caption: (photoCaptions[p.id] || '').trim(),
            }))
          )
        );
        photos.forEach((p) => formData.append('photos', p.file));
      }

      if (customAudioFile) {
        formData.append('audioFile', customAudioFile);
      }

      if (voiceFile) {
        formData.append('voiceFile', voiceFile);
      }

      const res = await fetch('/api/rooms', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as {
        slug?: string;
        error?: string;
        uploadedPhotoCount?: number;
        uploadedMediaWarning?: boolean;
      };

      if (!res.ok || !data.slug) {
        setError(data.error || 'Không thể tạo không gian cặp đôi. Thử lại nhé!');
        setSubmitting(false);
        return;
      }

      const nextShareUrl = buildShareUrl(`/c/${data.slug}`);
      try {
        const nextQr = await QRCode.toDataURL(nextShareUrl, {
          width: 240,
          margin: 2,
          color: { dark: '#08142b', light: '#fff9ee' },
        });
        setQrDataUrl(nextQr);
      } catch {
        setQrDataUrl('');
      }

      setUploadedPhotoWarning(
        photos.length > 0 && (data.uploadedPhotoCount ?? 0) === 0
      );
      setUploadedMediaWarning(Boolean(data.uploadedMediaWarning));
      setCreatedSlug(data.slug);
      setSubmitting(false);
    } catch {
      setError('Lỗi kết nối mạng khi tạo phòng.');
      setSubmitting(false);
    }
  }

  async function handleCopy(): Promise<void> {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }

  function handleDownloadQr(): void {
    if (!qrDataUrl || !createdSlug) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `noel-couple-${createdSlug}.png`;
    a.click();
  }

  return (
    <div
      className={`modal-backdrop ${submitting ? 'is-busy' : ''} ${
        hidden ? 'is-hidden-for-preview' : ''
      }`}
      aria-hidden={hidden || undefined}
    >
      <div
        className="modal-card modal-card-wide glass"
        role="dialog"
        aria-modal="true"
        aria-busy={submitting}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2>
              {createdSlug
                ? MODAL_LABELS.coupleCreator.successTitle
                : MODAL_LABELS.coupleCreator.title}
            </h2>
            <p className="modal-subtitle">
              {createdSlug
                ? MODAL_LABELS.coupleCreator.successSubtitle
                : MODAL_LABELS.coupleCreator.subtitle}
            </p>
          </div>
          <div className="modal-header-actions">
            {!createdSlug && (
              <button
                type="button"
                className="modal-guide-btn"
                disabled={submitting}
                title="Hướng dẫn chi tiết cách tạo link cặp đôi"
                onClick={() => setShowCoupleTour(true)}
              >
                ❓ Hướng dẫn
              </button>
            )}
            <button
              type="button"
              className="modal-close"
              aria-label={COMMON_LABELS.closeAria}
              disabled={submitting}
              onClick={handleSafeClose}
            >
              ✕
            </button>
          </div>
        </div>

        {createdSlug ? (
          <>
            <div className="modal-body">
              <div className="share-success-box">
                <div className="share-pair-badge">
                  ❤️ {senderName.trim()} &amp; {receiverName.trim()}
                </div>

                {qrDataUrl && (
                  <div className="qr-frame">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={qrDataUrl} alt={COMMON_LABELS.qrAltCouple} />
                    <button
                      type="button"
                      className="btn glass btn-sm"
                      onClick={handleDownloadQr}
                    >
                      {COMMON_LABELS.downloadQr}
                    </button>
                  </div>
                )}

                <div className="share-link-row">
                  <input type="text" readOnly value={shareUrl} />
                  <button
                    type="button"
                    className="btn btn-gold"
                    onClick={handleCopy}
                  >
                    {copied ? COMMON_LABELS.copiedLink : COMMON_LABELS.copyLink}
                  </button>
                </div>

                {showAdvanced && passcode.trim() && (
                  <p className="modal-hint-note">
                    🔐 Mật mã mở khóa đã đặt: <strong>{passcode.trim()}</strong>{' '}
                    (nhớ gợi ý nhẹ cho người ấy nhé!)
                  </p>
                )}

                {uploadedPhotoWarning && (
                  <p className="modal-notice">
                    ⚠️ Link đã được tạo nhưng ảnh chưa tải lên được Supabase Storage
                    (hãy kiểm tra bucket <code>couple-photos</code> trong Supabase).
                  </p>
                )}

                {uploadedMediaWarning && (
                  <p className="modal-notice">
                    ⚠️ Link đã được tạo nhưng tệp nhạc/ghi âm chưa tải lên được
                    Supabase Storage (hãy chạy migration tạo bucket{' '}
                    <code>couple-media</code>).
                  </p>
                )}
              </div>
            </div>

            <div className="modal-footer">
              <div className="modal-actions">
                <Link
                  href={`/c/${createdSlug}`}
                  className="btn btn-gold"
                  onClick={handleSafeClose}
                >
                  {MODAL_LABELS.coupleCreator.openSpaceCta}
                </Link>
              </div>
            </div>
          </>
        ) : (
          <form className="modal-form" onSubmit={handleCreate}>
            <div className="modal-body">
              <fieldset className="modal-fieldset" disabled={submitting}>
                {!supabaseConfigured && (
                  <div className="modal-notice">
                    ⚠️ Bạn chưa dán <code>NEXT_PUBLIC_SUPABASE_URL</code> và{' '}
                    <code>SUPABASE_SERVICE_ROLE_KEY</code> vào <code>.env.local</code>.
                  </div>
                )}

            <div className="form-row-2" data-tour="couple-names">
              <label className="field">
                <span>Tên của bạn *</span>
                <input
                  type="text"
                  maxLength={40}
                  placeholder="VD: Minh"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  required
                />
              </label>
              <label className="field">
                <span>Tên người thương *</span>
                <input
                  type="text"
                  maxLength={40}
                  placeholder="VD: Lan"
                  value={receiverName}
                  onChange={(e) => setReceiverName(e.target.value)}
                  required
                />
              </label>
            </div>

            <div className="form-row-2" data-tour="couple-anniversary">
              <label className="field">
                <span>Tiêu đề không gian (tuỳ chọn)</span>
                <input
                  type="text"
                  maxLength={WISH_TEXT_LIMITS.roomTitleMax}
                  placeholder="VD: Mùa Giáng Sinh đầu tiên của tụi mình 🎄"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>

              <div className="field">
                <span className="field-label">
                  {COUPLE_EXPERIENCE_LABELS.anniversaryLabel}
                  {previewDaysTogether !== null && (
                    <em className="anniversary-inline-badge">
                      {' '}
                      • {previewDaysTogether} ngày
                    </em>
                  )}
                </span>
                <div className="noel-datetime-trigger-row">
                  <button
                    type="button"
                    className="noel-datetime-trigger"
                    onClick={() => setShowAnniversaryPicker(true)}
                  >
                    <span>📅</span>
                    <span
                      className={
                        anniversaryDate
                          ? 'noel-datetime-value'
                          : 'noel-datetime-placeholder'
                      }
                    >
                      {anniversaryDate && parseIsoDateOnly(anniversaryDate)
                        ? formatDateDisplay(parseIsoDateOnly(anniversaryDate)!)
                        : 'Chọn ngày...'}
                    </span>
                  </button>
                  {anniversaryDate && (
                    <button
                      type="button"
                      className="noel-datetime-clear"
                      title="Xoá ngày kỷ niệm"
                      aria-label="Xoá ngày kỷ niệm"
                      onClick={() => setAnniversaryDate('')}
                    >
                      ✕
                    </button>
                  )}
                  {onPreviewFireworks && (
                    <button
                      type="button"
                      className="noel-fw-preview-btn"
                      disabled={submitting || fireworksRunning}
                      title={
                        previewDaysTogether !== null
                          ? MODAL_LABELS.coupleCreator.previewFireworksWithDaysTooltip(
                              previewDaysTogether
                            )
                          : MODAL_LABELS.coupleCreator.previewFireworksNoDateTooltip
                      }
                      onClick={() =>
                        onPreviewFireworks({
                          days: previewDaysTogether,
                          senderName: senderName.trim() || null,
                          receiverName: receiverName.trim() || null,
                        })
                      }
                    >
                      <span aria-hidden="true">🎆</span>
                      <span>
                        {MODAL_LABELS.coupleCreator.previewFireworksBtn}
                      </span>
                    </button>
                  )}
                </div>
                <span className="field-inline-hint">
                  {previewDaysTogether !== null
                    ? MODAL_LABELS.coupleCreator.anniversaryFireworksHintWithDays(
                        previewDaysTogether
                      )
                    : MODAL_LABELS.coupleCreator.anniversaryFireworksHintEmpty}
                </span>
              </div>
            </div>

            {showAnniversaryPicker && (
              <AnniversaryDateModal
                initialValue={anniversaryDate}
                onConfirm={(pickedIso) => {
                  setAnniversaryDate(pickedIso);
                  setShowAnniversaryPicker(false);
                }}
                onClear={() => {
                  setAnniversaryDate('');
                  setShowAnniversaryPicker(false);
                }}
                onClose={() => setShowAnniversaryPicker(false)}
              />
            )}

            <label className="field" data-tour="couple-message">
              <span>
                Lời chúc / Bức thư gửi người ấy * ({message.length}/
                {WISH_TEXT_LIMITS.coupleMessageMax})
              </span>
              <AutoGrowTextarea
                rows={3}
                maxLength={WISH_TEXT_LIMITS.coupleMessageMax}
                placeholder="Gửi lời chúc ngọt ngào nhất tới người ấy..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
              />
            </label>

            <div className="field" data-tour="couple-color">
              <span>Màu ngôi sao điều ước</span>
              <div className="color-picker-row">
                {STAR_COLOR_LIST.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`color-chip ${starColor === c.id ? 'selected' : ''}`}
                    onClick={() => setStarColor(c.id)}
                  >
                    <span
                      className="color-dot"
                      style={{
                        background: c.hex,
                        boxShadow: `0 0 12px ${c.glowHex}`,
                      }}
                    />
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="field" data-tour="couple-photos">
              <span>
                Ảnh kỷ niệm treo lên cây thông ({photos.length}/
                {MAX_UPLOAD_PHOTOS} ảnh • bấm ảnh để xem lớn)
              </span>
              <PhotoUploadGrid
                photos={photos}
                compressing={compressing}
                onSelectFiles={handlePhotosSelect}
                onRemovePhoto={removePhoto}
              />

              {photos.length > 0 && (
                <div className="photo-caption-editor-list">
                  <span className="photo-caption-editor-hint">
                    ✍️ Viết ý nghĩa / kỷ niệm riêng cho từng tấm ảnh (sẽ chạy chữ
                    chậm cạnh lá thư khi người thương mở):
                  </span>
                  {photos.map((p, idx) => (
                    <div className="photo-caption-editor-row" key={p.id}>
                      <div className="photo-caption-mini-thumb">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.previewUrl} alt={p.title} />
                        <span>#{idx + 1}</span>
                      </div>
                      <AutoGrowTextarea
                        rows={1}
                        className="photo-caption-input"
                        maxLength={COUPLE_MEDIA_CONFIG.photoCaptionMaxLength}
                        placeholder={COUPLE_EXPERIENCE_LABELS.photoCaptionPlaceholder(
                          idx + 1
                        )}
                        value={photoCaptions[p.id] ?? ''}
                        onChange={(e) =>
                          setPhotoCaptions((prev) => ({
                            ...prev,
                            [p.id]: e.target.value,
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Custom Song (.mp3/.m4a) File Upload Only */}
            <div className="field" data-tour="couple-audio">
              <span>{COUPLE_EXPERIENCE_LABELS.audioSectionTitle}</span>
              <div className="media-box">
                <div className="custom-audio-upload-box">
                  <label className="btn glass btn-sm custom-audio-pick-btn">
                    <input
                      type="file"
                      accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/ogg,audio/wav,.mp3,.m4a,.wav,.ogg"
                      hidden
                      onChange={handleCustomAudioChange}
                    />
                    🎵{' '}
                    {customAudioFile
                      ? 'Đổi tệp nhạc khác'
                      : 'Chọn tệp nhạc MP3 / M4A (tối đa 8MB)'}
                  </label>
                  {customAudioFile && customAudioUrl ? (
                    <div className="media-preview-strip">
                      <div className="media-file-meta">
                        <span className="media-file-name">
                          🎶 {customAudioFile.name} (
                          {(customAudioFile.size / (1024 * 1024)).toFixed(2)} MB)
                        </span>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={handleClearCustomAudio}
                        >
                          {COUPLE_EXPERIENCE_LABELS.voiceDeleteBtn}
                        </button>
                      </div>
                      <audio
                        controls
                        src={customAudioUrl}
                        className="media-audio-player"
                      />
                    </div>
                  ) : (
                    <span className="media-upload-hint">
                      Nếu không tải tệp nhạc, phòng đôi sẽ tự phát nhạc Giáng
                      Sinh mặc định.
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* In-Browser Voice Message Recorder */}
            <div className="field" data-tour="couple-voice">
              <span>{COUPLE_EXPERIENCE_LABELS.voiceSectionTitle}</span>
              <div className="media-box">
                <div className="voice-recorder-controls">
                  {!isRecordingVoice ? (
                    <>
                      <button
                        type="button"
                        className="btn btn-rose btn-sm"
                        onClick={handleStartVoiceRecording}
                      >
                        {voiceFile
                          ? COUPLE_EXPERIENCE_LABELS.voiceRetakeBtn
                          : COUPLE_EXPERIENCE_LABELS.voiceStartBtn}
                      </button>
                      <label className="btn glass btn-sm">
                        <input
                          type="file"
                          accept="audio/*,.mp3,.m4a,.webm,.ogg,.wav"
                          hidden
                          onChange={handleVoiceFileSelect}
                        />
                        📂 Chọn file ghi âm sẵn
                      </label>
                    </>
                  ) : (
                    <>
                      <span className="voice-rec-indicator">
                        <span className="voice-rec-dot" />
                        Đang ghi âm: 00:{String(recordingSec).padStart(2, '0')} /
                        01:00
                      </span>
                      <button
                        type="button"
                        className="btn btn-gold btn-sm"
                        onClick={() => stopVoiceRecorder(false)}
                      >
                        {COUPLE_EXPERIENCE_LABELS.voiceStopBtn}
                      </button>
                    </>
                  )}
                </div>

                {voiceError && <p className="form-error">{voiceError}</p>}

                {voicePreviewUrl && !isRecordingVoice && (
                  <div className="media-preview-strip">
                    <div className="media-file-meta">
                      <span className="media-file-name">
                        🎙️ Đã có lời chúc giọng nói
                      </span>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={handleClearVoice}
                      >
                        {COUPLE_EXPERIENCE_LABELS.voiceDeleteBtn}
                      </button>
                    </div>
                    <audio
                      controls
                      src={voicePreviewUrl}
                      className="media-audio-player"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="advanced-toggle-row" data-tour="couple-advanced">
              <button
                type="button"
                className="link-toggle"
                onClick={handleToggleAdvanced}
              >
                {showAdvanced ? '▾' : '▸'} Tuỳ chọn lãng mạn: Mật mã kỷ niệm &amp;
                Hẹn giờ mở quà
              </button>
            </div>

            {showAdvanced && (
              <div className="form-row-2 advanced-box">
                <label className="field">
                  <span>🔐 Mật mã mở khóa (4–12 ký tự)</span>
                  <input
                    type="text"
                    maxLength={12}
                    placeholder="VD: 1402 (ngày yêu nhau)"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                  />
                </label>

                <div className="field">
                  <span className="field-label">⏳ Hẹn giờ mở (tuỳ chọn)</span>
                  <div className="noel-datetime-trigger-row">
                    <button
                      type="button"
                      className="noel-datetime-trigger"
                      onClick={() => setShowUnlockPicker(true)}
                    >
                      <span>📅</span>
                      <span
                        className={
                          unlockAt ? 'noel-datetime-value' : 'noel-datetime-placeholder'
                        }
                      >
                        {unlockAt
                          ? formatDateTimeDisplay(unlockAt)
                          : 'Chọn ngày & giờ mở...'}
                      </span>
                    </button>
                    {unlockAt && (
                      <button
                        type="button"
                        className="noel-datetime-clear"
                        title="Xoá hẹn giờ mở"
                        aria-label="Xoá hẹn giờ mở"
                        onClick={() => setUnlockAt(null)}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {showUnlockPicker && (
              <UnlockDateTimeModal
                initialValue={unlockAt}
                onConfirm={(picked) => {
                  setUnlockAt(picked);
                  setShowUnlockPicker(false);
                }}
                onClear={() => {
                  setUnlockAt(null);
                  setShowUnlockPicker(false);
                }}
                onClose={() => setShowUnlockPicker(false)}
              />
            )}

                {error && <p className="form-error">{error}</p>}
              </fieldset>
            </div>

            <div className="modal-footer">
              <div className="modal-actions" data-tour="couple-actions">
                <button
                  type="button"
                  className="btn glass"
                  disabled={submitting}
                  onClick={handleSafeClose}
                >
                  {COMMON_LABELS.cancel}
                </button>
                <button
                  type="button"
                  className="btn glass"
                  disabled={submitting || compressing || message.trim().length < 3}
                  title={
                    message.trim().length < 3
                      ? 'Viết lời chúc trước để xem thử'
                      : 'Xem trước bức thư & album ảnh kỷ niệm'
                  }
                  onClick={() => setShowDraftPreview(true)}
                >
                  {COUPLE_EXPERIENCE_LABELS.previewDraftBtn}
                </button>
                <button
                  type="submit"
                  className="btn btn-gold"
                  disabled={submitting || compressing || isRecordingVoice}
                >
                  {submitting ? (
                    <>
                      <span className="btn-inline-spinner" aria-hidden="true" />
                      {MODAL_LABELS.coupleCreator.submittingBtn}
                    </>
                  ) : (
                    MODAL_LABELS.coupleCreator.submitBtn
                  )}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {showCoupleTour &&
        !hidden &&
        !createdSlug &&
        !submitting &&
        !showDraftPreview && (
        <OnboardingTour
          mode="coupleForm"
          onFinish={() => {
            markTourCompleted('coupleForm');
            setShowCoupleTour(false);
          }}
          onSkip={() => {
            markTourCompleted('coupleForm');
            setShowCoupleTour(false);
          }}
        />
      )}

      {showDraftPreview &&
        typeof document !== 'undefined' &&
        createPortal(
          <WishReaderModal
            wishes={[
              {
                id: 'draft-preview',
                authorName: senderName.trim() || 'Bạn',
                recipientName: receiverName.trim() || 'Người thương',
                message: message.trim(),
                starColor,
                isPublic: false,
                createdAt: new Date().toISOString(),
              },
            ]}
            activeWishId="draft-preview"
            couplePhotos={photos.map((p) => ({
              url: p.previewUrl,
              title: p.title,
              aspect: p.aspect,
              caption: (photoCaptions[p.id] || '').trim() || undefined,
            }))}
            voiceUrl={voicePreviewUrl || null}
            anniversaryText={
              previewDaysTogether !== null
                ? COUPLE_EXPERIENCE_LABELS.anniversaryBadge(
                    senderName.trim() || 'Bạn',
                    receiverName.trim() || 'Người thương',
                    previewDaysTogether
                  )
                : null
            }
            isPreview
            onSelectWish={() => {}}
            onTriggerFireworks={
              onPreviewFireworks
                ? () => {
                    setShowDraftPreview(false);
                    onPreviewFireworks({
                      days: previewDaysTogether,
                      senderName: senderName.trim() || null,
                      receiverName: receiverName.trim() || null,
                    });
                  }
                : undefined
            }
            onClose={() => setShowDraftPreview(false)}
          />,
          document.body
        )}

      {submitting && (
        <ModalBusyOverlay
          label={
            photos.length > 0 || customAudioFile || voiceFile
              ? MODAL_LABELS.coupleCreator.busyWithPhotosOverlay
              : MODAL_LABELS.coupleCreator.busyDefaultOverlay
          }
        />
      )}
    </div>
  );
}

/* ============================================================================
 * 3. Wish Reader Card Modal (Starlight Unfold + Sparkle Burst FX)
 * ========================================================================== */
interface WishFxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  age: number;
  life: number;
  color: string;
  shape: 'star4' | 'flake' | 'orb';
  ambient: boolean;
  phase: number;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  r: number
): void {
  const inner = r * 0.28;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : inner;
    const angle = (i * Math.PI) / 4;
    const px = Math.cos(angle) * rad;
    const py = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawMiniFlake(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(-r * 0.28, -r * 0.8);
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(r * 0.28, -r * 0.8);
    ctx.stroke();
    ctx.restore();
  }
}

function WishOpeningFxCanvas({
  triggerKey,
  primaryHex,
  glowHex,
}: {
  triggerKey: string;
  primaryHex: string;
  glowHex: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resize(): void {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.floor(width * dpr);
      canvas!.height = Math.floor(height * dpr);
      canvas!.style.width = `${width}px`;
      canvas!.style.height = `${height}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();

    const cx = width / 2;
    const cy = height / 2;
    const palette = [primaryHex, glowHex, '#fff8e1', '#d8f3ff'];
    const particles: WishFxParticle[] = [];

    // 1. Radiant starburst radiating outward behind the wish card
    const burstTotal = 54;
    for (let i = 0; i < burstTotal; i++) {
      const angle = (i / burstTotal) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const speed = 130 + Math.random() * 290;
      const shape: WishFxParticle['shape'] =
        i % 3 === 0 ? 'star4' : i % 3 === 1 ? 'flake' : 'orb';
      particles.push({
        x: cx + Math.cos(angle) * 24,
        y: cy + Math.sin(angle) * 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20,
        size: shape === 'orb' ? 3 + Math.random() * 4.5 : 6 + Math.random() * 8,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 4.5,
        age: 0,
        life: 0.85 + Math.random() * 0.9,
        color: palette[i % palette.length],
        shape,
        ambient: false,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // 2. Gentle ambient twinkling firefly stars drifting around the modal
    for (let i = 0; i < 24; i++) {
      const angle = Math.random() * Math.PI * 2;
      const rx = 170 + Math.random() * 140;
      const ry = 120 + Math.random() * 110;
      particles.push({
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
        vx: (Math.random() - 0.5) * 14,
        vy: -8 - Math.random() * 18,
        size: 3.5 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 1.6,
        age: Math.random() * 2,
        life: 2.2 + Math.random() * 1.8,
        color: palette[i % palette.length],
        shape: i % 2 === 0 ? 'star4' : 'orb',
        ambient: true,
        phase: Math.random() * Math.PI * 2,
      });
    }

    let waveAge = 0;
    const waveLife = 0.72;
    let rafId = 0;
    let lastTs = 0;

    function tick(ts: number): void {
      if (!lastTs) lastTs = ts;
      const dt = Math.min((ts - lastTs) / 1000, 0.05);
      lastTs = ts;

      ctx!.clearRect(0, 0, width, height);

      // Expanding glowing light wave behind the card on reveal
      if (waveAge < waveLife) {
        waveAge += dt;
        const wt = Math.min(1, waveAge / waveLife);
        const eased = 1 - Math.pow(1 - wt, 3);
        const radius = 40 + eased * 320;
        const alpha = (1 - wt) * 0.52;

        ctx!.save();
        ctx!.beginPath();
        ctx!.arc(width / 2, height / 2, radius, 0, Math.PI * 2);
        ctx!.strokeStyle = primaryHex;
        ctx!.globalAlpha = alpha;
        ctx!.lineWidth = 3 * (1 - wt) + 0.8;
        ctx!.shadowColor = glowHex;
        ctx!.shadowBlur = 18;
        ctx!.stroke();
        ctx!.restore();
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;

        if (p.age >= p.life) {
          if (p.ambient) {
            // Recycle ambient floating stardust gracefully around the card
            const angle = Math.random() * Math.PI * 2;
            const rx = 155 + Math.random() * 145;
            const ry = 105 + Math.random() * 115;
            p.x = width / 2 + Math.cos(angle) * rx;
            p.y = height / 2 + Math.sin(angle) * ry;
            p.age = 0;
          } else {
            particles.splice(i, 1);
            continue;
          }
        }

        const t = p.age / p.life;
        if (!p.ambient) {
          const damp = Math.exp(-2.6 * dt);
          p.vx *= damp;
          p.vy = p.vy * damp + 42 * dt;
        }
        p.x += (p.vx + Math.sin(p.age * 3.5 + p.phase) * 10) * dt;
        p.y += p.vy * dt;
        p.rot += p.vRot * dt;

        const env = p.ambient
          ? Math.sin(t * Math.PI) * 0.78
          : Math.min(1, t / 0.1) * Math.pow(1 - t, 1.3);
        const twinkle = 0.72 + Math.sin(p.age * 11 + p.phase) * 0.28;

        ctx!.save();
        ctx!.globalAlpha = Math.max(0, Math.min(1, env * twinkle));
        ctx!.translate(p.x, p.y);
        ctx!.rotate(p.rot);
        ctx!.fillStyle = p.color;
        ctx!.strokeStyle = p.color;
        ctx!.shadowColor = glowHex;
        ctx!.shadowBlur = 10;

        if (p.shape === 'star4') {
          drawFourPointStar(ctx!, p.size);
        } else if (p.shape === 'flake') {
          drawMiniFlake(ctx!, p.size);
        } else {
          ctx!.beginPath();
          ctx!.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
          ctx!.fill();
        }
        ctx!.restore();
      }

      rafId = requestAnimationFrame(tick);
    }

    rafId = requestAnimationFrame(tick);
    window.addEventListener('resize', resize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [triggerKey, primaryHex, glowHex]);

  return (
    <canvas
      ref={canvasRef}
      className="wish-fx-canvas"
      aria-hidden="true"
    />
  );
}

interface WishReaderModalProps {
  wishes: WishItem[];
  activeWishId: string;
  couplePhotos?: CouplePhotoItem[];
  voiceUrl?: string | null;
  anniversaryText?: string | null;
  isPreview?: boolean;
  fireworksAlreadyUnlocked?: boolean;
  canDelete?: boolean;
  deletingId?: string | null;
  onDeleteWish?: (id: string) => Promise<void>;
  onSelectWish: (id: string) => void;
  onClose: () => void;
  onOpenReply?: () => void;
  onVoicePlayStateChange?: (playing: boolean) => void;
  onTriggerFireworks?: () => void;
}

export function WishReaderModal({
  wishes,
  activeWishId,
  couplePhotos,
  voiceUrl = null,
  anniversaryText = null,
  isPreview = false,
  fireworksAlreadyUnlocked = false,
  canDelete = false,
  deletingId = null,
  onDeleteWish,
  onSelectWish,
  onClose,
  onOpenReply,
  onVoicePlayStateChange,
  onTriggerFireworks,
}: WishReaderModalProps) {
  const index = Math.max(
    0,
    wishes.findIndex((w) => w.id === activeWishId)
  );
  const wish = wishes[index];
  const wishId = wish?.id ?? '';
  const hasPhotoSlideshow = Boolean(couplePhotos && couplePhotos.length > 0);
  const photoCount = couplePhotos?.length ?? 0;

  // 3-act sequence: 1) Letter writes -> 2) Photos 1..N play sequentially -> 3) Fireworks button appears.
  // If this wish was already read OR fireworks were already fired in this room (saved locally),
  // show the fireworks button immediately on reopen without making the user wait again.
  const [alreadyRead, setAlreadyRead] = useState(false);
  const [letterDone, setLetterDone] = useState(false);
  const [letterSkipped, setLetterSkipped] = useState(false);
  const [photosStarted, setPhotosStarted] = useState(false);
  const [photosCompleted, setPhotosCompleted] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [mobileView, setMobileView] = useState<'letter' | 'photos'>('letter');

  // Reset sequence & hydrate local read status when switching to another wish
  useEffect(() => {
    const readBefore = !isPreview && hasReadWish(wishId);
    const unlockedBefore = !isPreview && (readBefore || fireworksAlreadyUnlocked);
    setAlreadyRead(readBefore);
    setLetterDone(false);
    setLetterSkipped(false);
    setPhotosStarted(unlockedBefore && hasPhotoSlideshow);
    setPhotosCompleted(false);
    setSlideIndex(0);
    setMobileView('letter');
  }, [wishId, isPreview, fireworksAlreadyUnlocked, hasPhotoSlideshow]);

  const handleWritingCompleteChange = useCallback(
    (done: boolean, meta?: { skipped: boolean }) => {
      if (done) {
        setLetterDone(true);
        if (!isPreview && wishId) {
          markWishRead(wishId);
        }
        if (meta?.skipped) {
          setLetterSkipped(true);
        }
      }
    },
    [isPreview, wishId]
  );

  const handleSlideChange = useCallback((idx: number) => {
    setSlideIndex(idx);
  }, []);

  const handleAllPhotosPresented = useCallback(() => {
    setPhotosCompleted(true);
    if (!isPreview && wishId) {
      markWishRead(wishId);
    }
  }, [isPreview, wishId]);

  const startPhotoAct = useCallback((switchMobileTab = true) => {
    setPhotosStarted(true);
    if (switchMobileTab) {
      setMobileView('photos');
    }
  }, []);

  // Automatically transition from Act 1 (Letter) -> Act 2 (Photos 1..N)
  useEffect(() => {
    if (!hasPhotoSlideshow || !letterDone || photosStarted) return;

    const isNarrowViewport =
      typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 860px)').matches;

    // On smartphone, if user tapped "Hiện nhanh" to read the full letter at their own pace,
    // wait for them to tap "Xem N tấm ảnh kỷ niệm →" so the letter isn't yanked away immediately
    if (letterSkipped && isNarrowViewport) {
      return;
    }

    const delayMs = letterSkipped ? 750 : 1800;
    const timer = window.setTimeout(() => {
      setPhotosStarted(true);
      if (isNarrowViewport) {
        setMobileView('photos');
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [hasPhotoSlideshow, letterDone, letterSkipped, photosStarted]);

  const isDeletingThis = Boolean(wish && deletingId === wish.id);
  useBusyCursor(isDeletingThis);

  if (!wish) return null;

  const colorSpec = STAR_COLOR_SPECS[wish.starColor] ?? STAR_COLOR_SPECS.gold;
  const showDeleteBtn = Boolean(canDelete && onDeleteWish && !isPreview);
  const hasFireworksAction = Boolean(onTriggerFireworks && !isPreview);
  const unlockedEarly = !isPreview && (alreadyRead || fireworksAlreadyUnlocked);
  const showFireworksBtn = Boolean(
    hasFireworksAction &&
      (unlockedEarly || (letterDone && (!hasPhotoSlideshow || photosCompleted)))
  );
  const showSequenceStatus = hasFireworksAction || hasPhotoSlideshow;
  const showFooter =
    wishes.length > 1 ||
    showDeleteBtn ||
    Boolean(onOpenReply) ||
    showSequenceStatus;

  function goPrev(): void {
    const prevIdx = (index - 1 + wishes.length) % wishes.length;
    onSelectWish(wishes[prevIdx].id);
  }

  function goNext(): void {
    const nextIdx = (index + 1) % wishes.length;
    onSelectWish(wishes[nextIdx].id);
  }

  return (
    <div
      className={`modal-backdrop wish-reader-backdrop ${
        isPreview ? 'wish-reader-preview-backdrop' : ''
      } ${isDeletingThis ? 'is-busy' : ''}`}
    >
      <WishOpeningFxCanvas
        triggerKey={wish.id}
        primaryHex={colorSpec.hex}
        glowHex={colorSpec.glowHex}
      />

      <div
        key={wish.id}
        className={`vintage-letter-shell ${
          hasPhotoSlideshow ? 'cinema-split-shell' : ''
        }`}
        style={
          {
            '--wish-color': colorSpec.hex,
            '--wish-glow': colorSpec.glowHex,
          } as CSSProperties
        }
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="vintage-letter-topbar">
          <div className="vintage-topbar-left">
            <div
              className="wish-star-pill glass"
              style={{ borderColor: `${colorSpec.hex}aa` }}
            >
              <span
                className="color-dot"
                style={{
                  background: colorSpec.hex,
                  boxShadow: `0 0 12px ${colorSpec.glowHex}`,
                }}
              />
              <span>
                {isPreview
                  ? '👁️ Xem trước món quà'
                  : wishes.length > 1
                  ? MODAL_LABELS.wishReader.letterCounter(
                      index + 1,
                      wishes.length
                    )
                  : MODAL_LABELS.wishReader.singleLetterBadge}
              </span>
            </div>

            {!hasPhotoSlideshow && anniversaryText && (
              <span className="wish-anniversary-chip glass">
                {anniversaryText}
              </span>
            )}
          </div>

          {hasPhotoSlideshow && (
            <div
              className="cinema-mobile-tabs"
              role="tablist"
              aria-label="Chế độ xem trên điện thoại"
            >
              <button
                type="button"
                className={`cinema-mobile-tab ${
                  mobileView === 'letter' ? 'active' : ''
                }`}
                onClick={() => setMobileView('letter')}
              >
                {COUPLE_EXPERIENCE_LABELS.mobileTabLetter}
              </button>
              <button
                type="button"
                className={`cinema-mobile-tab ${
                  mobileView === 'photos' ? 'active' : ''
                } ${photosStarted && !photosCompleted ? 'is-live' : ''}`}
                onClick={() => {
                  if (letterDone && !photosStarted) {
                    startPhotoAct(true);
                  } else {
                    setMobileView('photos');
                  }
                }}
              >
                {COUPLE_EXPERIENCE_LABELS.mobileTabPhotos}
              </button>
            </div>
          )}

          <button
            type="button"
            className="modal-close vintage-close-btn"
            aria-label={COMMON_LABELS.closeAria}
            disabled={isDeletingThis}
            onClick={() => {
              if (!isDeletingThis) onClose();
            }}
          >
            ✕
          </button>
        </div>

        {hasPhotoSlideshow && couplePhotos ? (
          <div className={`cinema-split-grid mobile-view-${mobileView}`}>
            <div className="cinema-photo-pane">
              <PhotoMemorySlideshow
                photos={couplePhotos}
                accentColor={colorSpec.hex}
                accentGlow={colorSpec.glowHex}
                anniversaryText={anniversaryText}
                active={photosStarted}
                onReturnToLetter={() => setMobileView('letter')}
                onSlideChange={handleSlideChange}
                onAllPhotosPresented={handleAllPhotosPresented}
              />
            </div>

            <div className="cinema-letter-pane">
              <VintageLetterPaper
                wishId={wish.id}
                authorName={wish.authorName}
                recipientName={wish.recipientName}
                message={wish.message}
                dateLabel={
                  wish.createdAt ? formatVietnameseDate(wish.createdAt) : ''
                }
                accentColor={colorSpec.hex}
                accentGlow={colorSpec.glowHex}
                voiceUrl={voiceUrl}
                onVoicePlayStateChange={onVoicePlayStateChange}
                onWritingCompleteChange={handleWritingCompleteChange}
              />
            </div>
          </div>
        ) : (
          <VintageLetterPaper
            wishId={wish.id}
            authorName={wish.authorName}
            recipientName={wish.recipientName}
            message={wish.message}
            dateLabel={
              wish.createdAt ? formatVietnameseDate(wish.createdAt) : ''
            }
            accentColor={colorSpec.hex}
            accentGlow={colorSpec.glowHex}
            voiceUrl={voiceUrl}
            onVoicePlayStateChange={onVoicePlayStateChange}
            onWritingCompleteChange={handleWritingCompleteChange}
          />
        )}

        {showFooter && (
          <div className="wish-reader-footer vintage-letter-footer wish-reveal-3">
            {wishes.length > 1 ? (
              <div className="wish-nav-group">
                <button
                  type="button"
                  className="btn glass btn-sm"
                  onClick={goPrev}
                >
                  {MODAL_LABELS.wishReader.prevBtn}
                </button>
                <button
                  type="button"
                  className="btn glass btn-sm"
                  onClick={goNext}
                >
                  {MODAL_LABELS.wishReader.nextBtn}
                </button>
              </div>
            ) : (
              <div />
            )}

            <div className="wish-footer-actions">
              {showFireworksBtn && onTriggerFireworks ? (
                <button
                  type="button"
                  className="btn btn-rose btn-sm fireworks-cta-btn"
                  onClick={() => {
                    if (!isPreview && wishId) {
                      markWishRead(wishId);
                    }
                    onClose();
                    onTriggerFireworks();
                  }}
                >
                  {COUPLE_EXPERIENCE_LABELS.fireworksBtn}
                </button>
              ) : hasPhotoSlideshow ? (
                !letterDone ? (
                  <span className="wish-footer-writing-hint">
                    {COUPLE_EXPERIENCE_LABELS.stepLetterWriting}
                  </span>
                ) : !photosStarted ? (
                  <button
                    type="button"
                    className="btn btn-gold btn-sm fireworks-cta-btn"
                    onClick={() => startPhotoAct(true)}
                  >
                    {COUPLE_EXPERIENCE_LABELS.stepStartPhotosBtn(photoCount)}
                  </button>
                ) : !photosCompleted ? (
                  <span className="wish-footer-writing-hint">
                    {COUPLE_EXPERIENCE_LABELS.stepPhotosPlaying(
                      slideIndex + 1,
                      photoCount
                    )}
                  </span>
                ) : isPreview ? (
                  <span className="wish-footer-writing-hint">
                    {COUPLE_EXPERIENCE_LABELS.stepPreviewDoneHint(photoCount)}
                  </span>
                ) : null
              ) : hasFireworksAction ? (
                <span className="wish-footer-writing-hint">
                  {COUPLE_EXPERIENCE_LABELS.stepLetterOnlyWriting}
                </span>
              ) : null}

              {showDeleteBtn && onDeleteWish && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={isDeletingThis}
                  onClick={() => onDeleteWish(wish.id)}
                >
                  {isDeletingThis
                    ? COMMON_LABELS.deletingBtn
                    : COMMON_LABELS.deleteBtn}
                </button>
              )}

              {onOpenReply && (
                <button
                  type="button"
                  className="btn btn-gold btn-sm"
                  onClick={() => {
                    onClose();
                    onOpenReply();
                  }}
                >
                  {MODAL_LABELS.wishReader.writeOwnWishBtn}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      {isDeletingThis && (
        <ModalBusyOverlay label={MODAL_LABELS.wishReader.deletingOverlay} />
      )}
    </div>
  );
}

/* ============================================================================
 * 4. Room Share Modal (Share current couple room link + QR)
 * ========================================================================== */
interface RoomShareModalProps {
  room: CoupleRoomSummary;
  onClose: () => void;
}

export function RoomShareModal({ room, onClose }: RoomShareModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const shareUrl = useMemo(() => buildShareUrl(`/c/${room.slug}`), [room.slug]);

  useEffect(() => {
    if (!shareUrl) return;
    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#08142b', light: '#fff9ee' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [shareUrl]);

  async function handleCopy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function handleDownloadQr(): void {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `noel-couple-${room.slug}.png`;
    a.click();
  }

  return (
    <div className="modal-backdrop">
      <div
        className="modal-card glass"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2>{MODAL_LABELS.roomShare.title}</h2>
            <p className="modal-subtitle">
              {room.senderName} ❤️ {room.receiverName}
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            aria-label={COMMON_LABELS.closeAria}
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="modal-body">
          <div className="share-success-box">
            {qrDataUrl && (
              <div className="qr-frame">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qrDataUrl} alt={COMMON_LABELS.qrAltCouple} />
              </div>
            )}

            <div className="share-link-row">
              <input type="text" readOnly value={shareUrl} />
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <div className="modal-actions">
            {qrDataUrl && (
              <button
                type="button"
                className="btn glass"
                onClick={handleDownloadQr}
              >
                {COMMON_LABELS.downloadQr}
              </button>
            )}
            <button type="button" className="btn btn-gold" onClick={handleCopy}>
              {copied ? COMMON_LABELS.copiedLink : COMMON_LABELS.copyLink}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * 5. Couple Room Lock Overlay (Countdown Timer or Anniversary PIN)
 * ========================================================================== */
interface RoomLockOverlayProps {
  slug: string;
  lockReason: 'time' | 'passcode';
  senderName: string;
  receiverName: string;
  title: string | null;
  unlockAt: string | null;
  onUnlocked: (room: CoupleRoomSummary, wishes: WishItem[]) => void;
  onTimeReached: () => void;
}

export function RoomLockOverlay({
  slug,
  lockReason,
  senderName,
  receiverName,
  title,
  unlockAt,
  onUnlocked,
  onTimeReached,
}: RoomLockOverlayProps) {
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [remainingMs, setRemainingMs] = useState(() =>
    unlockAt ? Math.max(0, new Date(unlockAt).getTime() - Date.now()) : 0
  );

  useBusyCursor(loading);

  useEffect(() => {
    if (lockReason !== 'time' || !unlockAt) return;
    const targetMs = new Date(unlockAt).getTime();
    const timer = window.setInterval(() => {
      const diff = Math.max(0, targetMs - Date.now());
      setRemainingMs(diff);
      if (diff <= 0) {
        window.clearInterval(timer);
        onTimeReached();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockReason, unlockAt, onTimeReached]);

  const totalSec = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  async function handleUnlock(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (loading) return;
    setError('');
    if (!passcode.trim()) {
      setError('Vui lòng nhập mật mã.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(slug)}/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = (await res.json()) as {
        locked?: boolean;
        room?: CoupleRoomSummary;
        wishes?: WishItem[];
        error?: string;
      };
      if (!res.ok || !data.room) {
        setError(data.error || 'Mật mã chưa chính xác.');
        setLoading(false);
        return;
      }
      onUnlocked(data.room, data.wishes ?? []);
    } catch {
      setError('Lỗi kết nối mạng. Thử lại nhé.');
      setLoading(false);
    }
  }

  return (
    <div className={`modal-backdrop lock-backdrop ${loading ? 'is-busy' : ''}`}>
      <div
        className="modal-card lock-card glass"
        role="dialog"
        aria-modal="true"
        aria-busy={loading}
      >
        <div className="modal-header lock-header">
          <div className="lock-header-inner">
            <div className="lock-icon">{lockReason === 'time' ? '⏳' : '🔐'}</div>
            <h2>
              {title || MODAL_LABELS.roomLock.defaultTitle(senderName, receiverName)}
            </h2>
          </div>
        </div>

        {lockReason === 'time' ? (
          <>
            <div className="modal-body lock-body">
              <p className="modal-subtitle">
                {MODAL_LABELS.roomLock.timeSubtitle(senderName, receiverName)}
              </p>
              <div className="countdown-grid">
                <div className="countdown-cell">
                  <strong>{String(days).padStart(2, '0')}</strong>
                  <span>Ngày</span>
                </div>
                <div className="countdown-cell">
                  <strong>{String(hours).padStart(2, '0')}</strong>
                  <span>Giờ</span>
                </div>
                <div className="countdown-cell">
                  <strong>{String(minutes).padStart(2, '0')}</strong>
                  <span>Phút</span>
                </div>
                <div className="countdown-cell">
                  <strong>{String(seconds).padStart(2, '0')}</strong>
                  <span>Giây</span>
                </div>
              </div>
            </div>
            <div className="modal-footer lock-footer">
              <Link href="/" className="link-toggle">
                {COMMON_LABELS.backToPublicTree}
              </Link>
            </div>
          </>
        ) : (
          <form className="modal-form" onSubmit={handleUnlock}>
            <div className="modal-body lock-body">
              <p className="modal-subtitle">
                {MODAL_LABELS.roomLock.passcodeSubtitle(senderName, receiverName)}
              </p>
              <fieldset className="modal-fieldset lock-fieldset" disabled={loading}>
                <label className="field">
                  <span>Nhập mật mã mở khóa</span>
                  <input
                    type="password"
                    inputMode="text"
                    autoFocus
                    maxLength={12}
                    placeholder="VD: ngày kỷ niệm..."
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                  />
                </label>
                {error && <p className="form-error">{error}</p>}
              </fieldset>
            </div>
            <div className="modal-footer lock-footer">
              <button
                type="submit"
                className="btn btn-gold lock-submit-btn"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <span className="btn-inline-spinner" aria-hidden="true" />
                    {MODAL_LABELS.roomLock.submittingBtn}
                  </>
                ) : (
                  MODAL_LABELS.roomLock.submitBtn
                )}
              </button>
              <Link href="/" className="link-toggle">
                {COMMON_LABELS.backToPublicTree}
              </Link>
            </div>
          </form>
        )}
      </div>
      {loading && (
        <ModalBusyOverlay label={MODAL_LABELS.roomLock.busyOverlay} />
      )}
    </div>
  );
}

/* ============================================================================
 * 5B. Fireworks Test Modal (Preview 10-color show + heart with custom days)
 * ========================================================================== */
const FIREWORKS_TEST_PRESETS = [100, 365, 500, 1000] as const;

interface FireworksTestModalProps {
  defaultDays?: number | null;
  defaultSenderName?: string;
  defaultReceiverName?: string;
  onClose: () => void;
  onLaunch: (payload: FireworksPreviewPayload) => void;
}

export function FireworksTestModal({
  defaultDays = null,
  defaultSenderName = '',
  defaultReceiverName = '',
  onClose,
  onLaunch,
}: FireworksTestModalProps) {
  const [daysInput, setDaysInput] = useState<string>(() =>
    defaultDays && defaultDays > 0 ? String(defaultDays) : '365'
  );
  const [senderNameInput, setSenderNameInput] = useState(defaultSenderName);
  const [receiverNameInput, setReceiverNameInput] = useState(
    defaultReceiverName
  );
  const [anniversaryDate, setAnniversaryDate] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [error, setError] = useState('');

  const trimmed = daysInput.trim();
  const parsedPreview =
    trimmed === ''
      ? null
      : /^\d+$/.test(trimmed)
        ? Number.parseInt(trimmed, 10)
        : Number.NaN;

  function handleSubmit(e: FormEvent): void {
    e.preventDefault();
    const cleanSender = senderNameInput.trim() || null;
    const cleanReceiver = receiverNameInput.trim() || null;

    if (trimmed === '') {
      setError('');
      onLaunch({
        days: null,
        senderName: cleanSender,
        receiverName: cleanReceiver,
      });
      onClose();
      return;
    }

    if (
      !/^\d+$/.test(trimmed) ||
      Number.isNaN(parsedPreview) ||
      parsedPreview === null ||
      parsedPreview < 1 ||
      parsedPreview > 99999
    ) {
      setError(
        'Vui lòng nhập số ngày nguyên từ 1 đến 99.999 (hoặc để trống để bắn chữ NOEL).'
      );
      return;
    }

    setError('');
    onLaunch({
      days: parsedPreview,
      senderName: cleanSender,
      receiverName: cleanReceiver,
    });
    onClose();
  }

  return (
    <div className="modal-backdrop">
      <div
        className="modal-card glass"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fw-test-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <button
            type="button"
            className="modal-close"
            aria-label={COMMON_LABELS.closeAria}
            onClick={onClose}
          >
            ✕
          </button>
          <h2 id="fw-test-modal-title">{MODAL_LABELS.fireworksTest.title}</h2>
          <p className="modal-subtitle">{MODAL_LABELS.fireworksTest.subtitle}</p>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="modal-body">
            <label className="field">
              <span>{MODAL_LABELS.fireworksTest.daysLabel}</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={5}
                autoFocus
                placeholder={MODAL_LABELS.fireworksTest.daysPlaceholder}
                value={daysInput}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/[^\d]/g, '').slice(0, 5);
                  setDaysInput(cleaned);
                  setAnniversaryDate('');
                  if (error) setError('');
                }}
              />
            </label>

            <div className="field">
              <span>Chọn nhanh mốc kỷ niệm</span>
              <div className="fw-preset-row">
                {FIREWORKS_TEST_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`fw-preset-chip ${
                      trimmed === String(preset) ? 'active' : ''
                    }`}
                    onClick={() => {
                      setDaysInput(String(preset));
                      setAnniversaryDate('');
                      setError('');
                    }}
                  >
                    ❤️ {preset} ngày
                  </button>
                ))}
                <button
                  type="button"
                  className={`fw-preset-chip ${trimmed === '' ? 'active' : ''}`}
                  onClick={() => {
                    setDaysInput('');
                    setAnniversaryDate('');
                    setError('');
                  }}
                >
                  🎄 Chúc Giáng Sinh
                </button>
              </div>
            </div>

            <div className="field">
              <span className="field-label">
                {MODAL_LABELS.fireworksTest.calendarHintLabel}
              </span>
              <div className="noel-datetime-trigger-row">
                <button
                  type="button"
                  className="noel-datetime-trigger"
                  onClick={() => setShowDatePicker(true)}
                >
                  <span>📅</span>
                  <span
                    className={
                      anniversaryDate
                        ? 'noel-datetime-value'
                        : 'noel-datetime-placeholder'
                    }
                  >
                    {anniversaryDate && parseIsoDateOnly(anniversaryDate)
                      ? `${formatDateDisplay(parseIsoDateOnly(anniversaryDate)!)} (${computeDaysTogether(anniversaryDate) ?? 1} ngày)`
                      : MODAL_LABELS.fireworksTest.calendarPlaceholder}
                  </span>
                </button>
                {anniversaryDate && (
                  <button
                    type="button"
                    className="noel-datetime-clear"
                    title="Xoá ngày đã chọn"
                    aria-label="Xoá ngày đã chọn"
                    onClick={() => setAnniversaryDate('')}
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            <div className="form-row-2">
              <label className="field">
                <span>{MODAL_LABELS.fireworksTest.senderNameLabel}</span>
                <input
                  type="text"
                  maxLength={40}
                  placeholder={MODAL_LABELS.fireworksTest.senderNamePlaceholder}
                  value={senderNameInput}
                  onChange={(e) => setSenderNameInput(e.target.value)}
                />
              </label>
              <label className="field">
                <span>{MODAL_LABELS.fireworksTest.receiverNameLabel}</span>
                <input
                  type="text"
                  maxLength={40}
                  placeholder={
                    MODAL_LABELS.fireworksTest.receiverNamePlaceholder
                  }
                  value={receiverNameInput}
                  onChange={(e) => setReceiverNameInput(e.target.value)}
                />
              </label>
            </div>

            <div className="modal-notice">
              <span>
                {trimmed === '' ? (
                  <>
                    🎄 Pháo hoa trên bầu trời sẽ vẽ:{' '}
                    <strong>Vòng nguyệt quế chúc Giáng Sinh</strong>
                  </>
                ) : (
                  <>
                    💖 Pháo hoa trên bầu trời sẽ vẽ:{' '}
                    <strong>
                      {parsedPreview && !Number.isNaN(parsedPreview)
                        ? `Trái tim ${parsedPreview} ngày`
                        : '—'}
                    </strong>
                  </>
                )}
                {(senderNameInput.trim() || receiverNameInput.trim()) && (
                  <>
                    {' '}
                    • Tên trên/dưới:{' '}
                    <strong>{senderNameInput.trim() || '—'}</strong> /{' '}
                    <strong>{receiverNameInput.trim() || '—'}</strong>
                  </>
                )}
              </span>
              <br />
              <span>{MODAL_LABELS.fireworksTest.note}</span>
            </div>

            {error && <p className="form-error">{error}</p>}
          </div>

          <div className="modal-footer">
            <div className="modal-actions">
              <button type="button" className="btn glass" onClick={onClose}>
                {COMMON_LABELS.cancel}
              </button>
              <button type="submit" className="btn btn-gold">
                {MODAL_LABELS.fireworksTest.submitBtn}
              </button>
            </div>
          </div>
        </form>
      </div>

      {showDatePicker && (
        <AnniversaryDateModal
          initialValue={anniversaryDate}
          onConfirm={(pickedIso) => {
            setAnniversaryDate(pickedIso);
            const computed = computeDaysTogether(pickedIso);
            if (computed !== null) {
              setDaysInput(String(Math.min(99999, Math.max(1, computed))));
            }
            setError('');
            setShowDatePicker(false);
          }}
          onClear={() => {
            setAnniversaryDate('');
            setShowDatePicker(false);
          }}
          onClose={() => setShowDatePicker(false)}
        />
      )}
    </div>
  );
}

/* ============================================================================
 * 6. Local Tree Photo Upload Modal (5x2 grid preview up to 10 photos)
 * ========================================================================== */
interface TreePhotoUploadModalProps {
  onClose: () => void;
  onApplyPhotos: (files: File[]) => Promise<void>;
}

export function TreePhotoUploadModal({
  onClose,
  onApplyPhotos,
}: TreePhotoUploadModalProps) {
  const [photos, setPhotos] = useState<CompressedPhotoResult[]>([]);
  const photosRef = useRef<CompressedPhotoResult[]>([]);
  const [compressing, setCompressing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');

  useBusyCursor(applying || compressing);

  function handleSafeClose(): void {
    if (applying) return;
    onClose();
  }

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    return () => {
      photosRef.current.forEach((p) => {
        if (p.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(p.previewUrl);
        }
      });
    };
  }, []);

  async function handleSelect(e: ChangeEvent<HTMLInputElement>): Promise<void> {
    const inputEl = e.currentTarget;
    const fileList = inputEl.files;
    if (!fileList?.length) return;
    setError('');
    setCompressing(true);

    try {
      const remaining = Math.max(0, MAX_UPLOAD_PHOTOS - photos.length);
      const picked = Array.from(fileList).slice(0, remaining);
      const compressed = await Promise.all(
        picked.map((file) => compressImageFile(file))
      );
      const valid = compressed.filter(
        (item): item is CompressedPhotoResult => item !== null
      );

      if (valid.length < picked.length) {
        setError(COMMON_LABELS.photoUnsupportedError);
      }

      if (valid.length > 0) {
        setPhotos((prev) => [...prev, ...valid].slice(0, MAX_UPLOAD_PHOTOS));
      }
    } catch {
      setError(COMMON_LABELS.photoProcessError);
    } finally {
      setCompressing(false);
      inputEl.value = '';
    }
  }

  function handleRemove(index: number): void {
    const removed = photos[index];
    if (removed?.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(removed.previewUrl);
    }
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleConfirm(): Promise<void> {
    if (!photos.length || applying || compressing) return;
    setApplying(true);
    try {
      await onApplyPhotos(photos.map((p) => p.file));
      setApplying(false);
      onClose();
    } catch {
      setError('Không thể treo ảnh lên cây thông. Thử lại nhé.');
      setApplying(false);
    }
  }

  return (
    <div className={`modal-backdrop ${applying ? 'is-busy' : ''}`}>
      <div
        className="modal-card modal-card-wide glass"
        role="dialog"
        aria-modal="true"
        aria-busy={applying}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2>{MODAL_LABELS.treePhotoUpload.title}</h2>
            <p className="modal-subtitle">
              {MODAL_LABELS.treePhotoUpload.subtitle}
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            aria-label={COMMON_LABELS.closeAria}
            disabled={applying}
            onClick={handleSafeClose}
          >
            ✕
          </button>
        </div>

        <div className="modal-body">
          <div className="modal-fieldset">
            <div className="field">
              <span>
                Đã chọn {photos.length}/{MAX_UPLOAD_PHOTOS} ảnh
              </span>
              <PhotoUploadGrid
                photos={photos}
                compressing={compressing}
                onSelectFiles={handleSelect}
                onRemovePhoto={handleRemove}
              />
            </div>

            {error && <p className="form-error">{error}</p>}
          </div>
        </div>

        <div className="modal-footer">
          <div className="modal-actions">
            <button
              type="button"
              className="btn glass"
              disabled={applying}
              onClick={handleSafeClose}
            >
              {COMMON_LABELS.cancel}
            </button>
            <button
              type="button"
              className="btn btn-gold"
              disabled={!photos.length || compressing || applying}
              onClick={handleConfirm}
            >
              {applying ? (
                <>
                  <span className="btn-inline-spinner" aria-hidden="true" />
                  {MODAL_LABELS.treePhotoUpload.submittingBtn}
                </>
              ) : (
                MODAL_LABELS.treePhotoUpload.submitBtn(photos.length)
              )}
            </button>
          </div>
        </div>
      </div>
      {applying && (
        <ModalBusyOverlay label={MODAL_LABELS.treePhotoUpload.busyOverlay} />
      )}
    </div>
  );
}

/* ============================================================================
 * 7. Admin Wishes Management Modal (Only accessible on /ad/giang)
 * ========================================================================== */
const ADMIN_COLLAPSE_MAX_LINES = ADMIN_UI_CONFIG.collapseMaxLines;

function AdminCollapsibleWishText({ text }: { text: string }) {
  const textRef = useRef<HTMLParagraphElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);

  const measureOverflow = useCallback(() => {
    const el = textRef.current;
    if (!el) return;
    if (!expanded) {
      setIsOverflowing(el.scrollHeight > el.clientHeight + 2);
    } else {
      const style = window.getComputedStyle(el);
      const lineHeight = Number.parseFloat(style.lineHeight) || 20;
      setIsOverflowing(
        el.scrollHeight > lineHeight * ADMIN_COLLAPSE_MAX_LINES + 4
      );
    }
  }, [expanded]);

  useLayoutEffect(() => {
    measureOverflow();
  }, [text, measureOverflow]);

  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => measureOverflow());
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', measureOverflow);
    return () => window.removeEventListener('resize', measureOverflow);
  }, [measureOverflow]);

  return (
    <div className="admin-wish-text-wrap">
      <p
        ref={textRef}
        className={`admin-wish-text ${!expanded ? 'is-clamped' : ''}`}
        style={
          {
            '--admin-clamp-lines': ADMIN_COLLAPSE_MAX_LINES,
          } as CSSProperties
        }
      >
        {text}
      </p>
      {(isOverflowing || expanded) && (
        <button
          type="button"
          className="admin-expand-btn"
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded
            ? MODAL_LABELS.adminWishes.collapseBtn
            : MODAL_LABELS.adminWishes.expandBtn}
        </button>
      )}
    </div>
  );
}

interface AdminWishRecord extends WishItem {
  roomSlug: string | null;
  roomLabel: string | null;
}

export type AdminDeleteScope = 'public' | 'couple' | 'all';

type PendingAdminDelete =
  | { kind: 'selected'; ids: string[] }
  | { kind: 'scope'; scope: AdminDeleteScope };

interface AdminWishesModalProps {
  adminToken: string;
  onClose: () => void;
  onWishesDeleted: (wishIds: string[], deletedScope?: AdminDeleteScope) => void;
}

export function AdminWishesModal({
  adminToken,
  onClose,
  onWishesDeleted,
}: AdminWishesModalProps) {
  const [items, setItems] = useState<AdminWishRecord[]>([]);
  const [coupleRoomsCount, setCoupleRoomsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [filter, setFilter] = useState<'all' | 'public' | 'couple'>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [pendingConfirm, setPendingConfirm] =
    useState<PendingAdminDelete | null>(null);
  const selectAllRef = useRef<HTMLInputElement | null>(null);

  const isAnyBusy = bulkBusy || deletingId !== null;
  useBusyCursor(isAnyBusy);

  function handleSafeClose(): void {
    if (isAnyBusy) return;
    onClose();
  }

  useEffect(() => {
    let cancelled = false;
    async function loadAll(): Promise<void> {
      setLoading(true);
      setError('');
      try {
        const res = await fetch('/api/admin/wishes', {
          headers: { 'x-admin-token': adminToken },
          cache: 'no-store',
        });
        const data = (await res.json()) as {
          wishes?: AdminWishRecord[];
          coupleRoomsCount?: number;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error || 'Không tải được danh sách điều ước.');
          setLoading(false);
          return;
        }
        const loaded = Array.isArray(data.wishes) ? data.wishes : [];
        setItems(loaded);
        setCoupleRoomsCount(
          typeof data.coupleRoomsCount === 'number'
            ? data.coupleRoomsCount
            : loaded.filter((w) => !w.isPublic).length
        );
        setLoading(false);
      } catch {
        if (!cancelled) {
          setError('Lỗi kết nối mạng khi tải danh sách điều ước.');
          setLoading(false);
        }
      }
    }
    loadAll();
    return () => {
      cancelled = true;
    };
  }, [adminToken]);

  const filtered = useMemo(() => {
    if (filter === 'public') return items.filter((w) => w.isPublic);
    if (filter === 'couple') return items.filter((w) => !w.isPublic);
    return items;
  }, [items, filter]);

  const publicCount = useMemo(
    () => items.filter((w) => w.isPublic).length,
    [items]
  );
  const coupleCount = items.length - publicCount;
  const effectiveCoupleTotal = Math.max(coupleCount, coupleRoomsCount);
  const hasAnyData = items.length > 0 || coupleRoomsCount > 0;

  const selectedInFiltered = useMemo(
    () => filtered.filter((item) => selectedIds.has(item.id)).map((item) => item.id),
    [filtered, selectedIds]
  );

  const allFilteredSelected =
    filtered.length > 0 && selectedInFiltered.length === filtered.length;
  const someFilteredSelected =
    selectedInFiltered.length > 0 && selectedInFiltered.length < filtered.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someFilteredSelected;
    }
  }, [someFilteredSelected]);

  function handleChangeFilter(next: 'all' | 'public' | 'couple'): void {
    setFilter(next);
    setSelectedIds(new Set());
    setPendingConfirm(null);
  }

  function handleToggleSelect(id: string): void {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setPendingConfirm((prev) => (prev?.kind === 'selected' ? null : prev));
  }

  function handleToggleSelectAll(): void {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((item) => item.id)));
    }
    setPendingConfirm((prev) => (prev?.kind === 'selected' ? null : prev));
  }

  async function handleDeleteSingle(id: string): Promise<void> {
    setError('');
    setStatusNotice('');
    setDeletingId(id);
    try {
      const res = await fetch(`/api/admin/wishes/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'x-admin-token': adminToken },
      });
      const data = (await res.json()) as {
        deleted?: boolean;
        deletedRooms?: number;
        error?: string;
      };
      if (!res.ok || !data.deleted) {
        setError(data.error || 'Không thể xóa điều ước này.');
        setDeletingId(null);
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== id));
      setSelectedIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      if (typeof data.deletedRooms === 'number' && data.deletedRooms > 0) {
        setCoupleRoomsCount((prev) => Math.max(0, prev - data.deletedRooms!));
      }
      onWishesDeleted([id]);
      setDeletingId(null);
    } catch {
      setError('Lỗi kết nối khi xóa điều ước.');
      setDeletingId(null);
    }
  }

  async function executeBulkDelete(action: PendingAdminDelete): Promise<void> {
    setError('');
    setStatusNotice('');
    setBulkBusy(true);

    try {
      const payload =
        action.kind === 'selected'
          ? { ids: action.ids }
          : { scope: action.scope };

      const res = await fetch('/api/admin/wishes', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-token': adminToken,
        },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        deleted?: boolean;
        deletedIds?: string[];
        deletedRooms?: number;
        scope?: AdminDeleteScope;
        error?: string;
      };

      if (!res.ok || !data.deleted) {
        setError(data.error || 'Không thể thực hiện thao tác xóa hàng loạt.');
        setBulkBusy(false);
        return;
      }

      if (action.kind === 'selected') {
        const deletedIds = Array.isArray(data.deletedIds)
          ? data.deletedIds
          : action.ids;
        const deletedSet = new Set(deletedIds);
        setItems((prev) => prev.filter((item) => !deletedSet.has(item.id)));
        setSelectedIds(new Set());
        if (typeof data.deletedRooms === 'number' && data.deletedRooms > 0) {
          setCoupleRoomsCount((prev) => Math.max(0, prev - data.deletedRooms!));
        }
        onWishesDeleted(deletedIds);
        setStatusNotice(
          data.deletedRooms
            ? `✓ Đã xóa ${deletedIds.length} mục đã chọn (kèm ${data.deletedRooms} phòng couple).`
            : `✓ Đã xóa ${deletedIds.length} mục đã chọn.`
        );
      } else if (action.scope === 'public') {
        setItems((prev) => prev.filter((item) => !item.isPublic));
        setSelectedIds(new Set());
        onWishesDeleted([], 'public');
        setStatusNotice('✓ Đã xóa hết toàn bộ điều ước ở Bầu trời chung.');
      } else if (action.scope === 'couple') {
        setItems((prev) => prev.filter((item) => item.isPublic));
        setCoupleRoomsCount(0);
        setSelectedIds(new Set());
        onWishesDeleted([], 'couple');
        setStatusNotice('✓ Đã xóa hết toàn bộ Phòng đôi, thư couple & ảnh kỷ niệm.');
      } else {
        setItems([]);
        setCoupleRoomsCount(0);
        setSelectedIds(new Set());
        onWishesDeleted([], 'all');
        setStatusNotice(
          '✓ Đã xóa TẤT CẢ điều ước công khai & phòng cặp đôi khỏi hệ thống.'
        );
      }

      setPendingConfirm(null);
      setBulkBusy(false);
    } catch {
      setError('Lỗi kết nối mạng khi xóa hàng loạt.');
      setBulkBusy(false);
    }
  }

  function getConfirmMessage(action: PendingAdminDelete): string {
    if (action.kind === 'selected') {
      return `Xác nhận xóa ${action.ids.length} mục đang chọn? (Nếu là thư phòng đôi, link phòng & ảnh kỷ niệm đi kèm cũng sẽ bị xóa.)`;
    }
    if (action.scope === 'public') {
      return `Xác nhận xóa HẾT toàn bộ ${publicCount} điều ước ở Bầu trời chung? Hành động này không thể hoàn tác.`;
    }
    if (action.scope === 'couple') {
      return `Xác nhận xóa HẾT toàn bộ Phòng đôi (${effectiveCoupleTotal} phòng/thư couple kèm ảnh kỷ niệm)? Hành động này không thể hoàn tác.`;
    }
    return `Xác nhận xóa TẤT CẢ điều ước công khai (${publicCount}) và toàn bộ Phòng đôi (${effectiveCoupleTotal} phòng kèm ảnh kỷ niệm)? Hành động này không thể hoàn tác.`;
  }

  return (
    <div className={`modal-backdrop ${isAnyBusy ? 'is-busy' : ''}`}>
      <div
        className="modal-card modal-card-wide admin-modal-card glass"
        role="dialog"
        aria-modal="true"
        aria-busy={isAnyBusy}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header admin-modal-header">
          <div className="admin-header-top">
            <div>
              <h2>{MODAL_LABELS.adminWishes.title}</h2>
              <p className="modal-subtitle">
                {MODAL_LABELS.adminWishes.subtitle(
                  items.length,
                  publicCount,
                  coupleCount,
                  coupleRoomsCount
                )}
              </p>
            </div>
            <button
              type="button"
              className="modal-close"
              aria-label={COMMON_LABELS.closeAria}
              disabled={isAnyBusy}
              onClick={handleSafeClose}
            >
              ✕
            </button>
          </div>

          <div className="admin-tabs">
            <button
              type="button"
              className={`admin-tab ${filter === 'all' ? 'active' : ''}`}
              onClick={() => handleChangeFilter('all')}
            >
              Tất cả ({items.length})
            </button>
            <button
              type="button"
              className={`admin-tab ${filter === 'public' ? 'active' : ''}`}
              onClick={() => handleChangeFilter('public')}
            >
              ✨ Bầu trời chung ({publicCount})
            </button>
            <button
              type="button"
              className={`admin-tab ${filter === 'couple' ? 'active' : ''}`}
              onClick={() => handleChangeFilter('couple')}
            >
              💌 Phòng đôi ({effectiveCoupleTotal})
            </button>
          </div>
        </div>

        <div className="modal-body admin-modal-body">
          {statusNotice && <p className="admin-status-notice">{statusNotice}</p>}
          {error && <p className="form-error">{error}</p>}

          {loading ? (
            <p className="admin-empty">{MODAL_LABELS.adminWishes.loadingText}</p>
          ) : filtered.length === 0 ? (
            <p className="admin-empty">
              {filter === 'couple' && coupleRoomsCount > 0
                ? MODAL_LABELS.adminWishes.emptyOrphanRoomsText(coupleRoomsCount)
                : MODAL_LABELS.adminWishes.emptyText}
            </p>
          ) : (
            <div className="admin-wish-list">
              {filtered.map((item) => {
                const spec =
                  STAR_COLOR_SPECS[item.starColor] ?? STAR_COLOR_SPECS.gold;
                const isBusy = deletingId === item.id || bulkBusy;
                const isSelected = selectedIds.has(item.id);
                return (
                  <div
                    className={`admin-wish-row ${isSelected ? 'is-selected' : ''}`}
                    key={item.id}
                  >
                    <label className="admin-checkbox-cell">
                      <input
                        type="checkbox"
                        className="admin-checkbox"
                        checked={isSelected}
                        disabled={bulkBusy}
                        aria-label={`Chọn điều ước của ${item.authorName}`}
                        onChange={() => handleToggleSelect(item.id)}
                      />
                    </label>

                    <div className="admin-wish-main">
                      <div className="admin-wish-meta">
                        <span
                          className="color-dot"
                          style={{
                            background: spec.hex,
                            boxShadow: `0 0 8px ${spec.glowHex}`,
                          }}
                        />
                        <strong>
                          {item.recipientName
                            ? `${item.authorName} → ${item.recipientName}`
                            : item.authorName}
                        </strong>
                        {item.roomSlug ? (
                          <Link
                            href={`/c/${item.roomSlug}`}
                            className="admin-room-chip"
                            title={`/c/${item.roomSlug}`}
                            onClick={onClose}
                          >
                            💌 /c/{item.roomSlug}
                          </Link>
                        ) : (
                          <span className="admin-public-chip">Công khai</span>
                        )}
                        <span className="wish-date">
                          {formatVietnameseDate(item.createdAt)}
                        </span>
                      </div>

                      <AdminCollapsibleWishText text={item.message} />
                    </div>

                    <button
                      type="button"
                      className="btn btn-danger btn-sm admin-del-btn"
                      disabled={isBusy}
                      onClick={() => handleDeleteSingle(item.id)}
                    >
                      {deletingId === item.id
                        ? COMMON_LABELS.deletingBtn
                        : COMMON_LABELS.deleteBtn}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {!loading && (
          <div className="modal-footer admin-modal-footer">
            {pendingConfirm && (
              <div className="admin-confirm-bar" role="alert">
                <p className="admin-confirm-text">
                  ⚠️ {getConfirmMessage(pendingConfirm)}
                </p>
                <div className="admin-confirm-actions">
                  <button
                    type="button"
                    className="btn glass btn-sm"
                    disabled={bulkBusy}
                    onClick={() => setPendingConfirm(null)}
                  >
                    {COMMON_LABELS.cancel}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={bulkBusy}
                    onClick={() => executeBulkDelete(pendingConfirm)}
                  >
                    {bulkBusy ? COMMON_LABELS.deletingBtn : '✓ Xác nhận xóa'}
                  </button>
                </div>
              </div>
            )}

            <div className="admin-bulk-toolbar">
              <div className="admin-bulk-row">
                <label
                  className={`admin-select-all ${
                    filtered.length === 0 ? 'is-disabled' : ''
                  }`}
                >
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    className="admin-checkbox"
                    checked={allFilteredSelected}
                    disabled={filtered.length === 0 || bulkBusy}
                    onChange={handleToggleSelectAll}
                  />
                  <span>
                    Chọn tất cả ({selectedInFiltered.length}/{filtered.length})
                  </span>
                </label>

                {selectedInFiltered.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={bulkBusy}
                    onClick={() =>
                      setPendingConfirm({
                        kind: 'selected',
                        ids: selectedInFiltered,
                      })
                    }
                  >
                    🗑️ Xóa đã chọn ({selectedInFiltered.length})
                  </button>
                )}
              </div>

              <div className="admin-bulk-row admin-bulk-danger-group">
                {(filter === 'all' || filter === 'public') && (
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    disabled={publicCount === 0 || bulkBusy}
                    onClick={() =>
                      setPendingConfirm({ kind: 'scope', scope: 'public' })
                    }
                  >
                    🧹 Xóa hết Bầu trời chung ({publicCount})
                  </button>
                )}

                {(filter === 'all' || filter === 'couple') && (
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    disabled={effectiveCoupleTotal === 0 || bulkBusy}
                    onClick={() =>
                      setPendingConfirm({ kind: 'scope', scope: 'couple' })
                    }
                  >
                    🧹 Xóa hết Phòng đôi ({effectiveCoupleTotal})
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={!hasAnyData || bulkBusy}
                  onClick={() =>
                    setPendingConfirm({ kind: 'scope', scope: 'all' })
                  }
                >
                  💥 Xóa tất cả (Điều ước &amp; Couple)
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      {bulkBusy && (
        <ModalBusyOverlay label={MODAL_LABELS.adminWishes.deletingOverlay} />
      )}
    </div>
  );
}

