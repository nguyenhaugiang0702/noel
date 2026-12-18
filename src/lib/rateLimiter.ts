import { type NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from './supabaseAdmin';
import {
  attachClientDeviceCookie,
  getClientIp,
  hashClientIp,
  peekInMemoryRateLimit,
  recordInMemoryRateLimit,
  resolveClientDeviceId,
} from './security';

export interface RateLimitRule {
  maxRequests: number;
  windowMs: number;
}

export interface RateLimitGuard {
  allowed: boolean;
  retryAfterSec: number;
  remaining: number;
  recordUsage: () => Promise<void>;
  applyCookie: (response: NextResponse) => NextResponse;
}

interface RateLimitRow {
  bucket_key: string;
  created_at: string;
}

const STALE_RETENTION_MS = 2 * 60 * 60 * 1000;
let warnedMissingTable = false;

export function formatRetryAfterVietnamese(retryAfterSec: number): string {
  if (retryAfterSec < 60) {
    return `${Math.max(1, Math.ceil(retryAfterSec))} giây`;
  }
  return `${Math.max(1, Math.ceil(retryAfterSec / 60))} phút`;
}

export function createRateLimitResponse(
  guard: RateLimitGuard,
  message: string
): NextResponse {
  const response = NextResponse.json(
    {
      error: message,
      retryAfterSec: guard.retryAfterSec,
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(Math.max(1, guard.retryAfterSec)),
      },
    }
  );
  return guard.applyCookie(response);
}

/**
 * Dual-layer sliding-window rate limiter combining:
 * 1. Persistent Supabase `rate_limit_events` table (survives Vercel serverless cold starts)
 * 2. Dual identity keys: hashed client IP + signed HttpOnly device cookie
 * 3. Automatic fallback to in-memory sliding window if Supabase table isn't created yet
 */
export async function checkPersistentRateLimit(
  req: NextRequest,
  scope: string,
  rule: RateLimitRule
): Promise<RateLimitGuard> {
  const ip = getClientIp(req);
  const ipHash = hashClientIp(ip);
  const device = resolveClientDeviceId(req);

  const bucketKeys = [
    `${scope}:cid:${device.deviceId}`,
    `${scope}:ip:${ipHash}`,
  ];

  const applyCookie = (response: NextResponse): NextResponse =>
    device.isNew
      ? attachClientDeviceCookie(response, device.signedCookieValue)
      : response;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    const mem = peekInMemoryRateLimit(bucketKeys, rule.maxRequests, rule.windowMs);
    return {
      allowed: mem.allowed,
      retryAfterSec: mem.retryAfterSec,
      remaining: mem.remaining,
      recordUsage: async () => {
        recordInMemoryRateLimit(bucketKeys, rule.windowMs);
      },
      applyCookie,
    };
  }

  const now = Date.now();
  const cutoffIso = new Date(now - rule.windowMs).toISOString();

  const { data, error } = await supabase
    .from('rate_limit_events')
    .select('bucket_key, created_at')
    .in('bucket_key', bucketKeys)
    .gte('created_at', cutoffIso)
    .order('created_at', { ascending: true });

  if (error) {
    if (!warnedMissingTable) {
      warnedMissingTable = true;
      console.warn(
        '[rateLimiter] Supabase rate_limit_events unavailable, falling back to in-memory limiter:',
        error.message
      );
    }
    const mem = peekInMemoryRateLimit(bucketKeys, rule.maxRequests, rule.windowMs);
    return {
      allowed: mem.allowed,
      retryAfterSec: mem.retryAfterSec,
      remaining: mem.remaining,
      recordUsage: async () => {
        recordInMemoryRateLimit(bucketKeys, rule.windowMs);
      },
      applyCookie,
    };
  }

  const rows = (data ?? []) as RateLimitRow[];
  const byBucket = new Map<string, number[]>();
  for (const key of bucketKeys) {
    byBucket.set(key, []);
  }
  for (const row of rows) {
    const ts = new Date(row.created_at).getTime();
    if (!Number.isNaN(ts)) {
      byBucket.get(row.bucket_key)?.push(ts);
    }
  }

  let maxCount = 0;
  let longestRetrySec = 0;

  for (const timestamps of byBucket.values()) {
    if (timestamps.length > maxCount) {
      maxCount = timestamps.length;
    }
    if (timestamps.length >= rule.maxRequests) {
      const blockingTs =
        timestamps[timestamps.length - rule.maxRequests] ?? timestamps[0] ?? now;
      const retrySec = Math.max(
        1,
        Math.ceil((blockingTs + rule.windowMs - now) / 1000)
      );
      if (retrySec > longestRetrySec) {
        longestRetrySec = retrySec;
      }
    }
  }

  const recordUsage = async (): Promise<void> => {
    const { error: insertErr } = await supabase
      .from('rate_limit_events')
      .insert(bucketKeys.map((bucket_key) => ({ bucket_key })));

    if (insertErr) {
      recordInMemoryRateLimit(bucketKeys, rule.windowMs);
      return;
    }

    // Opportunistic cleanup (~12% of writes) to keep the rate_limit_events table tiny
    if (Math.random() < 0.12) {
      const staleIso = new Date(
        Date.now() - Math.max(rule.windowMs, STALE_RETENTION_MS)
      ).toISOString();
      await supabase
        .from('rate_limit_events')
        .delete()
        .lt('created_at', staleIso);
    }
  };

  if (longestRetrySec > 0) {
    return {
      allowed: false,
      retryAfterSec: longestRetrySec,
      remaining: 0,
      recordUsage,
      applyCookie,
    };
  }

  return {
    allowed: true,
    retryAfterSec: 0,
    remaining: Math.max(0, rule.maxRequests - maxCount),
    recordUsage,
    applyCookie,
  };
}
