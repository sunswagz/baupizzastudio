"use client";
import { useCallback, useEffect, useState } from "react";

type Asset = {id:string;storage_path:string;category:string;description:string|null;use_count:number;public_url:string};
type Post = {id:string;topic:string;caption:string;status:string;scheduled_at:string;image_url:string|null;error_message:string|null;quality_score?:number|null;quality_passed?:boolean};
type Brand = {page_name:string;address:string;phone:string;hours:string;menu:string;prices:string;promotions:string;delivery:string;tone:string;cta:string;extra:string};
const blank:Brand={page_name:"Bầu Pizza Quỳnh Lưu",address:"",phone:"",hours:"",menu:"",prices:"",promotions:"",delivery:"",tone:"Gần gũi, tự nhiên, thân thiện; viết tiếng Việt, không phóng đại.",cta:"Mời khách nhắn tin hoặc ghé quán một cách nhẹ nhàng.",extra:""};
const cats=[["all","Tất cả"],["pizza","Pizza"],["food","Món ăn"],["drink","Đồ uống"],["interior","Không gian quán"],["people","Nhân viên / khách"],["other","Khác"]];
export default function Home(){
 const [tab,setTab]=useState("home"),[assets,setAssets]=useState<Asset[]>([]),[posts,setPosts]=useState<Post[]>([]),[brand,setBrand]=useState<Brand>(blank);
 const [category,setCategory]=useState("all"),[files,setFiles]=useState<FileList|null>(null),[busy,setBusy]=useState(false),[msg,setMsg]=useState(""),[err,setErr]=useState(false);
 const [pageId,setPageId]=useState(""),[pageToken,setPageToken]=useState(""),[metaResult,setMetaResult]=useState("");
 const [publishingId,setPublishingId]=useState<string|null>(null),[deletingId,setDeletingId]=useState<string|null>(null),[deletingPostId,setDeletingPostId]=useState<string|null>(null);
 const [autoPublish,setAutoPublish]=useState(false),[autoBusy,setAutoBusy]=useState(false);
 const notify=(s:string,e=false)=>{setMsg(s);setErr(e)};
 const loadAssets=useCallback(async()=>{const r=await fetch("/api/media/list",{cache:"no-store"});const j=await r.json();if(!r.ok)throw Error(j.error||"Không tải được ảnh");setAssets(j.assets||[]);},[]);
 const loadPosts=useCallback(async()=>{const r=await fetch("/api/posts",{cache:"no-store"});const j=await r.json();if(!r.ok)throw Error(j.error||"Không tải được bài");const rows=(j.posts||[]).slice();const now=Date.now();rows.sort((a:Post,b:Post)=>{const at=new Date(a.scheduled_at).getTime(),bt=new Date(b.scheduled_at).getTime();const af=at>=now,bf=bt>=now;if(af!==bf)return af?-1:1;return af?at-bt:bt-at;});setPosts(rows);},[]);
 const loadBrand=useCallback(async()=>{const r=await fetch("/api/brand",{cache:"no-store"});const j=await r.json();if(!r.ok)throw Error(j.error||"Không tải được cấu hình");setBrand({...blank,...j.brand});},[]);
 useEffect(()=>{void Promise.all([loadAssets(),loadPosts(),loadBrand()]).catch(e=>notify(e.message,true));void fetch("/api/settings/automation",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(j=>{if(j)setAutoPublish(!!j.enabled);}).catch(()=>{});},[loadAssets,loadPosts,loadBrand]);
 async function upload(){if(!files?.length)return notify("Chọn ảnh trước đã.",true);if(assets.length+files.length>100)return notify("Thư viện giới hạn 100 ảnh.",true);setBusy(true);try{let n=0;for(const f of Array.from(files)){const fd=new FormData();fd.append("file",f);fd.append("category",category==="all"?"other":category);const r=await fetch("/api/media/upload",{method:"POST",body:fd});const j=await r.json();if(!r.ok)throw Error(j.error);n++;}setFiles(null);const el=document.getElementById("files") as HTMLInputElement|null;if(el)el.value="";await loadAssets();notify(`Đã tải ${n} ảnh.`);}catch(e){notify(e instanceof Error?e.message:"Tải ảnh lỗi",true);}finally{setBusy(false);}}
 async function deleteAsset(asset:Asset){
  const used=asset.use_count>0;
  const warning=used
   ? `Ảnh này đã được dùng ${asset.use_count} lần. Ảnh sẽ bị ẩn khỏi thư viện nhưng được giữ lại để bài viết cũ không bị mất ảnh. Tiếp tục?`
   : "Xóa ảnh này khỏi thư viện và kho lưu trữ? Thao tác không thể hoàn tác.";
  if(!window.confirm(warning))return;
  setDeletingId(asset.id);
  try{
   const r=await fetch(`/api/media/${encodeURIComponent(asset.id)}`,{method:"DELETE"});
   const j=await r.json();
   if(!r.ok)throw Error(j.error||"Không xóa được ảnh.");
   await loadAssets();
   notify(j.message||"Đã xóa ảnh khỏi thư viện.");
  }catch(e){notify(e instanceof Error?e.message:"Lỗi xóa ảnh.",true);}
  finally{setDeletingId(null);}
 }
 async function saveBrand(){setBusy(true);try{const r=await fetch("/api/brand",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(brand)});const j=await r.json();if(!r.ok)throw Error(j.error);notify("Đã lưu hồ sơ thương hiệu. AI sẽ sử dụng dữ liệu này khi viết bài.");}catch(e){notify(e instanceof Error?e.message:"Lỗi lưu",true);}finally{setBusy(false);}}
 async function generateManualPost(){
  if(busy)return;
  setBusy(true);
  notify("Đang yêu cầu OpenAI tạo bài thử...",false);
  try{
   const r=await fetch("/api/posts",{method:"POST",headers:{"Content-Type":"application/json"}});
   const j=await r.json();
   if(!r.ok)throw Error(j.error||"Không tạo được bài thử.");
   await loadPosts();
   notify("Đã tạo bản nháp bằng OpenAI. Bài chưa được đăng lên Facebook.",false);
  }catch(e){notify(e instanceof Error?e.message:"Lỗi tạo bài thử bằng OpenAI.",true);}
  finally{setBusy(false);}
 }
 async function testMeta(){setBusy(true);setMetaResult("Đang kiểm tra và lưu Page Access Token...");try{const r=await fetch("/api/meta/check",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({pageId,pageToken})});const j=await r.json();if(!r.ok)throw Error(j.error);setMetaResult(`Đã xác minh và LƯU token cho ${j.page.name} (ID ${j.page.id}). Từ nay chức năng đăng bài dùng token này, không dùng token cũ.`);}catch(e){setMetaResult(e instanceof Error?e.message:"Không kiểm tra được.");}finally{setBusy(false);}}
 async function toggleAutoPublish(){setAutoBusy(true);try{const r=await fetch("/api/settings/automation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({enabled:!autoPublish})});const j=await r.json();if(!r.ok)throw Error(j.error||"Không đổi được chế độ tự động.");setAutoPublish(!!j.enabled);notify(j.enabled?"ĐÃ BẬT đăng bài tự động. Hệ thống sẽ đăng bài đạt kiểm định vào lịch 10:30 và 17:30.":"Đã tạm dừng đăng bài tự động.");}catch(e){notify(e instanceof Error?e.message:"Không đổi được chế độ tự động.",true);}finally{setAutoBusy(false);}}
 async function deletePost(post:Post){
  if(!["draft","queued","failed"].includes(post.status))return notify("Chỉ có thể xóa bài chưa đăng.",true);
  if(!window.confirm(`Xóa bài “${post.topic}” khỏi lịch nội dung? Thao tác này không thể hoàn tác. Bài đã đăng sẽ không bị ảnh hưởng.`))return;
  setDeletingPostId(post.id);
  try{
   const r=await fetch(`/api/posts/${encodeURIComponent(post.id)}`,{method:"DELETE"});
   const j=await r.json();
   if(!r.ok)throw Error(j.error||"Không xóa được bài viết.");
   await loadPosts();
   notify(j.message||"Đã xóa bài viết chưa đăng.");
  }catch(e){notify(e instanceof Error?e.message:"Lỗi xóa bài viết.",true);}
  finally{setDeletingPostId(null);}
 }
 async function publishPost(post:Post){
  if(!window.confirm(`Đăng bài này lên Fanpage ngay bây giờ?\\n\\n${post.topic}\\n\\nBài sẽ được đăng công khai và không thể tự động thu hồi.`))return;
  setPublishingId(post.id);notify("Đang gửi bài lên Facebook...",false);
  try{
   const r=await fetch("/api/meta/publish",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({postId:post.id})});
   const j=await r.json();if(!r.ok)throw Error(j.error||"Đăng bài thất bại.");
   notify(`Đã đăng thành công lên Fanpage. Meta Post ID: ${j.metaPostId||"đã nhận"}`);
   await loadPosts();
  }catch(e){notify(e instanceof Error?e.message:"Không đăng được bài.",true);await loadPosts().catch(()=>{});}
  finally{setPublishingId(null);}
 }
 const filtered=category==="all"?assets:assets.filter(a=>a.category===category);
 const nav=[["home","▦","Tổng quan"],["media","▧","Thư viện ảnh"],["posts","▤","Nội dung & lịch đăng"],["settings","⚙","Cấu hình"]];
 const field=(key:keyof Brand,label:string,placeholder:string,multi=false)=><label className="field"><span>{label}</span>{multi?<textarea value={brand[key]} placeholder={placeholder} onChange={e=>setBrand({...brand,[key]:e.target.value})}/>:<input value={brand[key]} placeholder={placeholder} onChange={e=>setBrand({...brand,[key]:e.target.value})}/>}</label>;
 return <div className="shell"><aside className="sidebar"><div className="brand">BAU PIZZA<small>QUỲNH LƯU · CONTENT STUDIO</small></div><div className="nav-label">Không gian làm việc</div>{nav.map(([id,ico,label])=><button key={id} className={`nav-item ${tab===id?"active":""}`} onClick={()=>{setTab(id);notify("");}}>{ico}　{label}</button>)}<a className="nav-item" href="/brain">✦　AI Content Brain</a><div className="side-note">Đăng bài tự động chỉ hoạt động khi Meta đã kết nối, AUTO_PUBLISH=true và máy tính luôn bật.</div></aside>
 <main className="main"><div className="topline"><div><div className="eyebrow">Bảng điều khiển</div><h1>{tab==="home"?"Xin chào, Bầu Pizza!":nav.find(x=>x[0]===tab)?.[2]}</h1><div className="sub">Quản lý nội dung và hoạt động Fanpage Bầu Pizza Quỳnh Lưu.</div></div><div className="status">● AUTO PUBLISH: {autoPublish?"ĐANG BẬT":"ĐANG TẮT"}</div></div>
 {msg&&<div className={`message ${err?"error":""}`}>{msg}</div>}
 {tab==="home"&&<><section className="stats"><div className="stat"><div className="stat-label">Ảnh trong thư viện</div><div className="stat-value">{assets.length}<small> / 100</small></div></div><div className="stat"><div className="stat-label">Bài trong hệ thống</div><div className="stat-value">{posts.length}</div></div><div className="stat"><div className="stat-label">Giờ đăng</div><div className="stat-value">10:30 · 17:30</div></div></section><section className="panel"><h2>Quy trình tự động</h2><p className="muted">AI viết nội dung dựa trên hồ sơ thương hiệu → chọn luân phiên ảnh thật → đưa vào lịch → đăng Fanpage khi kết nối Meta hợp lệ và bật chế độ tự động.</p><div className="actions"><button className="btn" onClick={()=>setTab("settings")}>Hoàn thiện thông tin quán</button><button className="btn secondary" onClick={()=>setTab("posts")}>Xem lịch bài viết</button></div></section></>}
 {tab==="media"&&<><section className="panel"><div className="panel-head"><div><h2>Thư viện ảnh thật</h2><div className="muted">Tối đa 100 ảnh, JPG/PNG, 10 MB mỗi ảnh.</div></div><b>{assets.length}/100</b></div><div className="uploadbox"><b>Chọn ảnh từ máy tính</b><div className="muted">Ảnh pizza, món ăn, đồ uống, không gian quán...</div><select value={category==="all"?"other":category} onChange={e=>setCategory(e.target.value)}>{cats.filter(x=>x[0]!=="all").map(x=><option value={x[0]}>{x[1]}</option>)}</select><input id="files" type="file" accept="image/jpeg,image/png" multiple onChange={e=>setFiles(e.target.files)}/><p className="muted">{files?.length||0} ảnh được chọn</p><button className="btn" disabled={busy} onClick={upload}>{busy?"Đang tải...":"Tải ảnh lên thư viện"}</button></div></section><section className="panel"><div className="panel-head"><h2>Ảnh đã tải lên</h2><button className="btn secondary" onClick={()=>void loadAssets()}>Làm mới</button></div><div className="gallery">{filtered.map(a=><article className="asset" key={a.id}><img src={a.public_url} alt={a.description||""}/><div className="asset-info"><b>{a.description||a.storage_path.split("/").pop()}</b><div className="asset-meta">{a.category} · Đã dùng {a.use_count} lần</div><button className="btn secondary" style={{marginTop:8,color:"#b42318",borderColor:"#f0b7b2"}} disabled={busy||deletingId===a.id} onClick={()=>void deleteAsset(a)}>{deletingId===a.id?"Đang xóa...":"🗑 Xóa ảnh"}</button></div></article>)}</div></section></>}
 {tab==="posts"&&<section className="panel"><div className="panel-head"><div><h2>Nội dung & lịch đăng</h2><div className="muted">Bài sắp tới được xếp theo ngày giờ Việt Nam; lịch cũ nằm phía dưới.</div></div><div className="actions"><button className="btn" disabled={busy} onClick={()=>void generateManualPost()}>{busy?"Đang tạo bài...":"Tạo bài thử bằng OpenAI"}</button><button className="btn secondary" onClick={()=>void loadPosts()}>Làm mới</button></div></div><div className="stats" style={{marginBottom:16}}><div className="stat"><div className="stat-label">Bài đang chờ</div><div className="stat-value">{posts.filter(p=>p.status==="queued").length}</div></div><div className="stat"><div className="stat-label">Bài đã đăng</div><div className="stat-value">{posts.filter(p=>p.status==="published").length}</div></div><div className="stat"><div className="stat-label">Bản nháp</div><div className="stat-value">{posts.filter(p=>p.status==="draft").length}</div></div><div className="stat"><div className="stat-label">Bài lỗi</div><div className="stat-value">{posts.filter(p=>p.status==="failed").length}</div></div></div>{posts.length===0?<div className="empty">Chưa có bài. Hãy tạo bài thử bằng OpenAI trước.</div>:<div className="postlist">{posts.map(p=><article className="post" key={p.id}>{p.image_url&&<img src={p.image_url} alt="Ảnh bài đăng"/>}<div className="postbody"><b>{p.topic}</b><div className="muted">{new Date(p.scheduled_at).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"})} · <strong>{p.status}</strong> · Kiểm tra: {p.quality_score===null||p.quality_score===undefined?"chưa kiểm tra":p.quality_passed?"hợp lệ":"cần xem lại"}</div><p>{p.caption}</p>{p.error_message&&<div className="message error">{p.error_message}</div>}{(p.status==="draft"||p.status==="failed"||p.status==="queued")&&<button className="btn" disabled={!!publishingId||p.quality_passed===false} onClick={()=>void publishPost(p)}>{publishingId===p.id?"Đang đăng...":p.quality_passed===false?"Cần kiểm tra lại":"Đăng thử lên Fanpage ngay"}</button>}{(p.status==="draft"||p.status==="failed"||p.status==="queued")&&<button className="btn secondary" style={{marginLeft:8,color:"#b42318",borderColor:"#f0b7b2"}} disabled={!!publishingId||deletingPostId===p.id} onClick={()=>void deletePost(p)}>{deletingPostId===p.id?"Đang xóa...":"🗑 Xóa bài"}</button>}{p.status==="published"&&<div className="muted">Đã đăng lên Facebook.</div>}</div></article>)}</div>}</section>}
 {tab==="settings"&&<><section className="panel"><div className="panel-head"><div><h2>Trí nhớ thương hiệu của AI</h2><div className="muted">Thông tin bạn nhập ở đây sẽ được đưa vào prompt mỗi lần AI tạo bài.</div></div></div><div className="formgrid">{field("page_name","Tên thương hiệu / Fanpage","Bầu Pizza Quỳnh Lưu")}{field("phone","Số điện thoại","Nhập số điện thoại")}{field("address","Địa chỉ chính xác","Địa chỉ quán")}{field("hours","Giờ mở cửa","Ví dụ: 08:00–22:00")}{field("menu","Menu / món đang bán","Liệt kê món, size, lựa chọn...",true)}{field("prices","Giá đã xác minh","Tên món – giá...",true)}{field("promotions","Khuyến mãi hiện hành","Chỉ nhập ưu đãi còn hiệu lực...",true)}{field("delivery","Giao hàng / đặt món","Khu vực giao, cách đặt, phí...",true)}{field("tone","Phong cách viết của AI","Giọng văn mong muốn...",true)}{field("cta","Lời kêu gọi hành động","Cách mời khách đặt món...",true)}{field("extra","Thông tin khác / quy tắc AI","Ví dụ: không dùng từ ngữ..., điểm khác biệt...",true)}</div><p className="muted">Chỉ nhập thông tin chính xác và còn hiệu lực. Để trống mục nào thì AI sẽ không tự bịa nội dung đó.</p><button className="btn" disabled={busy} onClick={saveBrand}>Lưu trí nhớ thương hiệu</button></section>
 <section className="panel"><h2>Đăng bài tự động</h2><p className="muted">Khi bật, ứng dụng sẽ tự tạo bài lúc 10:30 và 17:30, sau đó đăng các bài đã đạt kiểm định khi đến giờ. Máy tính và ứng dụng Desktop phải luôn chạy.</p><p><strong>Trạng thái hiện tại: {autoPublish?"ĐANG BẬT":"ĐANG TẮT"}</strong></p><button className="btn" disabled={autoBusy} onClick={()=>void toggleAutoPublish()}>{autoBusy?"Đang cập nhật...":autoPublish?"Tạm dừng đăng tự động":"Bật đăng tự động"}</button></section><section className="panel"><h2>Kết nối Fanpage Facebook</h2><p className="muted">Không nhập mật khẩu Facebook. Cần Meta App và Page Access Token được cấp đúng quyền. Dùng Graph API Explorer để tạo token thử nghiệm, sau đó kiểm tra quyền truy cập Page ở đây.</p><div className="formgrid"><label className="field"><span>Facebook Page ID</span><input value={pageId} onChange={e=>setPageId(e.target.value)} placeholder="ID Fanpage"/></label><label className="field"><span>Page Access Token</span><input type="password" value={pageToken} onChange={e=>setPageToken(e.target.value)} placeholder="Dán token tạm thời để kiểm tra"/></label></div><button className="btn" disabled={busy||!pageId||!pageToken} onClick={testMeta}>Kiểm tra kết nối Page</button>{metaResult&&<div className="message">{metaResult}</div>}<ol className="steps"><li>Tạo ứng dụng tại <a href="https://developers.facebook.com/apps/" target="_blank" rel="noreferrer">Meta for Developers</a>.</li><li>Mở <a href="https://developers.facebook.com/tools/explorer/" target="_blank" rel="noreferrer">Graph API Explorer</a>, chọn app vừa tạo và tạo User Access Token.</li><li>Xin các quyền <code>pages_show_list</code>, <code>pages_read_engagement</code>, <code>pages_manage_posts</code>.</li><li>Dùng token để lấy danh sách Page và Page Access Token. Tài khoản phải có tác vụ CREATE_CONTENT hoặc quyền quản lý nội dung trên Page.</li><li>Sau khi kiểm tra thành công, ứng dụng tự lưu Page ID và Page Access Token vào cấu hình Desktop an toàn; không cần sửa `.env.local` và không gửi token trong chat.</li></ol><p className="muted">Meta yêu cầu Page Access Token cùng quyền pages_manage_posts, pages_read_engagement và pages_show_list để đăng ảnh/bài lên Page.</p></section></>}
 </main></div>;
}
