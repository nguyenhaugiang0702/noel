import crypto from 'node:crypto';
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
  COUPLE_MEDIA_CONFIG,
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
const MAX_AUDIO_BYTES = COUPLE_MEDIA_CONFIG.maxAudioBytes;
const MAX_VOICE_BYTES = COUPLE_MEDIA_CONFIG.maxVoiceBytes;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_AUDIO_MIME = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aac',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/ogg',
]);

function normalizeAudioMime(file: File): { mime: string; ext: string } | null {
  const base = (file.type || '').split(';')[0].trim().toLowerCase();
  const lowerName = (file.name || '').toLowerCase();
  const mimeMap: Record<string, { mime: string; ext: string }> = {
    'audio/mpeg': { mime: 'audio/mpeg', ext: 'mp3' },
    'audio/mp3': { mime: 'audio/mpeg', ext: 'mp3' },
    'audio/mp4': { mime: 'audio/mp4', ext: 'm4a' },
    'audio/x-m4a': { mime: 'audio/mp4', ext: 'm4a' },
    'audio/m4a': { mime: 'audio/mp4', ext: 'm4a' },
    'audio/aac': { mime: 'audio/aac', ext: 'aac' },
    'audio/wav': { mime: 'audio/wav', ext: 'wav' },
    'audio/x-wav': { mime: 'audio/wav', ext: 'wav' },
    'audio/webm': { mime: 'audio/webm', ext: 'webm' },
    'audio/ogg': { mime: 'audio/ogg', ext: 'ogg' },
  };
  if (ALLOWED_AUDIO_MIME.has(base) && mimeMap[base]) {
    return mimeMap[base];
  }
  if (lowerName.endsWith('.mp3')) return { mime: 'audio/mpeg', ext: 'mp3' };
  if (lowerName.endsWith('.m4a') || lowerName.endsWith('.mp4'))
    return { mime: 'audio/mp4', ext: 'm4a' };
  if (lowerName.endsWith('.aac')) return { mime: 'audio/aac', ext: 'aac' };
  if (lowerName.endsWith('.wav')) return { mime: 'audio/wav', ext: 'wav' };
  if (lowerName.endsWith('.webm')) return { mime: 'audio/webm', ext: 'webm' };
  if (lowerName.endsWith('.ogg')) return { mime: 'audio/ogg', ext: 'ogg' };
  return null;
}

