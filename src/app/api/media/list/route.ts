import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const { data, error } = await supabase
    .from('media_assets')
    .select('id,storage_path,category,description,asset_type,use_count,created_at')
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const assets = (data || []).map((asset) => {
    const { data: publicData } = supabase.storage.from('post-images').getPublicUrl(asset.storage_path);
    return { ...asset, public_url: publicData.publicUrl };
  });

  return NextResponse.json({ assets });
}
