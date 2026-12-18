import crypto from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import { COUPLE_ROOM_CONFIG, RATE_LIMIT_DEFAULTS } from '../config/constants';

const SLUG_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

function parsePositiveIntEnv(
  raw: string | undefined,
  fallback: number
): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Centralized anti-spam rate-limit rules (maxRequests configurable via env).
 */
export const RATE_LIMIT_CONFIG = {
  /** Tạo link cặp đôi (POST /api/rooms): mặc định 5 lượt / 1 giờ */
  createRoom: {
    get maxRequests(): number {
      return parsePositiveIntEnv(
        process.env.RATE_LIMIT_CREATE_ROOM_MAX,
        RATE_LIMIT_DEFAULTS.createRoomMax
      );
    },
    windowMs: RATE_LIMIT_DEFAULTS.createRoomWindowMs,
  },
  /** Thả điều ước công khai (POST /api/public-wishes): mặc định 5 lượt / 1 giờ */
  publicWish: {
    get maxRequests(): number {
      return parsePositiveIntEnv(
        process.env.RATE_LIMIT_PUBLIC_WISH_MAX,
        RATE_LIMIT_DEFAULTS.publicWishMax
      );
    },
    windowMs: RATE_LIMIT_DEFAULTS.publicWishWindowMs,
  },
  /** Thử nhập mật mã phòng đôi (POST /api/rooms/[slug]/unlock): mặc định 12 lượt / 15 phút */
  roomUnlock: {
    get maxRequests(): number {
      return parsePositiveIntEnv(
        process.env.RATE_LIMIT_ROOM_UNLOCK_MAX,
        RATE_LIMIT_DEFAULTS.roomUnlockMax
      );
    },
    windowMs: RATE_LIMIT_DEFAULTS.roomUnlockWindowMs,
  },
} as const;

export const CLIENT_ID_COOKIE_NAME = 'noel_cid';

export function generateRoomSlug(
  length: number = COUPLE_ROOM_CONFIG.slugLength
): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += SLUG_ALPHABET[bytes[i] % SLUG_ALPHABET.length];
  }
  return out;
}

export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9_-]{5,24}$/i.test(slug);
}

export function isValidUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    id
  );
}

export function createAdminToken(): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update('noel-3d-admin-giang-v1')
    .digest('hex');
}

export function verifyAdminToken(token: string | null | undefined): boolean {
  if (!token) return false;
  const expected = createAdminToken();
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeMultilineText(
  value: unknown,
  maxLength: number
): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLength);
}

/**
 * Hashes a couple room passcode with a per-room random salt using scrypt.
 */
export function hashPasscode(passcode: string): string {
  const clean = passcode.trim();
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(clean, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasscode(passcode: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const derived = crypto.scryptSync(passcode.trim(), salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function getSigningSecret(): string {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    'noel-3d-local-fallback-secret'
  );
}

export function getUnlockCookieName(slug: string): string {
  return `noel_unlock_${slug.toLowerCase()}`;
}

export function createUnlockToken(slug: string, passcodeHash: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`unlock:${slug.toLowerCase()}:${passcodeHash}`)
    .digest('hex');
}

export function verifyUnlockToken(
  slug: string,
  passcodeHash: string,
  token: string | undefined
): boolean {
  if (!token) return false;
  const expected = createUnlockToken(slug, passcodeHash);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Lightweight sliding-window rate limiter per IP + bucket to deter spam on public endpoints.
 */
const rateLimitStore = new Map<string, number[]>();

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  return realIp || 'unknown';
}

export function hashClientIp(ip: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`ip:${ip}`)
    .digest('hex')
    .slice(0, 20);
}

function signClientDeviceId(id: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`noel-cid:${id}`)
    .digest('hex')
    .slice(0, 24);
}

/**
 * Resolves a tamper-proof signed HttpOnly device identifier cookie so rate limits
 * still hold even if a user switches between Wi-Fi and 4G.
 */
