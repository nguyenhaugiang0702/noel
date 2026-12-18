import { getSupabaseAdmin } from './supabaseAdmin';
import {
  type CouplePhotoItem,
  type CoupleRoomSummary,
  type StarColor,
  type WishItem,
  isValidStarColor,
} from './wishTypes';

export interface DbCoupleRoomRow {
  id: string;
  slug: string;
  sender_name: string;
  receiver_name: string;
  title: string | null;
  passcode_hash: string | null;
  unlock_at: string | null;
  photo_urls: unknown;
  created_at: string;
}

export interface DbWishRow {
  id: string;
  room_id: string | null;
  author_name: string;
  recipient_name: string | null;
  message: string;
  star_color: string;
  is_public: boolean;
  created_at: string;
}

export function parsePhotoUrls(raw: unknown): CouplePhotoItem[] {
  if (!Array.isArray(raw)) return [];
  const items: CouplePhotoItem[] = [];
  for (const entry of raw) {
    if (
      entry &&
      typeof entry === 'object' &&
      'url' in entry &&
      typeof (entry as { url?: unknown }).url === 'string'
    ) {
      const e = entry as { url: string; title?: unknown; aspect?: unknown };
      items.push({
        url: e.url,
        title: typeof e.title === 'string' && e.title.trim() ? e.title.trim() : 'Kỷ niệm Giáng Sinh',
        aspect:
          typeof e.aspect === 'number' && Number.isFinite(e.aspect) && e.aspect > 0.2 && e.aspect < 4
            ? e.aspect
            : 0.8,
      });
    }
  }
  return items;
}

export function mapRoomRow(row: DbCoupleRoomRow): CoupleRoomSummary {
  return {
    slug: row.slug,
    senderName: row.sender_name,
    receiverName: row.receiver_name,
    title: row.title,
    hasPasscode: Boolean(row.passcode_hash),
    unlockAt: row.unlock_at,
    photoUrls: parsePhotoUrls(row.photo_urls),
    createdAt: row.created_at,
  };
}

export function mapWishRow(row: DbWishRow): WishItem {
  const starColor: StarColor = isValidStarColor(row.star_color)
    ? row.star_color
    : 'gold';
  return {
    id: row.id,
    authorName: row.author_name,
    recipientName: row.recipient_name,
    message: row.message,
    starColor,
    isPublic: row.is_public,
    createdAt: row.created_at,
  };
}

export async function fetchRoomBySlug(
  slug: string
): Promise<DbCoupleRoomRow | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('couple_rooms')
    .select('*')
    .eq('slug', slug.toLowerCase())
    .maybeSingle();

  if (error || !data) return null;
  return data as DbCoupleRoomRow;
}

export async function fetchRoomWishes(roomId: string): Promise<WishItem[]> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('wishes')
    .select('*')
    .eq('room_id', roomId)
    .order('created_at', { ascending: false })
    .limit(40);

  if (error || !data) return [];
  return (data as DbWishRow[]).map(mapWishRow);
}

