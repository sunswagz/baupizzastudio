import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { generatePost, selectAndUseLibraryImage } from "@/lib/content";
import { validateGeneratedPost } from "@/lib/quality";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { data: brand, error: brandError } = await supabase.from("brand_profiles")
    .select("id").eq("slug", "bau-pizza-quynh-luu").single();
  if (brandError || !brand) {
    return NextResponse.json({ error: brandError?.message || "Không tìm thấy thương hiệu." }, { status: 404 });
  }

  const { data, error } = await supabase.from("content_posts")
    .select("id,topic,caption,status,scheduled_at,image_url,error_message,content_pillar,creative_angle,quality_score,quality_passed,slot_key,media_asset_id,meta_post_id,published_at")
    .eq("brand_id", brand.id)
    .order("scheduled_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Put future scheduled posts first in chronological order, then keep history below.
  const now = Date.now();
  const posts = (data || []).sort((a, b) => {
    const aTime = new Date(a.scheduled_at).getTime();
    const bTime = new Date(b.scheduled_at).getTime();
    const aFuture = aTime >= now;
    const bFuture = bTime >= now;
    if (aFuture !== bFuture) return aFuture ? -1 : 1;
    return aFuture ? aTime - bTime : bTime - aTime;
  });

  const summary = {
    total: posts.length,
    queued: posts.filter(post => post.status === "queued").length,
    published: posts.filter(post => post.status === "published").length,
    drafts: posts.filter(post => post.status === "draft").length,
    failed: posts.filter(post => post.status === "failed").length,
    upcoming: posts.filter(post => post.status === "queued" && new Date(post.scheduled_at).getTime() >= now).length
  };
  return NextResponse.json({ posts, summary });
}

// Manual generation creates a draft only; never publishes automatically.
export async function POST() {
  try {
    const { data: brand, error: brandError } = await supabase.from("brand_profiles")
      .select("id,page_name,brand_facts").eq("slug", "bau-pizza-quynh-luu").eq("active", true).single();
    if (brandError || !brand) return NextResponse.json({ error: "Không tìm thấy hồ sơ thương hiệu: " + (brandError?.message || "missing") }, { status: 404 });

    const selected = await selectAndUseLibraryImage(brand.id);
    const generated = await generatePost("Bài đăng thử thủ công", selected.imageUrl);
    const { data: recent } = await supabase.from("content_posts").select("caption")
      .eq("brand_id", brand.id).order("scheduled_at", { ascending: false }).limit(20);
    const check = validateGeneratedPost({ topic: generated.topic, caption: generated.caption, recentCaptions: (recent || []).map((p: {caption:string}) => p.caption) });
    const { data: post, error: insertError } = await supabase.from("content_posts").insert({
      brand_id: brand.id, slot_key: `manual-test-${crypto.randomUUID()}`,
      scheduled_at: new Date().toISOString(), status: "draft", topic: generated.topic,
      caption: generated.caption, image_prompt: generated.image_prompt, image_url: selected.imageUrl, media_asset_id: selected.assetId,
      quality_score: check.score, quality_passed: check.passed, error_message: check.issues.length ? check.issues.join(" ") : null
    }).select("id,topic,caption,status,scheduled_at,image_url,quality_score,quality_passed,error_message").single();
    if (insertError || !post) throw new Error("Không lưu được bản nháp: " + (insertError?.message || "insert failed"));
    return NextResponse.json({ ok: true, post, published: false, qualityCheck: check });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Lỗi tạo bài bằng AI." }, { status: 500 });
  }
}
