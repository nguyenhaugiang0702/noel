import { type NextRequest, NextResponse } from 'next/server';
import {
  getSupabaseAdmin,
  getSupabaseConfigError,
  isSupabaseConfigured,
} from '../../../../lib/supabaseAdmin';
import { verifyAdminToken } from '../../../../lib/security';
import { type DbWishRow, mapWishRow } from '../../../../lib/roomDb';
import type { WishItem } from '../../../../lib/wishTypes';

export const dynamic = 'force-dynamic';

export interface AdminWishEntry extends WishItem {
  roomSlug: string | null;
  roomLabel: string | null;
}

export async function GET(req: NextRequest) {
  if (!verifyAdminToken(req.headers.get('x-admin-token'))) {
    return NextResponse.json(
      { error: 'Không có quyền truy cập quản trị.' },
      { status: 401 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { configured: false, error: getSupabaseConfigError(), wishes: [] },
      { status: 503 }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { configured: false, error: 'Chưa thể kết nối Supabase.', wishes: [] },
      { status: 503 }
    );
  }

  const { data: wishRows, error: wishErr } = await supabase
    .from('wishes')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(120);

  if (wishErr) {
    console.error('[GET /api/admin/wishes]', wishErr.message);
    return NextResponse.json(
      { error: 'Không thể tải danh sách điều ước.' },
      { status: 500 }
    );
  }

  const rows = (wishRows ?? []) as DbWishRow[];
  const roomIds = Array.from(
    new Set(rows.map((r) => r.room_id).filter((id): id is string => Boolean(id)))
  );

  const roomMap = new Map<string, { slug: string; label: string }>();
  if (roomIds.length > 0) {
    const { data: roomRows } = await supabase
      .from('couple_rooms')
      .select('id, slug, sender_name, receiver_name')
      .in('id', roomIds);

    if (Array.isArray(roomRows)) {
      for (const r of roomRows as Array<{
        id: string;
        slug: string;
        sender_name: string;
        receiver_name: string;
      }>) {
        roomMap.set(r.id, {
          slug: r.slug,
          label: `${r.sender_name} ♥ ${r.receiver_name}`,
        });
      }
    }
  }

  const wishes: AdminWishEntry[] = rows.map((row) => {
    const mapped = mapWishRow(row);
    const roomInfo = row.room_id ? roomMap.get(row.room_id) : undefined;
    return {
      ...mapped,
      roomSlug: roomInfo?.slug ?? null,
      roomLabel: roomInfo?.label ?? null,
    };
  });

  return NextResponse.json({ configured: true, wishes });
}

