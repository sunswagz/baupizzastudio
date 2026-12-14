import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import { supabase } from "@/lib/supabase";
import { buildLearningSummary } from "@/lib/brain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const host = req.headers.get("host") || "";
  if (!/^(localhost|127\\.0\\.0\\.1)(:\\d+)?$/i.test(host)) {
    return NextResponse.json({ error: "Chỉ cho phép đồng bộ từ ứng dụng trên máy này." }, { status: 403 });
  }
  const env = getEnv();

  const { data: posts, error } = await supabase.from("content_posts")
    .select("id,meta_post_id").eq("status", "published").not("meta_post_id", "is", null)
    .order("published_at", { ascending: false }).limit(40);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!posts?.length) return NextResponse.json({ ok: true, synced: 0, message: "Chưa có bài đã đăng để đồng bộ." });

  const results = [];
  for (const post of posts) {
    try {
      const url = new URL(`https://graph.facebook.com/${env.META_GRAPH_VERSION}/${encodeURIComponent(post.meta_post_id)}`);
      url.searchParams.set("fields", "shares,comments.summary(true),reactions.summary(true)");
      url.searchParams.set("access_token", env.META_PAGE_ACCESS_TOKEN);
      const response = await fetch(url, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || data.error) throw new Error(data.error?.message || `Meta HTTP ${response.status}`);
      const values = [
        ["shares", Number(data.shares?.count || 0)],
        ["comments", Number(data.comments?.summary?.total_count || 0)],
        ["reactions", Number(data.reactions?.summary?.total_count || 0)]
      ];
      for (const [metric_name, metric_value] of values) {
        const { error: insertError } = await supabase.from("analytics").upsert({
          post_id: post.id, metric_name, metric_value, captured_at: new Date().toISOString()
        }, { onConflict: "post_id,metric_name" });
        if (insertError) throw new Error(insertError.message);
      }
      results.push({ postId: post.id, synced: true });
    } catch (error) {
      results.push({ postId: post.id, synced: false, error: error instanceof Error ? error.message : "Unknown error" });
    }
  }

  const { data: brand, error: brandError } = await supabase.from("brand_profiles")
    .select("id").eq("slug", "bau-pizza-quynh-luu").single();
  let learning: unknown = null;
  let learningError: string | null = null;
  if (brandError || !brand) learningError = brandError?.message || "Không tìm thấy hồ sơ thương hiệu.";
  else {
    try { learning = await buildLearningSummary(brand.id); }
    catch (error) { learningError = error instanceof Error ? error.message : "Không tổng hợp được Learning Brain."; }
  }

  return NextResponse.json({
    ok: true, synced: results.filter(x => x.synced).length,
    failed: results.filter(x => !x.synced).length, results, learning, learningError,
    note: "Số liệu được lấy trực tiếp từ Meta. Learning Brain chỉ rút ra quan sát khi có đủ dữ liệu thật; không tự tạo lượt tương tác."
  });
}