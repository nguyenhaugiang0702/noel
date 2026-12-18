import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';

const SLUG_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export function generateRoomSlug(length = 9): string {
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

export function checkRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const timestamps = (rateLimitStore.get(bucketKey) ?? []).filter(
    (ts) => ts > cutoff
  );

  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateLimitStore.set(bucketKey, timestamps);
    return { allowed: false, retryAfterSec };
  }

  timestamps.push(now);
  rateLimitStore.set(bucketKey, timestamps);

  // Prevent unbounded growth under heavy public traffic
  if (rateLimitStore.size > 4000) {
    for (const [k, list] of rateLimitStore.entries()) {
      if (!list.length || list[list.length - 1] <= cutoff) {
        rateLimitStore.delete(k);
      }
    }
  }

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