function sanitizeAnniversaryDate(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return trimmed;
}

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
  let anniversaryDateRaw = '';
  const photoFiles: File[] = [];
  let photoMeta: Array<{ title?: string; aspect?: number; caption?: string }> = [];
  let audioFile: File | null = null;
  let voiceFile: File | null = null;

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
      anniversaryDateRaw = sanitizeText(formData.get('anniversaryDate'), 20);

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

      const rawAudio = formData.get('audioFile');
      if (rawAudio instanceof File && rawAudio.size > 0) {
        audioFile = rawAudio;
      }

      const rawVoice = formData.get('voiceFile');
      if (rawVoice instanceof File && rawVoice.size > 0) {
        voiceFile = rawVoice;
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
      anniversaryDateRaw = sanitizeText(body.anniversaryDate, 20);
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

  let normalizedAudio: { mime: string; ext: string } | null = null;
  if (audioFile) {
    normalizedAudio = normalizeAudioMime(audioFile);
    if (!normalizedAudio) {
      return NextResponse.json(
        { error: 'File nhạc nền chỉ hỗ trợ MP3, M4A, AAC, WAV, OGG hoặc WebM.' },
        { status: 400 }
      );
    }
    if (audioFile.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: 'File nhạc nền tối đa 8MB để tải mượt trên điện thoại nhé.' },
        { status: 400 }
      );
    }
  }

  let normalizedVoice: { mime: string; ext: string } | null = null;
  if (voiceFile) {
    normalizedVoice = normalizeAudioMime(voiceFile);
    if (!normalizedVoice) {
      return NextResponse.json(
        { error: 'Định dạng file ghi âm giọng nói chưa được hỗ trợ.' },
        { status: 400 }
      );
    }
    if (voiceFile.size > MAX_VOICE_BYTES) {
      return NextResponse.json(
        { error: 'Bản ghi âm giọng nói tối đa 4MB (~60 giây).' },
        { status: 400 }
      );
    }
  }

  const anniversaryDate = sanitizeAnniversaryDate(anniversaryDateRaw);

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: 'Chưa thể kết nối Supabase.' },
      { status: 503 }
    );
  }

  const slug = generateRoomSlug();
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
    const path = `${slug}/${crypto.randomUUID()}.${ext}`;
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
      const cleanCaption = sanitizeMultilineText(
        meta?.caption,
        COUPLE_MEDIA_CONFIG.photoCaptionMaxLength
      );

      uploadedPhotos.push({
        url: pubData.publicUrl,
        title: cleanTitle,
        aspect,
        ...(cleanCaption ? { caption: cleanCaption } : {}),
      });
    }
  }

  // Upload optional custom song (.mp3/.m4a) & voice recording to 'couple-media' bucket
  let finalAudioUrl: string | null = null;
  let uploadedAudioFailed = false;
  if (audioFile && normalizedAudio) {
    const audioPath = `${slug}/bgm-${crypto.randomUUID()}.${normalizedAudio.ext}`;
    const audioBuffer = Buffer.from(await audioFile.arrayBuffer());
    const { error: audioErr } = await supabase.storage
      .from('couple-media')
      .upload(audioPath, audioBuffer, {
        contentType: normalizedAudio.mime,
        cacheControl: '31536000',
        upsert: false,
      });

    if (audioErr) {
      console.error('[POST /api/rooms] audio upload failed:', audioErr.message);
      uploadedAudioFailed = true;
    } else {
      const { data: audioPub } = supabase.storage
        .from('couple-media')
        .getPublicUrl(audioPath);
      if (audioPub?.publicUrl) {
        finalAudioUrl = audioPub.publicUrl;
      }
    }
  }

  let finalVoiceUrl: string | null = null;
  let uploadedVoiceFailed = false;
  if (voiceFile && normalizedVoice) {
    const voicePath = `${slug}/voice-${crypto.randomUUID()}.${normalizedVoice.ext}`;
    const voiceBuffer = Buffer.from(await voiceFile.arrayBuffer());
    const { error: voiceErr } = await supabase.storage
      .from('couple-media')
      .upload(voicePath, voiceBuffer, {
        contentType: normalizedVoice.mime,
        cacheControl: '31536000',
        upsert: false,
      });

    if (voiceErr) {
      console.error('[POST /api/rooms] voice upload failed:', voiceErr.message);
      uploadedVoiceFailed = true;
    } else {
      const { data: voicePub } = supabase.storage
        .from('couple-media')
        .getPublicUrl(voicePath);
      if (voicePub?.publicUrl) {
        finalVoiceUrl = voicePub.publicUrl;
      }
    }
  }

  const insertPayload: Record<string, unknown> = {
    slug,
    sender_name: senderName,
    receiver_name: receiverName,
    title,
    passcode_hash: passcodeHash,
    unlock_at: unlockAtIso,
    photo_urls: uploadedPhotos,
  };
  if (finalAudioUrl) insertPayload.audio_url = finalAudioUrl;
  if (finalVoiceUrl) insertPayload.voice_url = finalVoiceUrl;
  if (anniversaryDate) insertPayload.anniversary_date = anniversaryDate;

  const { data: roomData, error: roomError } = await supabase
    .from('couple_rooms')
    .insert(insertPayload)
    .select('*')
    .single();

  if (roomError || !roomData) {
    console.error('[POST /api/rooms] insert room failed:', roomError?.message);
    const missingColumn =
      roomError?.message?.includes('audio_url') ||
      roomError?.message?.includes('voice_url') ||
      roomError?.message?.includes('anniversary_date');
    return NextResponse.json(
      {
        error: missingColumn
          ? 'Bạn cần chạy file SQL migration supabase/migrations/20261219_couple_experience_upgrade.sql trong Supabase SQL Editor để thêm cột nhạc/ghi âm/ngày kỷ niệm.'
          : 'Không thể tạo không gian cặp đôi. Kiểm tra lại SQL schema trên Supabase.',
      },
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
      uploadedMediaWarning: uploadedAudioFailed || uploadedVoiceFailed,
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

