import { type SupabaseClient, createClient } from '@supabase/supabase-js';

let cachedAdminClient: SupabaseClient | null = null;
let cachedKeySignature = '';

function isPlaceholder(value: string | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return (
    trimmed.includes('your-project-id') ||
    trimmed.includes('your-supabase-service-role-key') ||
    trimmed.startsWith('REPLACE_')
  );
}

export function isUsingPublishableKeyMistake(): boolean {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  return serviceKey.startsWith('sb_publishable_');
}

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (isPlaceholder(url) || isPlaceholder(serviceKey)) return false;
  if (isUsingPublishableKeyMistake()) return false;
  try {
    const parsed = new URL(url!.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getSupabaseConfigError(): string {
  if (isUsingPublishableKeyMistake()) {
    return 'Bạn đang dán nhầm Publishable key (sb_publishable_...) vào SUPABASE_SERVICE_ROLE_KEY. Hãy đổi sang Secret key (sb_secret_...) hoặc legacy service_role key trong .env.local nhé!';
  }
  return 'Chưa cấu hình khóa Supabase trong .env.local (NEXT_PUBLIC_SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY).';
}

/**
 * Returns a server-only Supabase admin client using SUPABASE_SERVICE_ROLE_KEY.
 * Returns null gracefully when Supabase environment variables have not been set yet.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!.trim();
  const signature = `${url}|${serviceKey.slice(0, 12)}`;

  if (cachedAdminClient && cachedKeySignature === signature) {
    return cachedAdminClient;
  }

  cachedAdminClient = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  cachedKeySignature = signature;
  return cachedAdminClient;
}

