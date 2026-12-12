import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { generatePost, selectAndUseLibraryImage } from "@/lib/content";
import { runQualityGate } from "@/lib/brain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { data, error } = await supabase.from("content_posts")
    .select("id,topic,caption,status,scheduled_at,image_url,error_message,content_pillar,creative_angle,quality_score,quality_passed")
    .order("scheduled_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ posts: data || [] });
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
      .eq("brand_id", brand.id).order("scheduled_at", { ascending: false }).limit(15);
    const { data: inserted, error: insertError } = await supabase.from("content_posts").insert({
      brand_id: brand.id, slot_key: `manual-test-${crypto.randomUUID()}`,
      scheduled_at: new Date().toISOString(), status: "draft", topic: generated.topic,
      caption: generated.caption, image_prompt: generated.image_prompt,
      image_url: selected.imageUrl, media_asset_id: selected.assetId
    }).select("id").single();
    if (insertError || !inserted) throw new Error("Không lưu được bản nháp: " + (insertError?.message || "insert failed"));

    const gate = await runQualityGate({
      postId: inserted.id, topic: generated.topic, caption: generated.caption,
      imageUrl: selected.imageUrl, brandFacts: (brand.brand_facts || {}) as Record<string, unknown>,
      recentCaptions: (recent || []).map((p: {caption:string}) => p.caption)
    });
    const { data: post, error: updateError } = await supabase.from("content_posts").update({
      caption: gate.caption, quality_score: gate.review.total_score,
      quality_passed: gate.review.passed, status: "draft", updated_at: new Date().toISOString()
    }).eq("id", inserted.id).select("id,topic,caption,status,scheduled_at,image_url,quality_score,quality_passed").single();
    if (updateError) throw new Error("Bài đã tạo nhưng không lưu được kết quả kiểm định: " + updateError.message);
    return NextResponse.json({ ok: true, post, published: false, review: gate.review, rewriteApplied: gate.rewriteApplied });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Lỗi tạo bài bằng AI." }, { status: 500 });
  }
}
