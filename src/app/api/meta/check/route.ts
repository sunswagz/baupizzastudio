import { NextResponse } from "next/server";
export const runtime="nodejs";
export async function POST(req:Request){
 const host=req.headers.get("host")||"";
 if(!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host))return NextResponse.json({error:"Chỉ cho phép kiểm tra Meta từ localhost."},{status:403});
 const {pageId,pageToken}=await req.json();
 if(!/^\d{5,30}$/.test(String(pageId||""))||typeof pageToken!=="string"||pageToken.length<20)return NextResponse.json({error:"Page ID hoặc token không hợp lệ."},{status:400});
 const url=new URL(`https://graph.facebook.com/v27.0/${encodeURIComponent(pageId)}`);
 url.searchParams.set("fields","id,name");
 url.searchParams.set("access_token",pageToken);
 const r=await fetch(url,{cache:"no-store"});
 const data=await r.json();
 if(!r.ok||data.error)return NextResponse.json({error:data.error?.message||"Meta từ chối token/Page ID."},{status:400});
 return NextResponse.json({ok:true,page:{id:data.id,name:data.name}});
}
