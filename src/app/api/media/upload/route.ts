import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { supabase } from '@/lib/supabase';

export const runtime = 'nodejs';

function isLocalRequest(request: Request) {
  const host = request.headers.get('host') || '';
  const origin = request.headers.get('origin');
  const localHost = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
  if (!localHost) return false;
  if (!origin) return true;
  try {
    const originUrl = new URL(origin);
    return ['localhost', '127.0.0.1'].includes(originUrl.hostname) && originUrl.host === host;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!isLocalRequest(request)) {
    return NextResponse.json({ error: 'Chức năng tải ảnh chỉ mở trên máy chạy localhost.' }, { status: 403 });
  }

  try {
    const form = await request.formData();
    const file = form.get('file');
    const category = String(form.get('category') || 'other');
    const allowedCategories = ['pizza', 'food', 'drink', 'interior', 'people', 'other'];

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Không tìm thấy tệp ảnh.' }, { status: 400 });
    }
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      return NextResponse.json({ error: 'Chỉ chấp nhận ảnh JPG hoặc PNG.' }, { status: 400 });
    }
    if (file.size <= 0 || file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: 'Mỗi ảnh phải nhỏ hơn hoặc bằng 10 MB.' }, { status: 400 });
    }
    if (!allowedCategories.includes(category)) {
      return NextResponse.json({ error: 'Danh mục ảnh không hợp lệ.' }, { status: 400 });
    }

    const { data: brand, error: brandError } = await supabase
      .from('brand_profiles').select('id').eq('slug', 'bau-pizza-quynh-luu').eq('active', true).single();
    if (brandError || !brand) {
      return NextResponse.json({ error: 'Không tìm thấy hồ sơ thương hiệu đang hoạt động.' }, { status: 404 });
    }

    const { count, error: countError } = await supabase
      .from('media_assets').select('id', { count: 'exact', head: true })
      .eq('brand_id', brand.id).eq('is_active', true);
    if (countError) return NextResponse.json({ error: countError.message }, { status: 500 });
    if ((count || 0) >= 100) {
      return NextResponse.json({ error: 'Thư viện đã đạt giới hạn 100 ảnh.' }, { status: 409 });
    }

    const extension = file.type === 'image/png' ? 'png' : 'jpg';
    const storagePath = `bau-pizza/library/${randomUUID()}.${extension}`;
    const bytes = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabase.storage.from('post-images').upload(storagePath, bytes, {
      contentType: file.type, upsert: false,
    });
    if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 });

    const { data: inserted, error: insertError } = await supabase.from('media_assets').insert({
      brand_id: brand.id,
      storage_path: storagePath,
      category,
      asset_type: 'original',
      description: file.name,
    }).select('id').single();

    if (insertError) {
      await supabase.storage.from('post-images').remove([storagePath]);
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, id: inserted.id, storage_path: storagePath });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Lỗi tải ảnh không xác định.' }, { status: 500 });
  }
}
