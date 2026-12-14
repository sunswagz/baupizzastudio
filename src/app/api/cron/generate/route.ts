import { NextResponse } from "next/server";
import { authorized } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { generatePost, selectAndUseLibraryImage } from "@/lib/content";
import { createWeeklyPlan } from "@/lib/brain";
import { validateGeneratedPost } from "@/lib/quality";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TZ = "Asia/Ho_Chi_Minh";
const SLOTS = ["10:30", "17:30"];

function localParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
    weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(date);
  const get = (key: string) => parts.find(part => part.type === key)?.value || "";
  return {
    year: Number(get("year")), month: Number(get("month")), day: Number(get("day")),
    weekday: get("weekday"), hour: Number(get("hour")), minute: Number(get("minute"))
  };
}

function dateKey(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function mondayOfWeek(date: Date) {
  const p = localParts(date);
  const offset = ({ Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 } as Record<string, number>)[p.weekday] ?? 0;
  const monday = new Date(Date.UTC(p.year, p.month - 1, p.day - offset));
  return dateKey(monday.getUTCFullYear(), monday.getUTCMonth() + 1, monday.getUTCDate());
}

function addLocalDays(date: Date, days: number) {
  const p = localParts(date);
  const next = new Date(Date.UTC(p.year, p.month - 1, p.day + days, 12));
  return dateKey(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
}

function weekdayForDate(dateString: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" })
    .format(new Date(`${dateString}T12:00:00+07:00`));
}

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: brand, error: brandError } = await supabase.from("brand_profiles")
    .select("id,brand_facts").eq("slug", "bau-pizza-quynh-luu").eq("active", true).single();
  if (brandError || !brand) return NextResponse.json({ error: "Không tìm thấy hồ sơ thương hiệu: " + (brandError?.message || "missing") }, { status: 404 });

  const now = new Date();
  const results: Array<Record<string, unknown>> = [];
  const plans = new Map<string, any>();
  const horizonDays = 7;
  const minLeadMs = 5 * 60 * 1000;

  // Maintain a rolling seven-day queue (up to 14 future posts), not merely the next two slots.
  for (let dayOffset = 0; dayOffset < horizonDays; dayOffset++) {
    const date = addLocalDays(now, dayOffset);
    const weekday = weekdayForDate(date);
    const dayIndex = ({ Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 } as Record<string, number>)[weekday] ?? 0;
    const weekStart = mondayOfWeek(new Date(`${date}T12:00:00+07:00`));

    let plan = plans.get(weekStart);
    if (!plan) {
      const { data: savedPlan, error: planError } = await supabase.from("weekly_content_plans")
        .select("plan_json,week_start").eq("brand_id", brand.id).eq("week_start", weekStart)
        .eq("status", "active").maybeSingle();
      if (planError) {
        results.push({ weekStart, error: "Không đọc được kế hoạch tuần: " + planError.message });
        continue;
      }
      try {
        plan = savedPlan || await createWeeklyPlan(brand.id, weekStart);
        plans.set(weekStart, plan);
      } catch (error) {
        results.push({ weekStart, error: "Không lập được kế hoạch tuần: " + (error instanceof Error ? error.message : "unknown") });
        continue;
      }
    }

    const planPosts = Array.isArray(plan?.plan_json) ? plan.plan_json : [];
    for (const slot of SLOTS) {
      const scheduledAt = new Date(`${date}T${slot}:00+07:00`);
      if (scheduledAt.getTime() < now.getTime() + minLeadMs) {
        results.push({ slotKey: `${date}-${slot}`, skipped: "slot đã qua hoặc quá sát giờ" });
        continue;
      }

      const slotKey = `${date}-${slot}`;
      const { data: existing, error: existingError } = await supabase.from("content_posts")
        .select("id,status").eq("brand_id", brand.id).eq("slot_key", slotKey).maybeSingle();
      if (existingError) {
        results.push({ slotKey, error: existingError.message });
        continue;
      }
      if (existing) {
        results.push({ slotKey, skipped: "already exists", status: existing.status });
        continue;
      }

      const planItem = planPosts.find((item: any) => item.day_offset === dayIndex && item.slot === slot);
      const strategyBrief = planItem
        ? JSON.stringify(planItem)
        : "Chọn một góc nội dung mới, thực tế, không lặp các bài gần đây.";
      try {
        const selected = await selectAndUseLibraryImage(brand.id);
        const generated = await generatePost(slot, selected.imageUrl, strategyBrief);
        const { data: recent, error: recentError } = await supabase.from("content_posts").select("caption")
          .eq("brand_id", brand.id).order("scheduled_at", { ascending: false }).limit(20);
        if (recentError) throw new Error("Không kiểm tra được nội dung trùng lặp: " + recentError.message);

        const check = validateGeneratedPost({
          topic: generated.topic, caption: generated.caption,
          recentCaptions: (recent || []).map((post: { caption: string }) => post.caption)
        });
        const finalStatus = check.passed ? "queued" : "draft";
        const { data: inserted, error: insertError } = await supabase.from("content_posts").insert({
          brand_id: brand.id, slot_key: slotKey, scheduled_at: scheduledAt.toISOString(),
          status: finalStatus, topic: generated.topic, caption: generated.caption,
          image_prompt: generated.image_prompt, image_url: selected.imageUrl, media_asset_id: selected.assetId,
          content_pillar: planItem?.pillar || null, creative_angle: planItem?.angle || null,
          strategy_notes: planItem?.objective || null, quality_score: check.score,
          quality_passed: check.passed, error_message: check.issues.length ? check.issues.join(" ") : null
        }).select("id").single();

        if (insertError || !inserted) {
          // A concurrent scheduler may have inserted the same unique slot. Do not treat that as a lost queue.
          if (insertError?.code === "23505") {
            results.push({ slotKey, skipped: "slot đã được tiến trình khác tạo" });
            continue;
          }
          throw new Error(insertError?.message || "Không lưu được bài.");
        }
        results.push({
          id: inserted.id, slotKey, status: finalStatus, qualityScore: check.score,
          qualityPassed: check.passed, qualityIssues: check.issues
        });
      } catch (error) {
        results.push({ slotKey, error: error instanceof Error ? error.message : "Lỗi không xác định" });
      }
    }
  }

  const { count: queuedCount, error: countError } = await supabase.from("content_posts")
    .select("id", { count: "exact", head: true }).eq("brand_id", brand.id).eq("status", "queued")
    .gte("scheduled_at", now.toISOString());
  return NextResponse.json({
    ok: !countError && results.every(item => !item.error),
    horizon_days: horizonDays, target_queue_posts: horizonDays * SLOTS.length,
    queued_future_posts: queuedCount ?? null, results,
    ...(countError ? { queue_count_error: countError.message } : {})
  });
}
