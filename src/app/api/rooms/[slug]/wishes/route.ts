import { type NextRequest, NextResponse } from 'next/server';
import {
  getSupabaseAdmin,
  isSupabaseConfigured,
} from '../../../../../lib/supabaseAdmin';
import {
  checkRateLimit,
  getClientIp,
  getUnlockCookieName,
  isValidSlug,
  sanitizeMultilineText,
  sanitizeText,
  verifyUnlockToken,
} from '../../../../../lib/security';
import {
  type DbWishRow,
  fetchRoomBySlug,
  mapWishRow,
} from '../../../../../lib/roomDb';
import { isValidStarColor } from '../../../../../lib/wishTypes';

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
    `room-wish:${slug.toLowerCase()}:${ip}`,
    15,
    60 * 60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Bạn đã gửi khá nhiều lời chúc trong giờ qua, thử lại sau chút nhé!' },
      { status: 429 }
    );
  }

  const roomRow = await fetchRoomBySlug(slug);
  if (!roomRow) {
    return NextResponse.json(
      { error: 'Không tìm thấy phòng cặp đôi.' },
      { status: 404 }
    );
  }

  if (roomRow.unlock_at) {
    const unlockMs = new Date(roomRow.unlock_at).getTime();
    if (!Number.isNaN(unlockMs) && unlockMs > Date.now()) {
      return NextResponse.json(
        { error: 'Phòng đang hẹn giờ mở, chưa thể gửi thêm điều ước.' },
        { status: 403 }
      );
    }
  }

  if (roomRow.passcode_hash) {
    const cookieToken = req.cookies.get(getUnlockCookieName(roomRow.slug))?.value;
    if (!verifyUnlockToken(roomRow.slug, roomRow.passcode_hash, cookieToken)) {
      return NextResponse.json(
        { error: 'Vui lòng mở khóa phòng trước khi gửi điều ước.' },
        { status: 401 }
      );
    }
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });
  }

  const authorName = sanitizeText(body.authorName, 40) || roomRow.receiver_name;
  const recipientName =
    sanitizeText(body.recipientName, 40) ||
    (authorName.toLowerCase() === roomRow.sender_name.toLowerCase()
      ? roomRow.receiver_name
      : roomRow.sender_name);
  const message = sanitizeMultilineText(body.message, 280);
  const starColor = isValidStarColor(body.starColor) ? body.starColor : 'rose';

  if (message.length < 3) {
    return NextResponse.json(
      { error: 'Lời chúc cần có ít nhất 3 ký tự.' },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ error: 'Không thể kết nối Supabase.' }, { status: 503 });
  }

  const { data, error } = await supabase
    .from('wishes')
    .insert({
      room_id: roomRow.id,
      author_name: authorName,
      recipient_name: recipientName,
      message,
      star_color: starColor,
      is_public: false,
    })
    .select('*')
    .single();

  if (error || !data) {
    console.error('[POST /api/rooms/[slug]/wishes]', error?.message);
    return NextResponse.json(
      { error: 'Không thể lưu lời chúc vào phòng.' },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      wish: mapWishRow(data as DbWishRow),
    },
    { status: 201 }
  );
}

