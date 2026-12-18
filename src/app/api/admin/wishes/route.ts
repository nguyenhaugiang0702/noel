import { type NextRequest, NextResponse } from 'next/server';
import {
  getSupabaseAdmin,
  getSupabaseConfigError,
  isSupabaseConfigured,
} from '../../../../lib/supabaseAdmin';
import { isValidUuid, verifyAdminToken } from '../../../../lib/security';
import { type DbWishRow, mapWishRow } from '../../../../lib/roomDb';
import {
  cleanupOrphanedCoupleRooms,
  deleteAllCoupleRoomsAndWishes,
} from '../../../../lib/adminCleanup';
import { ADMIN_UI_CONFIG } from '../../../../config/constants';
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

  const [wishResult, roomCountResult] = await Promise.all([
    supabase
      .from('wishes')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(ADMIN_UI_CONFIG.maxFetchWishes),
    supabase
      .from('couple_rooms')
      .select('id', { count: 'exact', head: true }),
  ]);

  if (wishResult.error) {
    console.error('[GET /api/admin/wishes]', wishResult.error.message);
    return NextResponse.json(
      { error: 'Không thể tải danh sách điều ước.' },
      { status: 500 }
    );
  }

  const rows = (wishResult.data ?? []) as DbWishRow[];
  const roomIds = Array.from(
    new Set(rows.map((r) => r.room_id).filter((id): id is string => Boolean(id)))
  );

  const roomMap = new Map<string, { slug: string; label: string }>();
  if (roomIds.length > 0) {
    const CHUNK_SIZE = 100;
    for (let i = 0; i < roomIds.length; i += CHUNK_SIZE) {
      const batch = roomIds.slice(i, i + CHUNK_SIZE);
      const { data: roomRows } = await supabase
        .from('couple_rooms')
        .select('id, slug, sender_name, receiver_name')
        .in('id', batch);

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

  return NextResponse.json({
    configured: true,
    wishes,
    coupleRoomsCount: roomCountResult.count ?? roomMap.size,
  });
}

type BulkDeleteScope = 'public' | 'couple' | 'all';

function isBulkDeleteScope(value: unknown): value is BulkDeleteScope {
  return value === 'public' || value === 'couple' || value === 'all';
}

export async function DELETE(req: NextRequest) {
  if (!verifyAdminToken(req.headers.get('x-admin-token'))) {
    return NextResponse.json(
      { error: 'Không có quyền xóa dữ liệu quản trị.' },
      { status: 401 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: getSupabaseConfigError() },
      { status: 503 }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: 'Không thể kết nối Supabase.' },
      { status: 503 }
    );
  }

  let body: { ids?: unknown; scope?: unknown };
  try {
    body = (await req.json()) as { ids?: unknown; scope?: unknown };
  } catch {
    return NextResponse.json(
      { error: 'Dữ liệu yêu cầu xóa không hợp lệ.' },
      { status: 400 }
    );
  }

  // Mode 1: Bulk delete by scope ('public' | 'couple' | 'all')
  if (body.scope !== undefined) {
    if (!isBulkDeleteScope(body.scope)) {
      return NextResponse.json(
        { error: 'Phạm vi xóa không hợp lệ.' },
        { status: 400 }
      );
    }

    if (body.scope === 'public') {
      const { error } = await supabase
        .from('wishes')
        .delete()
        .eq('is_public', true);

      if (error) {
        console.error('[DELETE /api/admin/wishes?scope=public]', error.message);
        return NextResponse.json(
          { error: 'Không thể xóa toàn bộ điều ước bầu trời chung.' },
          { status: 500 }
        );
      }

      return NextResponse.json({
        deleted: true,
        scope: 'public',
        deletedRooms: 0,
      });
    }

    if (body.scope === 'couple') {
      const { deletedRooms, error } = await deleteAllCoupleRoomsAndWishes(supabase);
      if (error) {
        console.error('[DELETE /api/admin/wishes?scope=couple]', error);
        return NextResponse.json(
          { error: 'Không thể xóa toàn bộ phòng đôi & lời chúc couple.' },
          { status: 500 }
        );
      }

      return NextResponse.json({
        deleted: true,
        scope: 'couple',
        deletedRooms,
      });
    }

    // scope === 'all': Delete ALL couple rooms + photos + ALL wishes (public & couple)
    const coupleRes = await deleteAllCoupleRoomsAndWishes(supabase);
    if (coupleRes.error) {
      console.error('[DELETE /api/admin/wishes?scope=all:couple]', coupleRes.error);
      return NextResponse.json(
        { error: 'Không thể xóa toàn bộ phòng đôi.' },
        { status: 500 }
      );
    }

    const { error: allWishesErr } = await supabase
      .from('wishes')
      .delete()
      .not('id', 'is', null);

    if (allWishesErr) {
      console.error('[DELETE /api/admin/wishes?scope=all:wishes]', allWishesErr.message);
      return NextResponse.json(
        { error: 'Không thể xóa toàn bộ điều ước.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      deleted: true,
      scope: 'all',
      deletedRooms: coupleRes.deletedRooms,
    });
  }

  // Mode 2: Bulk delete by selected wish IDs
  if (!Array.isArray(body.ids)) {
    return NextResponse.json(
      { error: 'Thiếu danh sách mục cần xóa.' },
      { status: 400 }
    );
  }

  const validIds = Array.from(
    new Set(
      body.ids.filter(
        (id): id is string => typeof id === 'string' && isValidUuid(id)
      )
    )
  );

  if (validIds.length === 0) {
    return NextResponse.json(
      { error: 'Không có ID hợp lệ nào được chọn để xóa.' },
      { status: 400 }
    );
  }

  const affectedRoomIds: string[] = [];
  const CHUNK_SIZE = 100;

  for (let i = 0; i < validIds.length; i += CHUNK_SIZE) {
    const batch = validIds.slice(i, i + CHUNK_SIZE);
    const { data: rows } = await supabase
      .from('wishes')
      .select('id, room_id')
      .in('id', batch);

    if (Array.isArray(rows)) {
      for (const r of rows as Array<{ id: string; room_id: string | null }>) {
        if (r.room_id) affectedRoomIds.push(r.room_id);
      }
    }
  }

  for (let i = 0; i < validIds.length; i += CHUNK_SIZE) {
    const batch = validIds.slice(i, i + CHUNK_SIZE);
    const { error } = await supabase.from('wishes').delete().in('id', batch);
    if (error) {
      console.error('[DELETE /api/admin/wishes ids]', error.message);
      return NextResponse.json(
        { error: 'Không thể xóa các điều ước đã chọn.' },
        { status: 500 }
      );
    }
  }

  const deletedRooms = await cleanupOrphanedCoupleRooms(
    supabase,
    affectedRoomIds
  );

  return NextResponse.json({
    deleted: true,
    deletedIds: validIds,
    deletedRooms,
  });
}

