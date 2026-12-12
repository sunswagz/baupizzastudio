import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
export const runtime = "nodejs";
function localOnly(req:Request){const host=req.headers.get("host")||"";return /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);}
export async function PUT(req:Request){
  if(!localOnly(req))return NextResponse.json({error:"Chỉ cho phép sửa Brand DNA trên máy này."},{status:403});
  try{
    const body=await req.json();
    const {data:brand,error:brandError}=await supabase.from("brand_profiles").select("id").eq("slug","bau-pizza-quynh-luu").single();
    if(brandError||!brand)return NextResponse.json({error:"Không tìm thấy hồ sơ thương hiệu."},{status:404});
    const lines=(v:unknown)=>String(v||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(0,30);
    const positioning=String(body.positioning||"").trim().slice(0,2000);
    const voiceRules={language:"vi",tone:String(body.tone||"").trim().slice(0,1000),caption_style:String(body.captionStyle||"").trim().slice(0,2000)};
    const {error}=await supabase.from("brand_dna").upsert({
      brand_id:brand.id,positioning,audience_segments:lines(body.audienceSegments),
      voice_rules:voiceRules,verified_claims:lines(body.verifiedClaims),
      prohibited_claims:lines(body.prohibitedClaims),differentiators:lines(body.differentiators),
      updated_at:new Date().toISOString()
    },{onConflict:"brand_id"});
    if(error)throw new Error(error.message);
    return NextResponse.json({ok:true});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Không lưu được Brand DNA."},{status:500});}
}