export function resolveClientDeviceId(req: NextRequest): {
  deviceId: string;
  signedCookieValue: string;
  isNew: boolean;
} {
  const raw = req.cookies.get(CLIENT_ID_COOKIE_NAME)?.value;
  if (raw) {
    const parts = raw.split('.');
    if (parts.length === 2) {
      const [id, sig] = parts;
      if (/^[0-9a-f]{16}$/.test(id) && /^[0-9a-f]{24}$/.test(sig)) {
        const expected = signClientDeviceId(id);
        const a = Buffer.from(sig);
        const b = Buffer.from(expected);
        if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
          return { deviceId: id, signedCookieValue: raw, isNew: false };
        }
      }
    }
  }

  const freshId = crypto.randomBytes(8).toString('hex');
  const freshSig = signClientDeviceId(freshId);
  return {
    deviceId: freshId,
    signedCookieValue: `${freshId}.${freshSig}`,
    isNew: true,
  };
}

export function attachClientDeviceCookie(
  response: NextResponse,
  signedCookieValue: string
): NextResponse {
  response.cookies.set(CLIENT_ID_COOKIE_NAME, signedCookieValue, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
  return response;
}

export function peekInMemoryRateLimit(
  bucketKeys: readonly string[],
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number; remaining: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  let maxCount = 0;
  let longestRetrySec = 0;

  for (const key of bucketKeys) {
    const timestamps = (rateLimitStore.get(key) ?? []).filter(
      (ts) => ts > cutoff
    );
    if (timestamps.length) {
      rateLimitStore.set(key, timestamps);
    } else {
      rateLimitStore.delete(key);
    }

    if (timestamps.length > maxCount) {
      maxCount = timestamps.length;
    }

    if (timestamps.length >= maxRequests) {
      const blockingTs =
        timestamps[timestamps.length - maxRequests] ?? timestamps[0] ?? now;
      const retrySec = Math.max(
        1,
        Math.ceil((blockingTs + windowMs - now) / 1000)
      );
      if (retrySec > longestRetrySec) {
        longestRetrySec = retrySec;
      }
    }
  }

  if (longestRetrySec > 0) {
    return { allowed: false, retryAfterSec: longestRetrySec, remaining: 0 };
  }

  return {
    allowed: true,
    retryAfterSec: 0,
    remaining: Math.max(0, maxRequests - maxCount),
  };
}

export function recordInMemoryRateLimit(
  bucketKeys: readonly string[],
  windowMs: number
): void {
  const now = Date.now();
  const cutoff = now - windowMs;

  for (const key of bucketKeys) {
    const timestamps = (rateLimitStore.get(key) ?? []).filter(
      (ts) => ts > cutoff
    );
    timestamps.push(now);
    rateLimitStore.set(key, timestamps);
  }

  if (rateLimitStore.size > 4000) {
    for (const [k, list] of rateLimitStore.entries()) {
      if (!list.length || list[list.length - 1] <= cutoff) {
        rateLimitStore.delete(k);
      }
    }
  }
}

export function checkRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const res = peekInMemoryRateLimit([bucketKey], maxRequests, windowMs);
  if (!res.allowed) {
    return { allowed: false, retryAfterSec: res.retryAfterSec };
  }
  recordInMemoryRateLimit([bucketKey], windowMs);
  return { allowed: true, retryAfterSec: 0 };
}

/**
 * Basic public-sky spam & link guard to keep public wishes sweet and clean.
 */
export function containsBlockedPublicContent(text: string): boolean {
  const lower = text.toLowerCase();
  // Block raw URLs / spam links on the public sky
  if (/(https?:\/\/|www\.|\.com\/|\.vn\/|t\.me\/|bit\.ly)/i.test(lower)) {
    return true;
  }
  const banned = ['địt', 'đụ', 'lồn', 'cặc', 'buồi', 'đm ', 'vcl', 'fuck', 'shit'];
  return banned.some((w) => lower.includes(w));
}

