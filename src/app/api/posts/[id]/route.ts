import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isLocalRequest(request: Request) {
  const host = request.headers.get("host") || "";
  const origin = request.headers.get("origin");
  if (!/^(localhost|127\\.0\\.0\\.1)(:\\d+)?$/i.test(host)) return false;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    return ["localhost", "127.0.0.1"].includes(parsed.hostname) && parsed.host === host;
  } catch {
    return false;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DELETABLE_STATUSES = new Set(["draft", "queued", "failed"]);

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isLocalRequest(request)) {
    return NextResponse.json({ error: "Chỉ cho phép xóa bài từ ứng dụng chạy trên máy này." }, { status: 403 });
  }

  const { id } = await context.params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "Mã bài viết không hợp lệ." }, { status: 400 });
  }

  const { data: post, error: findError } = await supabase
    .from("content_posts")
    .select("id,status")
    .eq("id", id)
    .maybeSingle();

  if (findError) {
    return NextResponse.json({ error: "Không kiểm tra được trạng thái bài viết: " + findError.message }, { status: 500 });
  }
  if (!post) {
    return NextResponse.json({ error: "Bài viết không tồn tại hoặc đã được xóa." }, { status: 404 });
  }
  if (!DELETABLE_STATUSES.has(post.status)) {
    return NextResponse.json({ error: "Chỉ được xóa bài nháp, bài đang chờ hoặc bài đăng thất bại. Bài đã đăng được bảo vệ." }, { status: 409 });
  }

  const { data: deleted, error: deleteError } = await supabase
    .from("content_posts")
    .delete()
    .eq("id", id)
    .in("status", Array.from(DELETABLE_STATUSES))
    .select("id")
    .maybeSingle();

  if (deleteError) {
    return NextResponse.json({ error: "Không xóa được bài viết: " + deleteError.message }, { status: 500 });
  }
  if (!deleted) {
    return NextResponse.json({ error: "Trạng thái bài đã thay đổi; hãy tải lại danh sách trước khi xóa." }, { status: 409 });
  }

  return NextResponse.json({ ok: true, message: "Đã xóa bài chưa đăng khỏi lịch nội dung." });
}
