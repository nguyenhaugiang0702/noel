import { type NextRequest, NextResponse } from 'next/server';
import { isSupabaseConfigured } from '../../../../lib/supabaseAdmin';
import {
  getUnlockCookieName,
  isValidSlug,
  verifyUnlockToken,
} from '../../../../lib/security';
import {
  fetchRoomBySlug,
  fetchRoomWishes,
  mapRoomRow,
} from '../../../../lib/roomDb';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        configured: false,
        error:
          'Chưa cấu hình Supabase trong .env.local (NEXT_PUBLIC_SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY).',
      },
      { status: 503 }
    );
  }

  if (!isValidSlug(slug)) {
    return NextResponse.json(
      { configured: true, notFound: true, error: 'Đường link không hợp lệ.' },
      { status: 404 }
    );
  }

  const roomRow = await fetchRoomBySlug(slug);
  if (!roomRow) {
    return NextResponse.json(
      {
        configured: true,
        notFound: true,
        error: 'Không tìm thấy không gian Noel cặp đôi này.',
      },
      { status: 404 }
    );
  }

  // Check optional time lock first
  if (roomRow.unlock_at) {
    const unlockMs = new Date(roomRow.unlock_at).getTime();
    if (!Number.isNaN(unlockMs) && unlockMs > Date.now()) {
      return NextResponse.json({
        configured: true,
        locked: true,
        lockReason: 'time',
        room: {
          slug: roomRow.slug,
          senderName: roomRow.sender_name,
          receiverName: roomRow.receiver_name,
          title: roomRow.title,
          hasPasscode: Boolean(roomRow.passcode_hash),
          unlockAt: roomRow.unlock_at,
        },
      });
    }
  }

  // Check optional passcode lock via HttpOnly cookie
  if (roomRow.passcode_hash) {
    const cookieToken = req.cookies.get(getUnlockCookieName(roomRow.slug))?.value;
    const unlocked = verifyUnlockToken(
      roomRow.slug,
      roomRow.passcode_hash,
      cookieToken
    );
    if (!unlocked) {
      return NextResponse.json({
        configured: true,
        locked: true,
        lockReason: 'passcode',
        room: {
          slug: roomRow.slug,
          senderName: roomRow.sender_name,
          receiverName: roomRow.receiver_name,
          title: roomRow.title,
          hasPasscode: true,
          unlockAt: roomRow.unlock_at,
        },
      });
    }
  }

  const wishes = await fetchRoomWishes(roomRow.id);

  return NextResponse.json({
    configured: true,
    locked: false,
    room: mapRoomRow(roomRow),
    wishes,
  });
}

