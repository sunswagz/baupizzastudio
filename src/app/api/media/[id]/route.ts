import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isLocalRequest(request: Request) {
  const host = request.headers.get("host") || "";
  const origin = request.headers.get("origin");
  if (!/^(localhost|127\\.0\\.1)(:\\d+)?$/i.test(host)) return false;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    return ["localhost", "127.0.0.1"].includes(parsed.hostname) && parsed.host === host;
  } catch {
    return false;
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isLocalRequest(request)) {
    return NextResponse.json({ error: "Chỉ cho phép quản lý thư viện trên máy chạy localhost." }, { status: 403 });
  }

  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "Mã ảnh không hợp lệ." }, { status: 400 });
  }

  const { data: asset, error: assetError } = await supabase
    .from("media_assets")
    .select("id,storage_path,use_count,is_active")
    .eq("id", id)
    .eq("is_active", true)
    .single();

  if (assetError || !asset) {
    return NextResponse.json({ error: "Không tìm thấy ảnh hoặc ảnh đã được xóa khỏi thư viện." }, { status: 404 });
  }

  const { count: linkedPosts, error: usageError } = await supabase
    .from("content_posts")
    .select("id", { count: "exact", head: true })
    .eq("media_asset_id", id);

  if (usageError) {
    return NextResponse.json({ error: "Không kiểm tra được bài viết đang sử dụng ảnh: " + usageError.message }, { status: 500 });
  }

  const mustKeepFile = (asset.use_count || 0) > 0 || (linkedPosts || 0) > 0;

  const { error: hideError } = await supabase
    .from("media_assets")
    .update({ is_active: false })
    .eq("id", id);

  if (hideError) {
    return NextResponse.json({ error: "Không thể xóa ảnh khỏi thư viện: " + hideError.message }, { status: 500 });
  }

  if (mustKeepFile) {
    return NextResponse.json({
      ok: true,
      message: "Đã ẩn ảnh khỏi thư viện. Tệp gốc được giữ lại để bảo toàn các bài viết đã hoặc đang tham chiếu ảnh này."
    });
  }

  const { error: storageError } = await supabase.storage.from("post-images").remove([asset.storage_path]);
  if (storageError) {
    await supabase.from("media_assets").update({ is_active: true }).eq("id", id);
    return NextResponse.json({ error: "Không xóa được tệp ảnh trong Storage; ảnh đã được khôi phục lại thư viện. " + storageError.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, message: "Đã xóa ảnh khỏi thư viện và Supabase Storage." });
}
