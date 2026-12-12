"use client";
import { useCallback, useEffect, useState } from "react";

type Overview = {
  brand?: { page_name: string };
  dna?: { positioning: string; voice_rules: Record<string,unknown>; prohibited_claims: string[] };
  pillars?: Array<{slug:string;name:string;description:string;target_share:number}>;
  evaluations?: Array<{total_score:number;passed:boolean;rewrite_applied:boolean;created_at:string}>;
  plans?: Array<{id:string;week_start:string;rationale:string;status:string}>;
  learning?: {enough_data:boolean;message?:string;observations?:Array<{segment:string;metrics:Record<string,number>}>;insights?:Array<{insight:string;confidence:number}>};
};
export default function BrainPage() {
  const [data,setData]=useState<Overview|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [plan,setPlan]=useState<any>(null);
  const load=useCallback(async()=>{
    const r=await fetch("/api/brain/overview",{cache:"no-store"});const j=await r.json();
    if(!r.ok)throw new Error(j.error||"Không tải được AI Brain");setData(j);
  },[]);
  useEffect(()=>{void load().catch(e=>setMessage(e.message));},[load]);
  async function run(path:string,body?:unknown){
    setBusy(true);setMessage("");
    try{const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body||{})});const j=await r.json();if(!r.ok)throw new Error(j.error||"Thao tác thất bại");if(j.plan)setPlan(j.plan);setMessage(j.message||"Đã hoàn tất.");await load();}
    catch(e){setMessage(e instanceof Error?e.message:"Có lỗi xảy ra.");}
    finally{setBusy(false);}
  }
  const scores=data?.evaluations||[];
  const avg=scores.length?Math.round(scores.reduce((s,x)=>s+x.total_score,0)/scores.length):null;
  return <main className="main" style={{maxWidth:1200,margin:"0 auto",padding:32}}>
    <div className="topline"><div><div className="eyebrow">BẦU PIZZA · INTELLIGENCE LAYER</div><h1>AI Content Brain</h1><div className="sub">Bộ não chiến lược nội dung: hiểu thương hiệu, lập kế hoạch, tự kiểm định và học từ số liệu thật.</div></div><a className="btn secondary" href="/">← Quay lại Studio</a></div>
    {message&&<div className="message">{message}</div>}
    <section className="stats">
      <div className="stat"><div className="stat-label">Điểm chất lượng TB · 20 bài gần nhất</div><div className="stat-value">{avg===null?"—":avg+"/100"}</div></div>
      <div className="stat"><div className="stat-label">Bài đã đánh giá</div><div className="stat-value">{scores.length}</div></div>
      <div className="stat"><div className="stat-label">Trụ cột nội dung</div><div className="stat-value">{data?.pillars?.length??"—"}</div></div>
      <div className="stat"><div className="stat-label">Kế hoạch tuần</div><div className="stat-value">{data?.plans?.length??"—"}</div></div>
    </section>
    <section className="panel">
      <h2>Giai đoạn 1 · Content Intelligence</h2>
      <h3>{data?.brand?.page_name||"Bầu Pizza Quỳnh Lưu"}</h3>
      <p>{data?.dna?.positioning||"Chưa có dữ liệu định vị thương hiệu."}</p>
      <div className="formgrid">
        {(data?.pillars||[]).map(p=><article className="stat" key={p.slug}><b>{p.name}</b><p className="muted">{p.description}</p><strong>{Math.round(p.target_share*100)}% mục tiêu</strong></article>)}
      </div>
      <div className="actions" style={{marginTop:16}}>
        <button className="btn" disabled={busy} onClick={()=>run("/api/brain/weekly-plan",{weekStart:new Date().toISOString().slice(0,10)})}>{busy?"Đang xử lý...":"Tạo kế hoạch nội dung 7 ngày"}</button>
        <button className="btn secondary" disabled={busy} onClick={()=>load()}>Làm mới dữ liệu</button>
      </div>
      {plan?.plan_json&&<div className="postlist">{plan.plan_json.map((p:any,i:number)=><article className="post" key={i}><div className="postbody"><b>{p.day_offset+1}. {p.slot} · {p.topic}</b><p>{p.objective}</p><small>{p.pillar} · {p.angle}</small></div></article>)}</div>}
      {data?.plans?.[0]&&<p className="muted">Kế hoạch gần nhất: tuần bắt đầu {data.plans[0].week_start}. {data.plans[0].rationale}</p>}
    </section>
    <section className="panel">
      <h2>Giai đoạn 2 · Self-Critic</h2>
      <p className="muted">Mỗi bài được chấm 8 tiêu chí. Nếu dưới 82/100 hoặc an toàn dữ kiện dưới 95, AI viết lại một lần và đánh giá lại. Bài không đạt sẽ ở trạng thái nháp, không vào lịch đăng tự động.</p>
      <div className="postlist">{scores.slice(0,8).map((x,i)=><article className="post" key={i}><div className="postbody"><b>{x.total_score}/100 · {x.passed?"Đạt chuẩn":"Chưa đạt"}</b><div className="muted">{new Date(x.created_at).toLocaleString("vi-VN")} · {x.rewrite_applied?"Đã tự viết lại":"Không cần viết lại"}</div></div></article>)}</div>
    </section>
    <section className="panel">
      <h2>Giai đoạn 3 · Learning Brain</h2>
      <p>{data?.learning?.enough_data? "Đã tổng hợp dữ liệu tương tác thực tế từ Meta. AI chỉ được phép rút ra xu hướng có bằng chứng.":(data?.learning?.message||"Chưa có dữ liệu hiệu quả thực tế.")}</p>
      <button className="btn" disabled={busy} onClick={()=>run("/api/brain/sync-performance")}>{busy?"Đang đồng bộ...":"Đồng bộ tương tác thật từ Facebook"}</button>
      {data?.learning?.observations?.map(x=><p key={x.segment}><b>{x.segment}:</b> {Object.entries(x.metrics).map(([k,v])=>k+" "+v).join(" · ")}</p>)}{data?.learning?.insights?.map((x,i)=><article className="stat" key={i}><b>{x.insight}</b><p className="muted">Mức tin cậy: {Math.round(x.confidence*100)}%</p></article>)}
      <p className="muted">Nếu Meta từ chối quyền đọc tương tác, hãy cấp quyền pages_read_engagement và quyền ANALYZE cho tài khoản/Page. Không có số liệu thì Brain không tự suy diễn hiệu quả.</p>
    </section>
  </main>;
}
