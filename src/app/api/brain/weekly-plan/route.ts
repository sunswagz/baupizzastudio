import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { createWeeklyPlan } from "@/lib/brain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function localOnly(req: Request) {
  const host = req.headers.get("host") || "";
  return /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
}
export async function GET() {
  const { data: brand } = await supabase.from("brand_profiles").select("id")
    .eq("slug", "bau-pizza-quynh-luu").single();
  if (!brand) return NextResponse.json({ error: "Không tìm thấy thương hiệu." }, { status: 404 });
  const { data, error } = await supabase.from("weekly_content_plans").select("*")
    .eq("brand_id", brand.id).order("week_start", { ascending: false }).limit(8);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ plans: data || [] });
}
export async function POST(req: Request) {
  if (!localOnly(req)) return NextResponse.json({ error: "Chỉ cho phép tạo kế hoạch từ ứng dụng trên máy này." }, { status: 403 });
  try {
    const body = await req.json().catch(() => ({}));
    const requestedDate = typeof body.weekStart === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.weekStart)
      ? body.weekStart : new Date().toISOString().slice(0, 10);
    const monday = new Date(requestedDate + "T00:00:00.000Z");
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    const weekStart = monday.toISOString().slice(0, 10);
    const { data: brand, error } = await supabase.from("brand_profiles").select("id")
      .eq("slug", "bau-pizza-quynh-luu").eq("active", true).single();
    if (error || !brand) return NextResponse.json({ error: "Không tìm thấy hồ sơ thương hiệu." }, { status: 404 });
    const plan = await createWeeklyPlan(brand.id, weekStart);
    return NextResponse.json({ ok: true, plan });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Không tạo được kế hoạch tuần." }, { status: 500 });
  }
}
