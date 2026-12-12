import { NextResponse } from 'next/server';
import { authorized } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { publishPhotoPost } from '@/lib/meta';
import { env } from '@/lib/env';

export const runtime = 'nodejs';
export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (env.AUTO_PUBLISH !== 'true') return NextResponse.json({ ok: true, paused: true, message: 'AUTO_PUBLISH is false; no posts published.' });

  const { data: posts, error } = await supabase.from('content_posts').select('*')
    .eq('status','queued').eq('quality_passed',true).lte('scheduled_at',new Date().toISOString()).not('image_url','is',null)
    .order('scheduled_at',{ ascending: true }).limit(3);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const results = [];
  for (const post of posts || []) {
    // Claim row before external call to reduce duplicate publishing from overlapping cron runs.
    const { data: claimed } = await supabase.from('content_posts').update({ status:'publishing', attempts: post.attempts + 1 })
      .eq('id',post.id).eq('status','queued').select('id').maybeSingle();
    if (!claimed) continue;
    try {
      const meta = await publishPhotoPost({ caption: post.caption, imageUrl: post.image_url });
      await supabase.from('content_posts').update({ status:'published', meta_post_id: meta.post_id || meta.id || null, published_at:new Date().toISOString(), error_message:null }).eq('id',post.id);
      await supabase.from('publish_logs').insert({ post_id:post.id, action:'publish_photo', success:true, response:meta });
      results.push({ id:post.id, success:true, meta });
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown publishing error';
      await supabase.from('content_posts').update({ status: post.attempts + 1 >= 3 ? 'failed' : 'queued', error_message:message }).eq('id',post.id);
      await supabase.from('publish_logs').insert({ post_id:post.id, action:'publish_photo', success:false, response:{ error:message } });
      results.push({ id:post.id, success:false, error:message });
    }
  }
  return NextResponse.json({ ok:true, results });
}
