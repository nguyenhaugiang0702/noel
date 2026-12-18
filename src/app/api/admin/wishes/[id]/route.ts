import { type NextRequest, NextResponse } from 'next/server';
import {
  getSupabaseAdmin,
  getSupabaseConfigError,
  isSupabaseConfigured,
} from '../../../../../lib/supabaseAdmin';
import { isValidUuid, verifyAdminToken } from '../../../../../lib/security';

export const dynamic = 'force-dynamic';

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!verifyAdminToken(req.headers.get('x-admin-token'))) {
    return NextResponse.json(
      { error: 'Không có quyền xóa điều ước.' },
      { status: 401 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: getSupabaseConfigError() },
      { status: 503 }
    );
  }

  const { id } = await params;
  if (!isValidUuid(id)) {
    return NextResponse.json(
      { error: 'ID điều ước không hợp lệ.' },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: 'Không thể kết nối Supabase.' },
      { status: 503 }
    );
  }

  const { error } = await supabase.from('wishes').delete().eq('id', id);

  if (error) {
    console.error('[DELETE /api/admin/wishes/[id]]', error.message);
    return NextResponse.json(
      { error: 'Không thể xóa điều ước trên Supabase.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ deleted: true, id });
}

