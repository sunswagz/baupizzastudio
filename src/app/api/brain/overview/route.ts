import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { buildLearningSummary } from "@/lib/brain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { data: brand, error: brandError } = await supabase.from("brand_profiles")
    .select("id,page_name,brand_facts").eq("slug", "bau-pizza-quynh-luu").single();
  if (brandError || !brand) return NextResponse.json({ error: brandError?.message || "Không tìm thấy thương hiệu." }, { status: 404 });
  const [dna, pillars, checkedPosts, plans, learning] = await Promise.all([
    supabase.from("brand_dna").select("*").eq("brand_id", brand.id).maybeSingle(),
    supabase.from("content_pillars").select("*").eq("brand_id", brand.id).eq("active", true).order("name"),
    supabase.from("content_posts").select("id,topic,quality_score,quality_passed,updated_at").not("quality_score", "is", null).order("updated_at", { ascending: false }).limit(20),
    supabase.from("weekly_content_plans").select("id,week_start,rationale,status,created_at").eq("brand_id", brand.id).order("week_start", { ascending: false }).limit(4),
    buildLearningSummary(brand.id)
  ]);
  const errors = [dna.error,pillars.error,checkedPosts.error,plans.error].filter(Boolean);
  if (errors.length) return NextResponse.json({ error: errors.map((e:any)=>e.message).join("; ") }, { status: 500 });
  return NextResponse.json({
    brand: { page_name: brand.page_name, facts: brand.brand_facts },
    dna: dna.data, pillars: pillars.data || [], checks: checkedPosts.data || [],
    plans: plans.data || [], learning
  });
}
