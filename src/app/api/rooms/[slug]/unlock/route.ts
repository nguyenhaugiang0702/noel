import { type NextRequest, NextResponse } from 'next/server';
import { isSupabaseConfigured } from '../../../../../lib/supabaseAdmin';
import {
  checkRateLimit,
  createUnlockToken,
  getClientIp,
  getUnlockCookieName,
  isValidSlug,
  sanitizeText,
  verifyPasscode,
} from '../../../../../lib/security';
import {
  fetchRoomBySlug,
  fetchRoomWishes,
  mapRoomRow,
} from '../../../../../lib/roomDb';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Chưa cấu hình Supabase trong .env.local.' },
      { status: 503 }
    );
  }

  if (!isValidSlug(slug)) {
    return NextResponse.json({ error: 'Link không hợp lệ.' }, { status: 404 });
  }

  const ip = getClientIp(req);
  const limit = checkRateLimit(
    `unlock:${slug.toLowerCase()}:${ip}`,
    12,
    15 * 60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Bạn đã nhập sai mật mã nhiều lần. Thử lại sau ${Math.ceil(limit.retryAfterSec / 60)} phút nhé.`,
      },
      { status: 429 }
    );
  }

  let passcode = '';
  try {
    const body = (await req.json()) as Record<string, unknown>;
    passcode = sanitizeText(body.passcode, 16);
  } catch {
    return NextResponse.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });
  }

  if (!passcode) {
    return NextResponse.json(
      { error: 'Vui lòng nhập mật mã.' },
      { status: 400 }
    );
  }

  const roomRow = await fetchRoomBySlug(slug);
  if (!roomRow) {
    return NextResponse.json(
      { error: 'Không tìm thấy không gian Noel này.' },
      { status: 404 }
    );
  }

  if (roomRow.unlock_at) {
    const unlockMs = new Date(roomRow.unlock_at).getTime();
    if (!Number.isNaN(unlockMs) && unlockMs > Date.now()) {
      return NextResponse.json(
        { error: 'Chưa đến giờ mở quà Noel đâu, chờ thêm chút nữa nhé!' },
        { status: 403 }
      );
    }
  }

  if (roomRow.passcode_hash && !verifyPasscode(passcode, roomRow.passcode_hash)) {
    return NextResponse.json(
      { error: 'Mật mã chưa đúng rồi, thử lại mật mã kỷ niệm của hai bạn nhé!' },
      { status: 401 }
    );
  }

  const wishes = await fetchRoomWishes(roomRow.id);
  const response = NextResponse.json({
    configured: true,
    locked: false,
    room: mapRoomRow(roomRow),
    wishes,
  });

  if (roomRow.passcode_hash) {
    const token = createUnlockToken(roomRow.slug, roomRow.passcode_hash);
    response.cookies.set(getUnlockCookieName(roomRow.slug), token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
  }

  return response;
}

