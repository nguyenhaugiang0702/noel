import { type NextRequest, NextResponse } from 'next/server';
import {
  getSupabaseAdmin,
  getSupabaseConfigError,
  isSupabaseConfigured,
  isUsingPublishableKeyMistake,
} from '../../../lib/supabaseAdmin';
import {
  RATE_LIMIT_CONFIG,
  containsBlockedPublicContent,
  sanitizeMultilineText,
  sanitizeText,
} from '../../../lib/security';
import {
  checkPersistentRateLimit,
  createRateLimitResponse,
  formatRetryAfterVietnamese,
} from '../../../lib/rateLimiter';
import { type DbWishRow, mapWishRow } from '../../../lib/roomDb';
import { WISH_TEXT_LIMITS, isValidStarColor } from '../../../lib/wishTypes';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      configured: false,
      wrongKeyType: isUsingPublishableKeyMistake(),
      error: isUsingPublishableKeyMistake() ? getSupabaseConfigError() : undefined,
      wishes: [],
    });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ configured: false, wishes: [] });
  }

  const { data, error } = await supabase
    .from('wishes')
    .select('*')
    .eq('is_public', true)
    .order('created_at', { ascending: false })
    .limit(36);

  if (error) {
    console.error('[GET /api/public-wishes]', error.message);
    return NextResponse.json(
      {
        configured: true,
        error: 'Không thể tải danh sách điều ước từ Supabase. Hãy kiểm tra lại bảng wishes.',
        wishes: [],
      },
      { status: 500 }
    );
  }

  return NextResponse.json({
    configured: true,
    wishes: ((data ?? []) as DbWishRow[]).map(mapWishRow),
  });
}

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        configured: false,
        wrongKeyType: isUsingPublishableKeyMistake(),
        error: getSupabaseConfigError(),
      },
      { status: 503 }
    );
  }

  const rateLimit = await checkPersistentRateLimit(
    req,
    'pub-wish',
    RATE_LIMIT_CONFIG.publicWish
  );
  if (!rateLimit.allowed) {
    return createRateLimitResponse(
      rateLimit,
      `Bạn đã thả tối đa ${RATE_LIMIT_CONFIG.publicWish.maxRequests} điều ước trong 1 giờ. Hãy thử lại sau khoảng ${formatRetryAfterVietnamese(rateLimit.retryAfterSec)} nhé!`
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, { status: 400 });
  }

  const authorName = sanitizeText(body.authorName, WISH_TEXT_LIMITS.nameMax);
  const recipientName =
    sanitizeText(body.recipientName, WISH_TEXT_LIMITS.nameMax) || null;
  const message = sanitizeMultilineText(
    body.message,
    WISH_TEXT_LIMITS.publicMessageMax
  );
  const starColor = isValidStarColor(body.starColor) ? body.starColor : 'gold';

  if (!authorName) {
    return NextResponse.json(
      { error: 'Vui lòng nhập tên hoặc biệt danh của bạn.' },
      { status: 400 }
    );
  }
  if (message.length < 3) {
    return NextResponse.json(
      { error: 'Hãy viết lời chúc / điều ước dài hơn 3 ký tự nhé.' },
      { status: 400 }
    );
  }
  if (
    containsBlockedPublicContent(
      `${authorName} ${recipientName ?? ''} ${message}`
    )
  ) {
    return NextResponse.json(
      {
        error:
          'Điều ước công khai không được chứa đường link hoặc từ ngữ không phù hợp.',
      },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: 'Chưa thể kết nối Supabase.' },
      { status: 503 }
    );
  }

  const { data, error } = await supabase
    .from('wishes')
    .insert({
      room_id: null,
      author_name: authorName,
      recipient_name: recipientName,
      message,
      star_color: starColor,
      is_public: true,
    })
    .select('*')
    .single();

  if (error || !data) {
    console.error('[POST /api/public-wishes]', error?.message);
    return NextResponse.json(
      { error: 'Không thể lưu điều ước. Hãy kiểm tra lại SQL schema trên Supabase.' },
      { status: 500 }
    );
  }

  await rateLimit.recordUsage();

  const response = NextResponse.json(
    {
      configured: true,
      wish: mapWishRow(data as DbWishRow),
    },
    { status: 201 }
  );
  return rateLimit.applyCookie(response);
}

