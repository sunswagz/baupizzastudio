import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import { supabase } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isLocalRequest(req: Request) {
  const host = req.headers.get("host") || "";
  return /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
}

export async function POST(req: Request) {
  if (!isLocalRequest(req)) {
    return NextResponse.json({ error: "Chỉ cho phép đăng thử từ máy chạy ứng dụng nội bộ." }, { status: 403 });
  }

  let postId = "";
  try {
    const body = await req.json();
    postId = String(body?.postId || "");
    if (!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(postId)) {
      return NextResponse.json({ error: "Mã bài viết không hợp lệ." }, { status: 400 });
    }

    const env = getEnv();
    if (!env.META_PAGE_ID || !env.META_PAGE_ACCESS_TOKEN) {
      return NextResponse.json({ error: "Thiếu META_PAGE_ID hoặc META_PAGE_ACCESS_TOKEN trong .env.local." }, { status: 400 });
    }

    // Lock the post before calling Meta to prevent double-click / duplicate publishing.
    const { data: post, error: lockError } = await supabase
      .from("content_posts")
      .update({ status: "publishing", error_message: null, updated_at: new Date().toISOString() })
      .eq("id", postId)
      .eq("quality_passed", true)
      .in("status", ["draft", "queued", "failed"])
      .select("id,topic,caption,image_url,status")
      .maybeSingle();

    if (lockError) throw new Error(`Không khóa được bài viết: ${lockError.message}`);
    if (!post) {
      return NextResponse.json({ error: "Bài chưa đạt kiểm định AI hoặc đang được xử lý/đã đăng rồi. Hãy tạo lại hoặc kiểm tra điểm chất lượng trước khi đăng." }, { status: 409 });
    }
    if (!post.image_url) {
      await supabase.from("content_posts").update({ status: "failed", error_message: "Bài chưa có ảnh để đăng.", updated_at: new Date().toISOString() }).eq("id", postId);
      return NextResponse.json({ error: "Bài chưa có ảnh. Hãy chọn ảnh thư viện trước khi đăng." }, { status: 400 });
    }

    let imageUrl: URL;
    try { imageUrl = new URL(post.image_url); }
    catch {
      await supabase.from("content_posts").update({ status: "failed", error_message: "URL ảnh không hợp lệ.", updated_at: new Date().toISOString() }).eq("id", postId);
      return NextResponse.json({ error: "URL ảnh của bài không hợp lệ." }, { status: 400 });
    }
    if (imageUrl.protocol !== "https:") {
      await supabase.from("content_posts").update({ status: "failed", error_message: "Ảnh phải có URL HTTPS công khai.", updated_at: new Date().toISOString() }).eq("id", postId);
      return NextResponse.json({ error: "Ảnh phải có URL HTTPS công khai để Meta tải được." }, { status: 400 });
    }

    const version = env.META_GRAPH_VERSION || "v27.0";
    const endpoint = `https://graph.facebook.com/${version}/${encodeURIComponent(env.META_PAGE_ID)}/photos`;
    const form = new URLSearchParams();
    form.set("url", post.image_url);
    form.set("caption", post.caption);
    form.set("access_token", env.META_PAGE_ACCESS_TOKEN);

    const metaResponse = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      cache: "no-store",
    });
    const metaData = await metaResponse.json();

    if (!metaResponse.ok || metaData?.error) {
      const message = metaData?.error?.message || `Meta trả lỗi HTTP ${metaResponse.status}`;
      await supabase.from("content_posts").update({
        status: "failed", error_message: message,
        updated_at: new Date().toISOString(),
      }).eq("id", postId);
      await supabase.from("publish_logs").insert({ post_id: postId, action: "manual_publish", success: false, response: metaData });
      return NextResponse.json({ error: `Meta không đăng được bài: ${message}` }, { status: 502 });
    }

    const metaPostId = String(metaData.post_id || metaData.id || "");
    const { error: updateError } = await supabase.from("content_posts").update({
      status: "published",
      meta_post_id: metaPostId || null,
      error_message: null,
      published_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq("id", postId);
    if (updateError) {
      // Meta may already have published it. Do not retry blindly or risk a duplicate.
      await supabase.from("publish_logs").insert({ post_id: postId, action: "manual_publish_db_update_failed", success: false, response: { metaData, dbError: updateError.message } });
      return NextResponse.json({ error: "Meta đã nhận bài nhưng không cập nhật được trạng thái trong Supabase. Không bấm đăng lại; hãy kiểm tra Fanpage trước.", metaPostId }, { status: 500 });
    }

    await supabase.from("publish_logs").insert({ post_id: postId, action: "manual_publish", success: true, response: metaData });
    return NextResponse.json({ ok: true, metaPostId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Lỗi không xác định khi đăng bài.";
    if (postId) {
      await supabase.from("content_posts").update({ status: "failed", error_message: message, updated_at: new Date().toISOString() }).eq("id", postId);
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
