import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { generatePost, selectAndUseLibraryImage } from "@/lib/content";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { data, error } = await supabase
    .from("content_posts")
    .select("id,topic,caption,status,scheduled_at,image_url,error_message")
    .order("scheduled_at", { ascending: false })
    .limit(100);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ posts: data || [] });
}

// Tạo bản nháp thủ công bằng OpenAI. Không đăng Facebook tại endpoint này.
export async function POST() {
  try {
    const { data: brand, error: brandError } = await supabase
      .from("brand_profiles")
      .select("id,page_name")
      .eq("slug", "bau-pizza-quynh-luu")
      .eq("active", true)
      .single();

    if (brandError || !brand) {
      return NextResponse.json(
        { error: `Không tìm thấy hồ sơ thương hiệu: ${brandError?.message || "brand profile missing"}` },
        { status: 404 }
      );
    }

    // Chọn ảnh trước để AI có thể nhìn ảnh thật và viết đúng nội dung ảnh.
    const selected = await selectAndUseLibraryImage(brand.id);
    const generated = await generatePost("Bài đăng thử thủ công", selected.imageUrl);

    const { data: inserted, error: insertError } = await supabase
      .from("content_posts")
      .insert({
        brand_id: brand.id,
        slot_key: `manual-test-${crypto.randomUUID()}`,
        scheduled_at: new Date().toISOString(),
        status: "draft",
        topic: generated.topic,
        caption: generated.caption,
        image_prompt: generated.image_prompt,
        image_url: selected.imageUrl,
        media_asset_id: selected.assetId,
      })
      .select("id,topic,caption,status,scheduled_at,image_url,error_message")
      .single();

    if (insertError || !inserted) {
      return NextResponse.json(
        { error: `AI đã tạo nội dung nhưng không lưu được vào Supabase: ${insertError?.message || "insert failed"}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, post: inserted, published: false });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Lỗi không xác định khi tạo bài bằng OpenAI.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
