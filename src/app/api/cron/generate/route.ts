import { NextResponse } from "next/server";
import { authorized } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { generatePost, selectAndUseLibraryImage } from "@/lib/content";
import { createWeeklyPlan, runQualityGate } from "@/lib/brain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function localDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit",
    weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(date);
  const get = (k: string) => parts.find(p => p.type === k)?.value || "";
  return { year: Number(get("year")), month: Number(get("month")), day: Number(get("day")), weekday: get("weekday"), hour: Number(get("hour")), minute: Number(get("minute")) };
}
function dateKey(y:number,m:number,d:number) { return `${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`; }
function mondayOfWeek(y:number,m:number,d:number,weekday:string) {
  const offset = ({Mon:0,Tue:1,Wed:2,Thu:3,Fri:4,Sat:5,Sun:6} as Record<string,number>)[weekday] ?? 0;
  const dt = new Date(Date.UTC(y,m-1,d-offset));
  return dateKey(dt.getUTCFullYear(),dt.getUTCMonth()+1,dt.getUTCDate());
}
export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data: brand, error: brandError } = await supabase.from("brand_profiles")
    .select("id,brand_facts").eq("slug", "bau-pizza-quynh-luu").eq("active", true).single();
  if (brandError || !brand) return NextResponse.json({ error: "Không tìm thấy hồ sơ thương hiệu." }, { status: 404 });

  const now = new Date();
  const parts = localDateParts(now);
  const today = dateKey(parts.year,parts.month,parts.day);
  const weekStart = mondayOfWeek(parts.year,parts.month,parts.day,parts.weekday);
  let { data: plan } = await supabase.from("weekly_content_plans").select("plan_json,week_start")
    .eq("brand_id",brand.id).eq("week_start",weekStart).eq("status","active").maybeSingle();
  if (!plan) {
    try { plan = await createWeeklyPlan(brand.id,weekStart); }
    catch (e) { return NextResponse.json({ error: "Không lập được kế hoạch tuần: " + (e instanceof Error ? e.message : "unknown") }, { status: 500 }); }
  }
  if (!plan) return NextResponse.json({ error: "Kế hoạch tuần không khả dụng." }, { status: 500 });
  const dayOffset = ({Mon:0,Tue:1,Wed:2,Thu:3,Fri:4,Sat:5,Sun:6} as Record<string,number>)[parts.weekday] ?? 0;
  const planPosts = Array.isArray(plan.plan_json) ? plan.plan_json : [];
  const results = [];

  for (const slot of ["10:30","17:30"]) {
    const [hour,minute] = slot.split(":").map(Number);
    let scheduled = new Date(`${today}T${slot}:00+07:00`);
    if (scheduled.getTime() < now.getTime() - 10*60*1000) {
      const next = new Date(scheduled.getTime()+24*60*60*1000);
      scheduled = next;
    }
    const local = localDateParts(scheduled);
    const slotDate = dateKey(local.year,local.month,local.day);
    const slotKey = `${slotDate}-${slot}`;
    const { data: existing, error: existingError } = await supabase.from("content_posts")
      .select("id").eq("brand_id",brand.id).eq("slot_key",slotKey).maybeSingle();
    if (existingError) { results.push({slotKey,error:existingError.message}); continue; }
    if (existing) { results.push({slotKey,skipped:"already exists"}); continue; }

    const targetWeekday = localDateParts(scheduled).weekday;
    const targetDayOffset = ({Mon:0,Tue:1,Wed:2,Thu:3,Fri:4,Sat:5,Sun:6} as Record<string,number>)[targetWeekday] ?? dayOffset;
    const planItem = planPosts.find((p:any)=>p.day_offset===targetDayOffset && p.slot===slot) || planPosts.find((p:any)=>p.slot===slot);
    const strategyBrief = planItem ? JSON.stringify(planItem) : "Không có mục kế hoạch khớp; chọn góc nội dung mới, không lặp.";
    try {
      const selected = await selectAndUseLibraryImage(brand.id);
      const generated = await generatePost(slot,selected.imageUrl,strategyBrief);
      const { data: inserted, error: insertError } = await supabase.from("content_posts").insert({
        brand_id:brand.id,slot_key:slotKey,scheduled_at:scheduled.toISOString(),status:"draft",
        topic:generated.topic,caption:generated.caption,image_prompt:generated.image_prompt,
        image_url:selected.imageUrl,media_asset_id:selected.assetId,
        content_pillar:planItem?.pillar || null,creative_angle:planItem?.angle || null,
        strategy_notes:planItem?.objective || null
      }).select("id").single();
      if (insertError || !inserted) throw new Error(insertError?.message || "Không lưu được bài.");
      const { data: recent } = await supabase.from("content_posts").select("caption")
        .eq("brand_id",brand.id).neq("id",inserted.id).order("scheduled_at",{ascending:false}).limit(15);
      const gate = await runQualityGate({
        postId:inserted.id,topic:generated.topic,caption:generated.caption,imageUrl:selected.imageUrl,
        brandFacts:(brand.brand_facts||{}) as Record<string,unknown>,
        recentCaptions:(recent||[]).map((p:{caption:string})=>p.caption)
      });
      const finalStatus = gate.review.passed ? "queued" : "draft";
      const { error: updateError } = await supabase.from("content_posts").update({
        caption:gate.caption,quality_score:gate.review.total_score,quality_passed:gate.review.passed,
        status:finalStatus,updated_at:new Date().toISOString()
      }).eq("id",inserted.id);
      if (updateError) throw new Error("Không cập nhật được kết quả AI Brain: "+updateError.message);
      results.push({id:inserted.id,slotKey,status:finalStatus,qualityScore:gate.review.total_score,qualityPassed:gate.review.passed,rewriteApplied:gate.rewriteApplied});
    } catch (e) {
      results.push({slotKey,error:e instanceof Error?e.message:"Lỗi không xác định"});
    }
  }
  return NextResponse.json({ok:true,weekStart,results});
}
