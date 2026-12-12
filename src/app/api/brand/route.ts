import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
export const runtime="nodejs";
const slug="bau-pizza-quynh-luu";
export async function GET(){
 const {data,error}=await supabase.from("brand_profiles").select("page_name,brand_facts").eq("slug",slug).single();
 if(error||!data)return NextResponse.json({error:error?.message||"Brand not found"},{status:500});
 const f=(data.brand_facts||{}) as Record<string,string>;
 return NextResponse.json({brand:{page_name:data.page_name,...f}});
}
export async function PUT(req:Request){
 const body=await req.json();
 const keys=["phone","address","hours","menu","prices","promotions","delivery","tone","cta","extra"];
 const facts:Record<string,string>={};
 for(const k of keys)facts[k]=String(body[k]||"").slice(0,10000);
 const pageName=String(body.page_name||"Bầu Pizza Quỳnh Lưu").slice(0,200);
 const {error}=await supabase.from("brand_profiles").update({page_name:pageName,brand_facts:facts,updated_at:new Date().toISOString()}).eq("slug",slug);
 if(error)return NextResponse.json({error:error.message},{status:500});
 return NextResponse.json({ok:true});
}
