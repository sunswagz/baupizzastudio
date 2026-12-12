import { NextResponse } from "next/server";
import { authorized } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { generatePost, selectAndUseLibraryImage } from "@/lib/content";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: brand, error: brandError } = await supabase
    .from("brand_profiles")
    .select("*")
    .eq("slug", "bau-pizza-quynh-luu")
    .eq("active", true)
    .single();

  if (brandError || !brand) {
    return NextResponse.json({ error: "Không tìm thấy hồ sơ thương hiệu đang hoạt động." }, { status: 404 });
  }

  const now = new Date();
  const localNow = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const localMidnight = Date.UTC(
    localNow.getUTCFullYear(),
    localNow.getUTCMonth(),
    localNow.getUTCDate()
  );
  const results = [];

  for (const slot of ["10:30", "17:00"]) {
    const [hour, minute] = slot.split(":").map(Number);
    let scheduledMs = localMidnight + (hour * 60 + minute - 7 * 60) * 60 * 1000;
    if (scheduledMs < now.getTime() - 10 * 60 * 1000) {
      scheduledMs += 24 * 60 * 60 * 1000;
    }

    const scheduledAt = new Date(scheduledMs).toISOString();
    const slotLocal = new Date(scheduledMs + 7 * 60 * 60 * 1000);
    const slotKey = `${slotLocal.getUTCFullYear()}-${String(slotLocal.getUTCMonth() + 1).padStart(2, "0")}-${String(slotLocal.getUTCDate()).padStart(2, "0")}-${slot}`;

    const { data: existing, error: existingError } = await supabase
      .from("content_posts")
      .select("id")
      .eq("brand_id", brand.id)
      .eq("slot_key", slotKey)
      .maybeSingle();

    if (existingError) {
      results.push({ slotKey, error: existingError.message });
      continue;
    }
    if (existing) {
      results.push({ slotKey, skipped: "already exists" });
      continue;
    }

    try {
      // Chọn ảnh trước để caption được viết dựa trên đúng ảnh sẽ đăng.
      const selected = await selectAndUseLibraryImage(brand.id);
      const generated = await generatePost(slot, selected.imageUrl);

      const { data: inserted, error: insertError } = await supabase
        .from("content_posts")
        .insert({
          brand_id: brand.id,
          slot_key: slotKey,
          scheduled_at: scheduledAt,
          status: "queued",
          topic: generated.topic,
          caption: generated.caption,
          image_prompt: generated.image_prompt,
          image_url: selected.imageUrl,
          media_asset_id: selected.assetId,
        })
        .select("id,slot_key,status,scheduled_at")
        .single();

      if (insertError || !inserted) {
        throw insertError || new Error("Không tạo được bản ghi bài viết.");
      }
      results.push(inserted);
    } catch (error) {
      results.push({
        slotKey,
        error: error instanceof Error ? error.message : "Lỗi không xác định",
      });
    }
  }

  return NextResponse.json({ ok: true, results });
}
