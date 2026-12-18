import { type NextRequest, NextResponse } from 'next/server';
import {
  getSupabaseAdmin,
  getSupabaseConfigError,
  isSupabaseConfigured,
} from '../../../lib/supabaseAdmin';
import {
  RATE_LIMIT_CONFIG,
  createUnlockToken,
  generateRoomSlug,
  getUnlockCookieName,
  hashPasscode,
  sanitizeMultilineText,
  sanitizeText,
} from '../../../lib/security';
import {
  checkPersistentRateLimit,
  createRateLimitResponse,
  formatRetryAfterVietnamese,
} from '../../../lib/rateLimiter';
import {
  type DbCoupleRoomRow,
  type DbWishRow,
  mapRoomRow,
  mapWishRow,
} from '../../../lib/roomDb';
import {
  COUPLE_ROOM_CONFIG,
  PHOTO_FRAME_CONFIG,
} from '../../../config/constants';
import {
  type CouplePhotoItem,
  WISH_TEXT_LIMITS,
  isValidStarColor,
} from '../../../lib/wishTypes';

export const dynamic = 'force-dynamic';

const MAX_PHOTOS_PER_ROOM = PHOTO_FRAME_CONFIG.maxUploadPhotos;
const MAX_PHOTO_BYTES = PHOTO_FRAME_CONFIG.maxPhotoBytes;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        configured: false,
        error: getSupabaseConfigError(),
      },
      { status: 503 }
    );
  }

  const rateLimit = await checkPersistentRateLimit(
    req,
    'create-room',
    RATE_LIMIT_CONFIG.createRoom
  );
  if (!rateLimit.allowed) {
    return createRateLimitResponse(
      rateLimit,
      `Bạn đã tạo tối đa ${RATE_LIMIT_CONFIG.createRoom.maxRequests} link cặp đôi trong 1 giờ. Thử lại sau ${formatRetryAfterVietnamese(rateLimit.retryAfterSec)} nhé!`
    );
  }

  const contentType = req.headers.get('content-type') || '';

  let senderName = '';
  let receiverName = '';
  let title: string | null = null;
  let message = '';
  let starColorRaw: unknown = 'rose';
  let passcodeRaw = '';
  let unlockAtRaw = '';
  const photoFiles: File[] = [];
  let photoMeta: Array<{ title?: string; aspect?: number }> = [];

  try {
    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      senderName = sanitizeText(
        formData.get('senderName'),
        WISH_TEXT_LIMITS.nameMax
      );
      receiverName = sanitizeText(
        formData.get('receiverName'),
        WISH_TEXT_LIMITS.nameMax
      );
      title =
        sanitizeText(formData.get('title'), WISH_TEXT_LIMITS.roomTitleMax) ||
        null;
      message = sanitizeMultilineText(
        formData.get('message'),
        WISH_TEXT_LIMITS.coupleMessageMax
      );
      starColorRaw = formData.get('starColor');
      passcodeRaw = sanitizeText(formData.get('passcode'), 12);
      unlockAtRaw = sanitizeText(formData.get('unlockAt'), 40);

      const metaStr = formData.get('photoMeta');
      if (typeof metaStr === 'string' && metaStr.trim()) {
        try {
          const parsed = JSON.parse(metaStr);
          if (Array.isArray(parsed)) {
            photoMeta = parsed;
          }
        } catch {
          photoMeta = [];
        }
      }

      const rawFiles = formData.getAll('photos');
      for (const entry of rawFiles) {
        if (entry instanceof File && entry.size > 0) {
          photoFiles.push(entry);
        }
      }
    } else {
      const body = (await req.json()) as Record<string, unknown>;
      senderName = sanitizeText(body.senderName, WISH_TEXT_LIMITS.nameMax);
      receiverName = sanitizeText(body.receiverName, WISH_TEXT_LIMITS.nameMax);
      title =
        sanitizeText(body.title, WISH_TEXT_LIMITS.roomTitleMax) || null;
      message = sanitizeMultilineText(
        body.message,
        WISH_TEXT_LIMITS.coupleMessageMax
      );
      starColorRaw = body.starColor;
      passcodeRaw = sanitizeText(body.passcode, 12);
      unlockAtRaw = sanitizeText(body.unlockAt, 40);
    }
  } catch {
    return NextResponse.json(
      { error: 'Không thể đọc dữ liệu tạo phòng.' },
      { status: 400 }
    );
  }

  if (!senderName || !receiverName) {
    return NextResponse.json(
      { error: 'Vui lòng nhập tên của bạn và tên người thương.' },
      { status: 400 }
    );
  }

  if (message.length < 3) {
    return NextResponse.json(
      { error: 'Hãy viết ít nhất một lời chúc Giáng Sinh (từ 3 ký tự trở lên).' },
      { status: 400 }
    );
  }

  if (passcodeRaw && !/^[a-zA-Z0-9]{4,12}$/.test(passcodeRaw)) {
    return NextResponse.json(
      { error: 'Mật mã mở khoá cần dài từ 4 đến 12 ký tự (chữ hoặc số).' },
      { status: 400 }
    );
  }

  let unlockAtIso: string | null = null;
  if (unlockAtRaw) {
    const parsedDate = new Date(unlockAtRaw);
    if (Number.isNaN(parsedDate.getTime())) {
      return NextResponse.json(
        { error: 'Thời gian hẹn mở không hợp lệ.' },
        { status: 400 }
      );
    }
    unlockAtIso = parsedDate.toISOString();
  }

  if (photoFiles.length > MAX_PHOTOS_PER_ROOM) {
    return NextResponse.json(
      { error: `Chỉ được tải tối đa ${MAX_PHOTOS_PER_ROOM} ảnh kỷ niệm cho mỗi phòng.` },
      { status: 400 }
    );
  }

  for (const file of photoFiles) {
    if (!ALLOWED_MIME.has(file.type)) {
      return NextResponse.json(
        { error: 'Chỉ hỗ trợ ảnh định dạng JPG, PNG hoặc WebP.' },
        { status: 400 }
      );
    }
    if (file.size > MAX_PHOTO_BYTES) {
      return NextResponse.json(
        { error: 'Mỗi ảnh cần nhỏ hơn 2MB sau khi nén.' },
        { status: 400 }
      );
    }
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: 'Chưa thể kết nối Supabase.' },
      { status: 503 }
    );
  }

  const slug = generateRoomSlug(COUPLE_ROOM_CONFIG.slugLength);
  const starColor = isValidStarColor(starColorRaw) ? starColorRaw : 'rose';
  const passcodeHash = passcodeRaw ? hashPasscode(passcodeRaw) : null;

  // Upload optional couple photos to Supabase Storage bucket 'couple-photos'
  const uploadedPhotos: CouplePhotoItem[] = [];
  for (let i = 0; i < photoFiles.length; i++) {
    const file = photoFiles[i];
    const ext =
      file.type === 'image/png'
        ? 'png'
        : file.type === 'image/webp'
        ? 'webp'
        : 'jpg';
    const path = `${slug}/${Date.now()}-${i}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabase.storage
      .from('couple-photos')
      .upload(path, buffer, {
        contentType: file.type,
        cacheControl: '31536000',
        upsert: false,
      });

    if (uploadError) {
      console.error('[POST /api/rooms] photo upload failed:', uploadError.message);
      continue;
    }

    const { data: pubData } = supabase.storage
      .from('couple-photos')
      .getPublicUrl(path);

    if (pubData?.publicUrl) {
      const meta = photoMeta[i];
      const cleanTitle =
        sanitizeText(meta?.title, 48) ||
        sanitizeText(file.name.replace(/\.[^.]+$/, ''), 48) ||
        `Kỷ niệm #${i + 1}`;
      const aspect =
        typeof meta?.aspect === 'number' &&
        Number.isFinite(meta.aspect) &&
        meta.aspect > 0.2 &&
        meta.aspect < 4
          ? meta.aspect
          : 0.8;

      uploadedPhotos.push({
        url: pubData.publicUrl,
        title: cleanTitle,
        aspect,
      });
    }
  }

  const { data: roomData, error: roomError } = await supabase
    .from('couple_rooms')
    .insert({
      slug,
      sender_name: senderName,
      receiver_name: receiverName,
      title,
      passcode_hash: passcodeHash,
      unlock_at: unlockAtIso,
      photo_urls: uploadedPhotos,
    })
    .select('*')
    .single();

  if (roomError || !roomData) {
    console.error('[POST /api/rooms] insert room failed:', roomError?.message);
    return NextResponse.json(
      { error: 'Không thể tạo không gian cặp đôi. Kiểm tra lại SQL schema trên Supabase.' },
      { status: 500 }
    );
  }

  const roomRow = roomData as DbCoupleRoomRow;

  const { data: wishData, error: wishError } = await supabase
    .from('wishes')
    .insert({
      room_id: roomRow.id,
      author_name: senderName,
      recipient_name: receiverName,
      message,
      star_color: starColor,
      is_public: false,
    })
    .select('*')
    .single();

  if (wishError || !wishData) {
    console.error('[POST /api/rooms] insert initial wish failed:', wishError?.message);
  }

  await rateLimit.recordUsage();

  const response = NextResponse.json(
    {
      configured: true,
      slug: roomRow.slug,
      sharePath: `/c/${roomRow.slug}`,
      room: mapRoomRow(roomRow),
      wish: wishData ? mapWishRow(wishData as DbWishRow) : null,
      uploadedPhotoCount: uploadedPhotos.length,
    },
    { status: 201 }
  );

  // Set unlock cookie for creator so they can preview immediately if a passcode was set
  if (passcodeHash) {
    const token = createUnlockToken(roomRow.slug, passcodeHash);
    response.cookies.set(getUnlockCookieName(roomRow.slug), token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
  }

  return rateLimit.applyCookie(response);
}

