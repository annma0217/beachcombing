/* 拾物圖鑑 — Supabase 版 */
const CAT_COLORS = ["#c9a27a","#8fae8b","#d98e7a","#7fa3c2","#d1bc5f","#a68fc4","#c88ba6","#9a9a90"];
const ACCENTS = ["#222222","#8c5a3c","#3f6e74","#5b7553","#a8483a","#4a5a8a"];
const DEFAULT_STYLE = {title:"拾物圖鑑", sub:"", theme:"light", font:"sans", accent:"#222222", ratio:"1/1", cols:"2", captions:true, dots:true};
const BUCKET = "photos";

const cfg = window.SITE_CONFIG || {};
const configured = cfg.SUPABASE_URL && cfg.SUPABASE_KEY && !cfg.SUPABASE_URL.includes("YOUR_");
const sb = configured ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY) : null;

let viewIds=[], currentId=null;
let canWrite=false, items=[], cats=[], style={...DEFAULT_STYLE};
let tab="__all", editing=null, formCat="", formPhotos=[], uploading=0;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const photoUrl = path => sb ? sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl : "";
const fmtDate = d => d ? String(d).replace(/-/g,".") : "";
const catById = id => cats.find(c=>c.id===id);
const uid = () => Math.random().toString(36).slice(2,10);
const sizeOf = i => [i.l,i.w,i.h].filter(v=>v!==""&&v!=null).join(" × ");
const numLabel = i => "No." + String(i.num).padStart(3,"0");
const errMsg = e => e?.message || String(e);
function setNotice(t){ const n=$("notice"); if(t){n.textContent=t;n.classList.remove("hidden");} else n.classList.add("hidden"); }

/* ---------- data layer ---------- */
const fromRow = r => ({ id:r.id, num:r.num, categoryId:r.category_id||"", name:r.name, date:r.date||"", place:r.place||"",
  kind:r.kind||"", l:r.l??"", w:r.w??"", h:r.h??"", weight:r.weight??"", tags:r.tags||[], notes:r.notes||"",
  photos:r.photos||[], createdAt:r.created_at });
const nz = v => v===""||v==null ? null : Number(v);
const toRow = d => ({ num:d.num, category_id:d.categoryId||null, name:d.name, date:d.date||null, place:d.place, kind:d.kind,
  l:nz(d.l), w:nz(d.w), h:nz(d.h), weight:nz(d.weight), tags:d.tags, notes:d.notes, photos:d.photos, updated_at:new Date().toISOString() });

async function loadAll(){
  const [it, st] = await Promise.all([
    sb.from("items").select("*").order("num"),
    sb.from("settings").select("key,value")
  ]);
  if(it.error) throw it.error;
  if(st.error) throw st.error;
  items = it.data.map(fromRow);
  const get = k => st.data.find(r=>r.key===k)?.value;
  const c = get("categories");
  cats = Array.isArray(c?.list) ? c.list.filter(x=>x&&x.id&&x.name) : [];
  const s = get("style");
  style = {...DEFAULT_STYLE, ...(s&&typeof s==="object"?s:{})};
  items.forEach(i=>{ if(i.categoryId && !catById(i.categoryId)) i.categoryId=""; });
  applyStyle(); render();
}
async function saveSetting(key, value){
  const { error } = await sb.from("settings").upsert({key, value});
  if(error) throw error;
}

/* ---------- appearance ---------- */
function applyStyle(){
  const s=style, html=document.documentElement;
  html.dataset.theme = ["light","warm","dark"].includes(s.theme)?s.theme:"light";
  html.dataset.font = ["sans","serif","kai"].includes(s.font)?s.font:"sans";
  let accent = /^#[0-9a-f]{6}$/i.test(s.accent)?s.accent:"#222222";
  if(html.dataset.theme==="dark" && accent==="#222222") accent="#ededea";
  html.style.setProperty("--accent", accent);
  html.style.setProperty("--ratio", ["1/1","4/5","3/4","4/3"].includes(s.ratio)?s.ratio:"1/1");
  html.style.setProperty("--cols", ["1","2","3"].includes(String(s.cols))?s.cols:"2");
  html.classList.toggle("nocap", s.captions===false);
  $("siteTitle").textContent = s.title || DEFAULT_STYLE.title;
  document.title = s.title || DEFAULT_STYLE.title;
  $("siteSub").textContent = s.sub||""; $("siteSub").classList.toggle("hidden", !s.sub);
}
function renderStyleSheet(){
  document.querySelectorAll("#styleOv .seg").forEach(seg=>{
    seg.querySelectorAll("button").forEach(b=>b.classList.toggle("on", String(style[seg.dataset.key])===b.dataset.v));
  });
  $("accentSw").innerHTML = ACCENTS.map(c=>`<button class="sw ${style.accent===c?"on":""}" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join("");
  $("capSwitch").classList.toggle("on", style.captions!==false);
  $("dotSwitch").classList.toggle("on", style.dots!==false);
}
let styleTimer=null;
function setStyle(patch, delay=0){
  style={...style,...patch}; applyStyle(); renderStyleSheet(); render();
  clearTimeout(styleTimer);
  styleTimer=setTimeout(()=>saveSetting("style",{...style}).catch(e=>console.warn(e)), delay);
}
$("styleBtn").addEventListener("click", ()=>{ $("sTitle").value=style.title||""; $("sSub").value=style.sub||""; renderStyleSheet(); open("styleOv"); });
document.querySelectorAll("#styleOv .seg").forEach(seg=>seg.addEventListener("click", e=>{
  const b=e.target.closest("button"); if(b) setStyle({[seg.dataset.key]:b.dataset.v});
}));
$("accentSw").addEventListener("click", e=>{ const b=e.target.closest(".sw"); if(b) setStyle({accent:b.dataset.c}); });
$("capSwitch").addEventListener("click", ()=>setStyle({captions: style.captions===false}));
$("dotSwitch").addEventListener("click", ()=>setStyle({dots: style.dots===false}));
$("sTitle").addEventListener("input", e=>setStyle({title:e.target.value.trim()}, 700));
$("sSub").addEventListener("input", e=>setStyle({sub:e.target.value.trim()}, 700));
$("resetStyle").addEventListener("click", ()=>{ setStyle({...DEFAULT_STYLE}); $("sTitle").value=style.title; $("sSub").value=""; });

/* ---------- main render ---------- */
function render(){
  const q=$("q").value.trim().toLowerCase(), sort=$("sort").value;
  const places=new Set(items.map(i=>(i.place||"").trim()).filter(Boolean)).size;
  $("count").textContent = items.length ? `${items.length} 件${places?` · ${places} 個地點`:""}` : "";
  const count=id=>items.filter(i=>i.categoryId===id).length, uncat=count("");
  if(tab!=="__all" && tab!=="" && !catById(tab)) tab="__all";
  if(tab==="" && !uncat) tab="__all";
  $("index").innerHTML =
    `<button class="tab ${tab==="__all"?"on":""}" data-t="__all">全部<span class="c">${items.length}</span></button>`
    + cats.map(c=>`<button class="tab ${tab===c.id?"on":""}" data-t="${esc(c.id)}">${esc(c.name)}<span class="c">${count(c.id)}</span></button>`).join("")
    + (uncat?`<button class="tab ${tab===""?"on":""}" data-t="">未分類<span class="c">${uncat}</span></button>`:"")
    + (canWrite?`<button class="tab manage" id="manageBtn">${cats.length?"編輯分類":"＋ 建立分類"}</button>`:"");

  let list=items.filter(i=>tab==="__all"||i.categoryId===tab);
  if(q) list=list.filter(i=>[i.name,i.place,i.kind,i.notes,i.date?"":"不詳",catById(i.categoryId)?.name,numLabel(i),(i.tags||[]).join(" ")].join(" ").toLowerCase().includes(q));
  list.sort((a,b)=>{
    if(sort==="name") return (a.name||"").localeCompare(b.name||"","zh-Hant");
    if(sort==="size") return (Number(b.l)||0)-(Number(a.l)||0);
    if(sort==="date") return String(b.date||"").localeCompare(String(a.date||""));
    return a.num-b.num;
  });
  const showDot = style.dots!==false;
  viewIds = list.map(i=>i.id);
  $("grid").innerHTML=list.map(i=>{
    const p=(i.photos||[])[0], c=catById(i.categoryId);
    return `<article class="item" data-id="${esc(i.id)}">
      <div class="photo">${p?`<img loading="lazy" src="${esc(photoUrl(p))}" alt="${esc(i.name)}">`:`<span class="none">無照片</span>`}</div>
      <div class="cap"><h3>${showDot&&c?`<span class="dot" style="background:${esc(c.color)}"></span>`:""}${esc(i.name||"未命名")}</h3>
      <small><span>${numLabel(i)}</span><span>${esc(i.place||fmtDate(i.date)||"日期不詳")}</span></small></div>
    </article>`;
  }).join("");
  const e=$("empty"); e.classList.toggle("hidden", !(sb&&list.length===0));
  e.textContent = items.length ? "這裡還沒有東西。" : (canWrite ? "還沒有收藏。按右下角 ＋ 新增第一件。" : "還沒有收藏。");
  const uniq=f=>[...new Set(items.map(f).filter(Boolean))].map(v=>`<option value="${esc(v)}">`).join("");
  $("placeList").innerHTML=uniq(i=>i.place); $("kindList").innerHTML=uniq(i=>i.kind);
  if(!$("mgrOv").classList.contains("hidden") && !(document.activeElement?.tagName==="INPUT" && $("mgrList").contains(document.activeElement))) renderMgr();
}
$("q").addEventListener("input", render);
$("sort").addEventListener("change", render);
$("index").addEventListener("click", e=>{
  if(e.target.closest("#manageBtn")){ openMgr(); return; }
  const b=e.target.closest(".tab"); if(b){ tab=b.dataset.t; render(); }
});
$("grid").addEventListener("click", e=>{ const c=e.target.closest(".item"); if(c) openDetail(c.dataset.id); });
document.addEventListener("click", e=>{
  const c=e.target.closest("[data-close]"); if(c) close(c.dataset.close);
  if(e.target.classList.contains("overlay")) close(e.target.id);
});
function open(id){ $(id).classList.remove("hidden"); document.body.style.overflow="hidden"; }
function close(id){ $(id).classList.add("hidden"); if([...document.querySelectorAll(".overlay")].every(o=>o.classList.contains("hidden"))) document.body.style.overflow=""; }

/* ---------- auth ---------- */
function setAuthUI(session){
  canWrite = !!session;
  $("authBtn").textContent = session ? "登出" : "登入";
  $("styleBtn").classList.toggle("hidden", !canWrite);
  $("fab").classList.toggle("hidden", !canWrite);
  render();
}
$("authBtn").addEventListener("click", async ()=>{
  if(!sb) return;
  if(canWrite){ await sb.auth.signOut(); return; }
  $("loginErr").classList.add("hidden"); open("loginOv"); $("lEmail").focus();
});
$("loginForm").addEventListener("submit", async e=>{
  e.preventDefault();
  $("loginBtn").disabled=true;
  const { error } = await sb.auth.signInWithPassword({ email:$("lEmail").value.trim(), password:$("lPass").value });
  $("loginBtn").disabled=false;
  if(error){ const b=$("loginErr"); b.textContent = error.message.includes("Invalid") ? "Email 或密碼不對。" : "登入失敗："+error.message; b.classList.remove("hidden"); return; }
  $("lPass").value=""; close("loginOv");
});

/* ---------- categories ---------- */
let catWrite=Promise.resolve();
function saveCats(next){
  cats=next; render();
  catWrite=catWrite.then(()=>saveSetting("categories",{list:next})).catch(err=>{
    const b=$("mgrErr"); b.textContent="分類儲存失敗："+errMsg(err); b.classList.remove("hidden");
  });
  return catWrite;
}
function addCat(name){
  name=name.trim(); if(!name) return null;
  const exist=cats.find(c=>c.name===name); if(exist) return exist;
  const c={id:uid(), name, color:CAT_COLORS[cats.length%CAT_COLORS.length]};
  saveCats([...cats,c]); return c;
}
function openMgr(){ $("mgrErr").classList.add("hidden"); renderMgr(); open("mgrOv"); }
let pickerFor=null, delFor=null;
function renderMgr(){
  const count=id=>items.filter(i=>i.categoryId===id).length;
  $("mgrList").innerHTML = cats.length ? cats.map((c,ix)=>`
    <div class="mgr-row" data-id="${esc(c.id)}">
      <button class="cdot" data-act="color" style="background:${esc(c.color)}" aria-label="換顏色"></button>
      <input class="in" data-act="name" value="${esc(c.name)}" maxlength="20">
      <span class="cnt">${count(c.id)} 件</span>
      <button class="icon-btn" data-act="up" ${ix===0?"disabled style='opacity:.25'":""} aria-label="上移">↑</button>
      <button class="icon-btn" data-act="del" aria-label="刪除">刪除</button>
    </div>
    ${pickerFor===c.id?`<div class="swatches" style="padding:10px 0">${CAT_COLORS.map(col=>`<button class="sw ${col===c.color?"on":""}" data-sw="${col}" data-id="${esc(c.id)}" style="background:${col}"></button>`).join("")}</div>`:""}
    ${delFor===c.id?`<div class="confirm">刪除「${esc(c.name)}」？裡面的 ${count(c.id)} 件會移到「未分類」。
      <div class="btns" style="margin-top:12px"><button class="btn" data-act="delNo" data-id="${esc(c.id)}">取消</button><button class="btn danger" data-act="delYes" data-id="${esc(c.id)}">刪除</button></div></div>`:""}
  `).join("") : `<p class="hint" style="padding:6px 0">還沒有分類。</p>`;
}
$("mgrList").addEventListener("click", async e=>{
  const sw=e.target.closest("[data-sw]");
  if(sw){ pickerFor=null; saveCats(cats.map(c=>c.id===sw.dataset.id?{...c,color:sw.dataset.sw}:c)); renderMgr(); return; }
  const b=e.target.closest("[data-act]"); if(!b) return;
  const id=b.dataset.id||b.closest(".mgr-row")?.dataset.id, act=b.dataset.act;
  if(act==="color"){ pickerFor=pickerFor===id?null:id; delFor=null; renderMgr(); }
  if(act==="up"){ const ix=cats.findIndex(c=>c.id===id); if(ix>0){ const n=[...cats]; [n[ix-1],n[ix]]=[n[ix],n[ix-1]]; saveCats(n); renderMgr(); } }
  if(act==="del"){ delFor=delFor===id?null:id; pickerFor=null; renderMgr(); }
  if(act==="delNo"){ delFor=null; renderMgr(); }
  if(act==="delYes"){
    b.disabled=true;
    try{
      const { error } = await sb.from("items").update({category_id:null}).eq("category_id", id);
      if(error) throw error;
      items.forEach(i=>{ if(i.categoryId===id) i.categoryId=""; });
      delFor=null; await saveCats(cats.filter(c=>c.id!==id)); renderMgr();
    }catch(err){ const x=$("mgrErr"); x.textContent="刪除失敗："+errMsg(err); x.classList.remove("hidden"); }
  }
});
let nameTimer=null;
$("mgrList").addEventListener("input", e=>{
  if(e.target.dataset.act!=="name") return;
  const id=e.target.closest(".mgr-row").dataset.id, v=e.target.value.trim();
  clearTimeout(nameTimer);
  nameTimer=setTimeout(()=>{ if(v) saveCats(cats.map(c=>c.id===id?{...c,name:v}:c)); }, 600);
});
function mgrAdd(){ if(addCat($("mgrNew").value)){ $("mgrNew").value=""; renderMgr(); } }
$("mgrAdd").addEventListener("click", mgrAdd);
$("mgrNew").addEventListener("keydown", e=>{ if(e.key==="Enter"){ e.preventDefault(); mgrAdd(); } });

/* ---------- detail ---------- */
function stepDetail(dir){
  if(!currentId || viewIds.length<2) return;
  const ix=viewIds.indexOf(currentId); if(ix<0) return;
  openDetail(viewIds[(ix+dir+viewIds.length)%viewIds.length]);
  $("det").scrollTop=0;
}
document.addEventListener("keydown", e=>{
  if($("detOv").classList.contains("hidden")) return;
  if(["INPUT","TEXTAREA","SELECT"].includes(document.activeElement?.tagName)) return;
  if(e.key==="ArrowRight"){ e.preventDefault(); stepDetail(1); }
  else if(e.key==="ArrowLeft"){ e.preventDefault(); stepDetail(-1); }
  else if(e.key==="Escape"){ close("detOv"); }
});
function openDetail(id){
  const i=items.find(x=>x.id===id); if(!i) return;
  currentId=id;
  const pos=viewIds.indexOf(id), total=viewIds.length;
  const nav = total>1 && pos>=0 ? `<div class="dnav"><button class="navb" data-step="-1" aria-label="上一件">‹</button><span>${pos+1} / ${total}</span><button class="navb" data-step="1" aria-label="下一件">›</button></div>` : "";
  const c=catById(i.categoryId), photos=i.photos||[];
  const rows=[["分類",c?.name||"未分類"],["撿拾日期",fmtDate(i.date)||"不詳"],["地點",i.place],["種類／材質",i.kind],
    ["尺寸",sizeOf(i)?sizeOf(i)+" cm":""],["重量",i.weight!==""&&i.weight!=null?i.weight+" g":""]].filter(r=>r[1]);
  $("det").innerHTML=`
    <div class="sheet-h"><span class="d-sub">${numLabel(i)}</span>${nav}<button class="x" data-close="detOv">×</button></div>
    ${photos.length?`<div class="hero" id="hero">${photos.map(p=>`<img src="${esc(photoUrl(p))}" alt="">`).join("")}</div>
      ${photos.length>1?`<div class="dots" id="dots">1 / ${photos.length}</div>`:""}`:""}
    <div class="d-title">${esc(i.name||"未命名")}</div>
    <dl class="fields">${rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    ${(i.tags||[]).length?`<div class="tags">${i.tags.map(t=>`<span>#${esc(t)}</span>`).join("")}</div>`:""}
    ${i.notes?`<div class="notes"><div style="font-size:11px;color:var(--muted);letter-spacing:.06em;margin-bottom:4px">備註</div>${esc(i.notes)}</div>`:""}
    ${canWrite?`<div class="btns"><button class="btn danger" id="delBtn">刪除</button><button class="btn primary" id="editBtn">編輯</button></div><div id="delBox"></div>`:""}`;
  open("detOv");
  $("det").querySelectorAll("[data-step]").forEach(b=>b.onclick=()=>stepDetail(Number(b.dataset.step)));
  const hero=$("hero");
  if(hero&&photos.length>1) hero.addEventListener("scroll",()=>{ $("dots").textContent=`${Math.round(hero.scrollLeft/hero.clientWidth)+1} / ${photos.length}`; });
  if(!canWrite) return;
  $("editBtn").onclick=()=>{ close("detOv"); openForm(i); };
  $("delBtn").onclick=()=>{
    $("delBox").innerHTML=`<div class="confirm">確定刪除「${esc(i.name||"未命名")}」和它的照片？無法復原。
      <div class="btns" style="margin-top:12px"><button class="btn" id="delNo">保留</button><button class="btn danger" id="delYes">刪除</button></div></div>`;
    $("delNo").onclick=()=>$("delBox").innerHTML="";
    $("delYes").onclick=async()=>{
      $("delYes").disabled=true;
      try{
        const { error } = await sb.from("items").delete().eq("id", i.id);
        if(error) throw error;
        if(photos.length) await sb.storage.from(BUCKET).remove(photos);
        items=items.filter(x=>x.id!==i.id); render(); close("detOv");
      }catch(err){ $("delBox").innerHTML=`<div class="err">刪除失敗：${esc(errMsg(err))}</div>`; }
    };
  };
}

/* ---------- item form ---------- */
function renderFormCats(){
  $("fCats").innerHTML=`<button type="button" class="chip ${formCat===""?"on":""}" data-c="">未分類</button>`
    + cats.map(c=>`<button type="button" class="chip ${formCat===c.id?"on":""}" data-c="${esc(c.id)}">${esc(c.name)}</button>`).join("")
    + `<button type="button" class="chip add" id="catAddBtn">＋ 新分類</button>`;
}
$("fCats").addEventListener("click", e=>{
  if(e.target.closest("#catAddBtn")){ $("newCatBox").classList.toggle("hidden"); $("newCatName").focus(); return; }
  const b=e.target.closest(".chip"); if(b){ formCat=b.dataset.c; renderFormCats(); }
});
function formAddCat(){ const c=addCat($("newCatName").value); if(c){ formCat=c.id; $("newCatName").value=""; $("newCatBox").classList.add("hidden"); renderFormCats(); } }
$("newCatOk").addEventListener("click", formAddCat);
$("newCatName").addEventListener("keydown", e=>{ if(e.key==="Enter"){ e.preventDefault(); formAddCat(); } });

let addedThisForm=[];
function openForm(item){
  editing=item||null; addedThisForm=[];
  $("formTitle").textContent=item?`編輯 ${numLabel(item)}`:"新增";
  formCat=item?item.categoryId:(tab!=="__all"?tab:"");
  $("fName").value=item?.name||"";
  const noDate = !!item && !item.date;
  $("fNoDate").checked = noDate;
  $("fDate").disabled = noDate;
  $("fDate").value = noDate ? "" : (item?.date||new Date().toLocaleDateString("sv"));
  $("fPlace").value=item?.place||"";
  $("fKind").value=item?.kind||"";
  $("fL").value=item?.l??""; $("fW").value=item?.w??""; $("fH").value=item?.h??"";
  $("fWeight").value=item?.weight??"";
  $("fTags").value=(item?.tags||[]).join(" ");
  $("fNotes").value=item?.notes||"";
  formPhotos=[...(item?.photos||[])];
  $("formErr").classList.add("hidden"); $("newCatBox").classList.add("hidden");
  renderFormCats(); renderPhotos(); open("formOv");
}
function renderPhotos(){
  $("photos").innerHTML=formPhotos.map((p,ix)=>`<div class="ph"><img src="${esc(photoUrl(p))}" alt="">
      <button type="button" data-rm="${ix}" aria-label="移除">×</button>${ix===0?'<span class="cover">封面</span>':""}</div>`).join("")
    + Array.from({length:uploading},()=>`<div class="ph loading">上傳中</div>`).join("")
    + `<button type="button" class="addph" id="addPh" aria-label="加照片">＋</button>`;
}
$("photos").addEventListener("click", e=>{
  const rm=e.target.closest("[data-rm]");
  if(rm){ formPhotos.splice(Number(rm.dataset.rm),1); renderPhotos(); return; }
  if(e.target.closest("#addPh")) $("file").click();
});
async function shrink(file){
  try{
    const bmp=await createImageBitmap(file,{imageOrientation:"from-image"});
    const s=Math.min(1,1800/Math.max(bmp.width,bmp.height));
    const c=document.createElement("canvas"); c.width=Math.round(bmp.width*s); c.height=Math.round(bmp.height*s);
    c.getContext("2d").drawImage(bmp,0,0,c.width,c.height);
    const out=await new Promise(r=>c.toBlob(r,"image/jpeg",0.86));
    return out&&out.size<file.size?out:file;
  }catch(_){ return file; }
}
$("file").addEventListener("change", async e=>{
  const files=[...e.target.files]; e.target.value="";
  for(const f of files){
    uploading++; renderPhotos();
    try{
      const b=await shrink(f);
      const ext = b.type==="image/jpeg" ? "jpg" : (f.name.split(".").pop()||"img").toLowerCase().replace(/[^a-z0-9]/g,"");
      const path=`${new Date().toISOString().slice(0,7)}/${Date.now()}-${uid()}.${ext}`;
      const { error } = await sb.storage.from(BUCKET).upload(path, b, { contentType:b.type||"image/jpeg", cacheControl:"31536000" });
      if(error) throw error;
      formPhotos.push(path); addedThisForm.push(path);
    }catch(err){ const x=$("formErr"); x.textContent="有照片上傳失敗："+errMsg(err); x.classList.remove("hidden"); }
    finally{ uploading--; renderPhotos(); }
  }
});
// 取消表單時，清掉這次上傳但沒存的照片
document.querySelectorAll('[data-close="formOv"]').forEach(b=>b.addEventListener("click", ()=>{
  const orphan=addedThisForm.filter(p=>!(editing?.photos||[]).includes(p));
  if(orphan.length) sb.storage.from(BUCKET).remove(orphan); addedThisForm=[];
}));
$("form").addEventListener("submit", async e=>{
  e.preventDefault();
  const errBox=$("formErr");
  if(uploading){ errBox.textContent="照片還在上傳，請稍等。"; errBox.classList.remove("hidden"); return; }
  const num=v=>v===""?"":Number(v);
  const data={
    num:editing?editing.num:Math.max(0,...items.map(i=>i.num||0))+1,
    categoryId:formCat, name:$("fName").value.trim(), date:$("fNoDate").checked?"":$("fDate").value, place:$("fPlace").value.trim(),
    kind:$("fKind").value.trim(), l:num($("fL").value), w:num($("fW").value), h:num($("fH").value),
    weight:num($("fWeight").value),
    tags:$("fTags").value.split(/[,，、\s]+/).map(t=>t.replace(/^#/,"").trim()).filter(Boolean),
    notes:$("fNotes").value.trim(), photos:formPhotos
  };
  $("saveBtn").disabled=true;
  try{
    await catWrite;
    const q = editing ? sb.from("items").update(toRow(data)).eq("id",editing.id).select().single()
                      : sb.from("items").insert(toRow(data)).select().single();
    const { data:row, error } = await q;
    if(error) throw error;
    const removed=(editing?.photos||[]).filter(p=>!formPhotos.includes(p));
    if(removed.length) sb.storage.from(BUCKET).remove(removed);
    const saved=fromRow(row);
    items = editing ? items.map(x=>x.id===saved.id?saved:x) : [...items, saved];
    addedThisForm=[]; render(); close("formOv");
  }catch(err){
    errBox.textContent="儲存失敗："+errMsg(err); errBox.classList.remove("hidden");
  }finally{ $("saveBtn").disabled=false; }
});
$("fNoDate").addEventListener("change", e=>{
  $("fDate").disabled = e.target.checked;
  if(e.target.checked) $("fDate").value="";
  else if(!$("fDate").value) $("fDate").value=new Date().toLocaleDateString("sv");
});
$("fab").addEventListener("click", ()=>openForm(null));


/* ---------- photo search (runs in the browser; nothing is written to the database) ---------- */
const MODEL_ID = "Xenova/dinov2-small";
const TJS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";
let tjs=null, vModel=null, vProc=null, modelLoading=null, onModelProgress=null;
function loadModel(){
  if(vModel) return Promise.resolve();
  if(!modelLoading) modelLoading=(async()=>{
    tjs = await import(TJS_URL);
    const progress_callback = p => onModelProgress && onModelProgress(p);
    vProc = await tjs.AutoProcessor.from_pretrained(MODEL_ID, { progress_callback });
    vModel = await tjs.AutoModel.from_pretrained(MODEL_ID, { progress_callback, dtype:"q8" });
  })().catch(e=>{ modelLoading=null; throw e; });
  return modelLoading;
}
async function embed(src){
  return embedImage(src instanceof Blob ? await tjs.RawImage.fromBlob(src) : await tjs.RawImage.fromURL(src));
}
async function embedImage(img){
  const out = await vModel(await vProc(img));
  let v;
  if(out.pooler_output) v = Array.from(out.pooler_output.data);
  else { const t=out.last_hidden_state, d=t.dims[t.dims.length-1]; v = Array.from(t.data.slice(0,d)); }
  let n=0; for(const x of v) n+=x*x; n=Math.sqrt(n)||1;
  return Float32Array.from(v, x=>x/n);
}
const dot = (a,b) => { let s=0; for(let k=0;k<a.length;k++) s+=a[k]*b[k]; return s; };
// cache each photo's fingerprint in this browser only (IndexedDB), so the next search is fast
const vecCache = (()=>{
  let dbp=null;
  const open = () => dbp || (dbp = new Promise((res,rej)=>{
    const r=indexedDB.open("shiwu-vectors",1);
    r.onupgradeneeded=()=>r.result.createObjectStore("v");
    r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error);
  }));
  return {
    async get(k){ try{ const d=await open(); return await new Promise(res=>{ const q=d.transaction("v").objectStore("v").get(k); q.onsuccess=()=>res(q.result); q.onerror=()=>res(undefined); }); }catch(_){ return undefined; } },
    async set(k,v){ try{ const d=await open(); d.transaction("v","readwrite").objectStore("v").put(v,k); }catch(_){} }
  };
})();

// ---- per-photo features: overall fingerprint (cls) + a few "part" fingerprints of the object + background ----
const normV = v => { let n=0; for(let k=0;k<v.length;k++) n+=v[k]*v[k]; n=Math.sqrt(n)||1; const o=new Float32Array(v.length); for(let k=0;k<v.length;k++) o[k]=v[k]/n; return o; };
function meanNorm(list){ const D=list[0].length, m=new Float32Array(D); for(const v of list) for(let k=0;k<D;k++) m[k]+=v[k]; return normV(m); }
function kmeans(vs, k){
  if(vs.length<=k) return vs.map(normV);
  let c=Array.from({length:k},(_,j)=>vs[Math.floor((j+0.5)*vs.length/k)]);
  for(let it=0; it<6; it++){
    const groups=Array.from({length:k},()=>[]);
    for(const v of vs){ let bi=0,bs=-2; c.forEach((cc,j)=>{ const s=dot(v,cc); if(s>bs){bs=s;bi=j;} }); groups[bi].push(v); }
    c=groups.map((g,j)=>g.length?meanNorm(g):c[j]);
  }
  return c;
}
async function photoFeatures(url){
  const out = await vModel(await vProc(await tjs.RawImage.fromURL(url)));
  const t=out.last_hidden_state, D=t.dims[2], T=t.dims[1];
  const g=Math.floor(Math.sqrt(T-1)), N=g*g, off=T-N;
  const P=[]; for(let p=0;p<N;p++) P.push(normV(t.data.subarray((off+p)*D,(off+p+1)*D)));
  const cls = normV(out.pooler_output ? out.pooler_output.data : t.data.subarray(0,D));
  const border = p => { const x=p%g, y=(p/g)|0; return x===0||y===0||x===g-1||y===g-1; };
  const bg = meanNorm(P.filter((_,p)=>border(p)));
  const inner = P.map((v,p)=>({v,p,s:dot(v,bg)})).filter(o=>!border(o.p));
  const thr = inner.reduce((a,o)=>a+o.s,0)/inner.length;
  let fg = inner.filter(o=>o.s<=thr).map(o=>o.v);
  if(fg.length<8) fg = inner.map(o=>o.v);
  const protos = kmeans(fg, 3);
  const flat = new Float32Array(protos.length*D); protos.forEach((v,j)=>flat.set(v,j*D));
  return { cls, bg, protos:flat, D };
}
// features for every photo in scope (cached in this browser only)
async function getVectors(scope, alive, onStatus){
  const photos = scope.flatMap(it=>it.photos.slice(0,6).map(p=>({it,p})));
  const out=[]; let done=0;
  for(const {it,p} of photos){
    if(!alive()) return null;
    const key = "f2|"+MODEL_ID+"|"+p;
    let f = await vecCache.get(key);
    if(!f || !f.protos){
      onStatus(done, photos.length);
      try{ f = await photoFeatures(photoUrl(p)); vecCache.set(key, f); }catch(_){ f=null; }
    }
    if(f) out.push({it, v:f.cls, bg:f.bg, protos:f.protos, D:f.D});
    done++;
  }
  return out;
}
function rank(qv, vecs){
  const best=new Map();
  for(const {it,v} of vecs){ const s=dot(qv,v), b=best.get(it.id); if(!b||s>b.s) best.set(it.id,{it,s}); }
  return [...best.values()].sort((a,b)=>b.s-a.s);
}
function scopeLabel(){ return tab==="__all" ? "比對全部收藏" : tab==="" ? "比對「未分類」" : `比對「${catById(tab)?.name||""}」`; }

/* ---------- live camera: many pieces at once (default) or one piece ---------- */
const MATCH = 0.55;
const SENS = { low:0.50, mid:0.44, high:0.38 };
let camRun=0, camStream=null, camTopId=null, camMode="multi", camSens="mid", camBoxes=[], frameMode="rect";
// only touch the DOM when the content really changes, so the buttons stay tappable
function setHTML(el, html){ if(el._h!==html){ el._h=html; el.innerHTML=html; } }
function camStatusSet(html, frac){
  setHTML($("camStatus"), html);
  $("camBarWrap").classList.toggle("hidden", frac==null);
  if(frac!=null) $("camBar").style.width=Math.round(frac*100)+"%";
}
function clearOverlay(){ const c=$("camOverlay"); c.getContext("2d").clearRect(0,0,c.width,c.height); camBoxes=[]; }
function stopCam(){
  camRun++;
  if(camStream){ camStream.getTracks().forEach(t=>t.stop()); camStream=null; }
  $("camVideo").srcObject=null; clearOverlay();
  $("camOv").classList.add("hidden"); document.body.style.overflow="";
}
function renderCamControls(){
  document.querySelectorAll("#camModeSeg button").forEach(b=>b.classList.toggle("on", b.dataset.v===camMode));
  document.querySelectorAll("#camSensSeg button").forEach(b=>b.classList.toggle("on", b.dataset.v===camSens));
  $("camSensSeg").classList.toggle("hidden", camMode!=="multi");
  $("camGuide").classList.toggle("hidden", camMode!=="single");
  $("camCard").classList.toggle("slim", camMode==="multi");
}
$("camModeSeg").addEventListener("click", e=>{ const b=e.target.closest("button"); if(!b||b.dataset.v===camMode) return; camMode=b.dataset.v; renderCamControls(); clearOverlay(); setHTML($("camAlt"),""); camTopId=null; });
$("camSensSeg").addEventListener("click", e=>{ const b=e.target.closest("button"); if(b){ camSens=b.dataset.v; renderCamControls(); } });
$("camClose").addEventListener("click", stopCam);
$("camAlbum").addEventListener("click", ()=>{ stopCam(); $("findFile").click(); });
document.addEventListener("visibilitychange", ()=>{ if(document.hidden && camStream) stopCam(); });
$("camCard").addEventListener("click", ()=>{ if(camMode==="single" && camTopId){ const id=camTopId; stopCam(); openDetail(id); } });
$("camAlt").addEventListener("click", e=>{ const b=e.target.closest("[data-id]"); if(b){ stopCam(); openDetail(b.dataset.id); } });
$("camOverlay").addEventListener("click", e=>{
  const hit = camBoxes.find(b=>e.clientX>=b.x && e.clientX<=b.x+b.w && e.clientY>=b.y-26 && e.clientY<=b.y+b.h);
  if(hit){ stopCam(); openDetail(hit.id); }
});

async function startCam(){
  const run=++camRun; camTopId=null;
  setHTML($("camAlt"),""); $("camGuide").classList.remove("hit"); clearOverlay();
  $("camScope").textContent = scopeLabel();
  renderCamControls();
  $("camOv").classList.remove("hidden"); document.body.style.overflow="hidden";
  const scope = items.filter(i=>(tab==="__all"||i.categoryId===tab) && (i.photos||[]).length);
  if(!scope.length) camStatusSet("這裡還沒有附照片的收藏可以比對。");
  if(!navigator.mediaDevices?.getUserMedia){ camStatusSet("這個瀏覽器不能開相機，請改用相簿照片。"); return; }
  try{
    camStream = await navigator.mediaDevices.getUserMedia({ audio:false, video:{ facingMode:{ideal:"environment"}, width:{ideal:1280}, height:{ideal:1280} } });
  }catch(err){
    camStatusSet(err.name==="NotAllowedError" ? "沒有相機權限。請在瀏覽器設定允許這個網站使用相機，或改用相簿照片。" : "相機開不起來："+esc(errMsg(err)));
    return;
  }
  if(run!==camRun){ camStream.getTracks().forEach(t=>t.stop()); return; }
  const video=$("camVideo"); video.srcObject=camStream; try{ await video.play(); }catch(_){}
  if(!scope.length) return;

  const loaded={};
  onModelProgress = p => {
    if(run!==camRun || p.status!=="progress" || !p.total) return;
    loaded[p.file]={l:p.loaded,t:p.total};
    const all=Object.values(loaded), l=all.reduce((a,b)=>a+b.l,0), t=all.reduce((a,b)=>a+b.t,0);
    camStatusSet(`第一次使用，正在下載辨識模型（${(t/1048576).toFixed(0)} MB）…`, l/t);
  };
  camStatusSet("準備辨識模型…");
  try{ await loadModel(); }catch(err){ if(run===camRun) camStatusSet("辨識模型載入失敗，請確認網路後再試。"); return; }
  const vecs = await getVectors(scope, ()=>run===camRun, (d,t)=>camStatusSet(`第一次使用，正在記住收藏照片 ${d+1} / ${t}`, d/t));
  if(!vecs || run!==camRun) return;
  if(!vecs.length){ camStatusSet("收藏的照片讀取失敗，請稍後再試。"); return; }

  // matrices for many-piece matching
  const D = vecs[0].D || vecs[0].v.length;
  const owners=[], protoList=[];
  const itemIdx=new Map(), itemList=[];
  for(const f of vecs){
    if(!itemIdx.has(f.it.id)){ itemIdx.set(f.it.id, itemList.length); itemList.push(f.it); }
    const k=f.protos.length/D;
    for(let j=0;j<k;j++){ protoList.push(f.protos.subarray(j*D,(j+1)*D)); owners.push(itemIdx.get(f.it.id)); }
  }
  const Q=new Float32Array(protoList.length*D); protoList.forEach((v,j)=>Q.set(v,j*D));
  const B=new Float32Array(vecs.length*D); vecs.forEach((f,j)=>B.set(f.bg,j*D));
  const M=protoList.length, NB=vecs.length, nItems=itemList.length;

  const work=document.createElement("canvas"), wctx=work.getContext("2d",{willReadFrequently:true});
  const ema=new Map(), seen=new Map();
  camStatusSet(camMode==="multi" ? "把鏡頭對著漂流木" : "把物品放進框框裡");

  while(run===camRun){
    if(!(video.readyState>=2 && video.videoWidth)){ await new Promise(r=>setTimeout(r,200)); continue; }
    const vw=video.clientWidth, vh=video.clientHeight, w=video.videoWidth, h=video.videoHeight;
    const vr=video.getBoundingClientRect();
    const scale=Math.max(vw/w, vh/h), offX=(vw-w*scale)/2, offY=(vh-h*scale)/2;
    try{
      if(camMode==="single"){
        const g=$("camGuide").getBoundingClientRect();
        const sx=(g.left-vr.left-offX)/scale, sy=(g.top-vr.top-offY)/scale, ss=g.width/scale;
        work.width=work.height=256; wctx.drawImage(video, sx, sy, ss, ss, 0, 0, 256, 256);
        const qv = await embedImage(tjs.RawImage.fromCanvas(work));
        if(run!==camRun || camMode!=="single") continue;
        for(const r of rank(qv, vecs)) ema.set(r.it.id, {it:r.it, s: ema.has(r.it.id) ? ema.get(r.it.id).s*0.55 + r.s*0.45 : r.s});
        const list=[...ema.values()].sort((a,b)=>b.s-a.s), top=list[0], sure = top && top.s>=MATCH;
        $("camGuide").classList.toggle("hit", !!sure);
        if(sure){
          camTopId=top.it.id;
          camStatusSet(`<div class="num">${numLabel(top.it)}${top.it.place?" · "+esc(top.it.place):""}</div>
            <div class="row2"><span class="nm">${esc(top.it.name||"未命名")}</span><span class="pct">相似度 ${Math.round(top.s*100)}%</span></div>
            <div class="open">點這裡打開 ›</div>`);
          setHTML($("camAlt"), list.slice(1,3).filter(x=>x.s>=MATCH-0.1).map(x=>`<button data-id="${esc(x.it.id)}">也可能是 ${numLabel(x.it)} ${esc(x.it.name||"")}</button>`).join(""));
        }else{
          camTopId=null; setHTML($("camAlt"),"");
          camStatusSet(top ? `還認不出來，靠近一點、換個角度試試<div class="open">目前最接近：${numLabel(top.it)} ${esc(top.it.name||"")}（${Math.round(top.s*100)}%）</div>` : "把物品放進框框裡");
        }
      } else {
        // analyse the whole visible picture
        const visW=vw/scale, visH=vh/scale, sx0=(w-visW)/2, sy0=(h-visH)/2;
        let W,H,cx=sx0,cy=sy0,cw=visW,ch=visH;
        if(frameMode==="rect"){
          const L=392;
          if(visH>=visW){ H=L; W=Math.max(140, Math.round(L*visW/visH/14)*14); } else { W=L; H=Math.max(140, Math.round(L*visH/visW/14)*14); }
        } else { // fallback: centre square at the model's default size
          const s=Math.min(visW,visH); cx=sx0+(visW-s)/2; cy=sy0+(visH-s)/2; cw=ch=s; W=H=224;
        }
        work.width=W; work.height=H; wctx.drawImage(video, cx, cy, cw, ch, 0, 0, W, H);
        const px=wctx.getImageData(0,0,W,H).data, n=W*H, data=new Float32Array(3*n);
        const mean=[0.485,0.456,0.406], std=[0.229,0.224,0.225];
        for(let i=0;i<n;i++){ data[i]=(px[i*4]/255-mean[0])/std[0]; data[n+i]=(px[i*4+1]/255-mean[1])/std[1]; data[2*n+i]=(px[i*4+2]/255-mean[2])/std[2]; }
        let out;
        try{ out = await vModel({ pixel_values: new tjs.Tensor("float32", data, [1,3,H,W]) }); }
        catch(err){ if(frameMode==="rect"){ frameMode="square"; continue; } throw err; }
        if(run!==camRun || camMode!=="multi") continue;
        const t=out.last_hidden_state, Dt=t.dims[2], gw=W/14, gh=H/14, N=gw*gh, off=t.dims[1]-N;
        const T=SENS[camSens];
        const lab=new Int16Array(N).fill(-1), sc=new Float32Array(N);
        const best=new Float32Array(nItems);
        for(let p=0;p<N;p++){
          const v=normV(t.data.subarray((off+p)*Dt,(off+p+1)*Dt));
          best.fill(-2);
          for(let m=0;m<M;m++){ let s=0; const o=m*D; for(let k=0;k<D;k++) s+=v[k]*Q[o+k]; if(s>best[owners[m]]) best[owners[m]]=s; }
          let b1=-2,b2=-2,bi=-1; for(let i=0;i<nItems;i++){ if(best[i]>b1){ b2=b1; b1=best[i]; bi=i; } else if(best[i]>b2) b2=best[i]; }
          let bgS=-2; for(let j=0;j<NB;j++){ let s=0; const o=j*D; for(let k=0;k<D;k++) s+=v[k]*B[o+k]; if(s>bgS) bgS=s; }
          if(b1>=T && b1-b2>=0.02 && b1>bgS+0.02){ lab[p]=bi; sc[p]=b1; }
        }
        // group neighbouring patches of the same piece
        const vis=new Uint8Array(N), found=new Map();
        for(let p=0;p<N;p++){
          if(lab[p]<0||vis[p]) continue;
          const id=lab[p], stack=[p]; vis[p]=1; let cnt=0,sum=0,x0=1e9,y0=1e9,x1=-1,y1=-1;
          while(stack.length){
            const q=stack.pop(), x=q%gw, y=(q/gw)|0; cnt++; sum+=sc[q];
            if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y;
            for(const [nx,ny] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]){
              if(nx<0||ny<0||nx>=gw||ny>=gh) continue; const r=ny*gw+nx;
              if(!vis[r] && lab[r]===id){ vis[r]=1; stack.push(r); }
            }
          }
          const prev=found.get(id);
          if(cnt>=3 && (!prev || cnt>prev.cnt)) found.set(id,{cnt,score:sum/cnt,x0,y0,x1,y1});
        }
        // keep pieces seen in at least 2 of the last 3 frames, smooth their boxes
        const now=new Set(found.keys());
        for(const id of [...seen.keys()]) if(!now.has(id)){ const s=seen.get(id); s.hits=Math.max(0,s.hits-1); s.miss++; if(s.miss>2) seen.delete(id); }
        for(const [id,f] of found){
          const toScreen = (gx,gy) => [ (cx + gx*14*cw/W - sx0)*scale + vr.left, (cy + gy*14*ch/H - sy0)*scale + vr.top ];
          const [ax,ay]=toScreen(f.x0,f.y0), [bx,by]=toScreen(f.x1+1,f.y1+1);
          const s=seen.get(id);
          if(s){ s.hits=Math.min(3,s.hits+1); s.miss=0; s.box=s.box.map((v,k)=>v*0.5+[ax,ay,bx,by][k]*0.5); s.score=f.score; }
          else seen.set(id,{hits:1,miss:0,box:[ax,ay,bx,by],score:f.score});
        }
        drawBoxes(itemList, seen);
      }
    }catch(err){ console.warn(err); await new Promise(r=>setTimeout(r,500)); }
    await new Promise(r=>requestAnimationFrame(r));
  }
}
function drawBoxes(itemList, seen){
  const c=$("camOverlay"), dpr=window.devicePixelRatio||1;
  if(c.width!==innerWidth*dpr || c.height!==innerHeight*dpr){ c.width=innerWidth*dpr; c.height=innerHeight*dpr; }
  const g=c.getContext("2d"); g.setTransform(dpr,0,0,dpr,0,0); g.clearRect(0,0,innerWidth,innerHeight);
  camBoxes=[];
  const shown=[...seen.entries()].filter(([,s])=>s.hits>=2).sort((a,b)=>b[1].score-a[1].score);
  g.font='500 14px "Noto Sans TC", system-ui, sans-serif'; g.textBaseline="middle";
  for(const [idx,s] of shown){
    const it=itemList[idx]; if(!it) continue;
    const [x0,y0,x1,y1]=s.box, w=x1-x0, h=y1-y0;
    g.strokeStyle="rgba(255,255,255,.95)"; g.lineWidth=2; g.beginPath(); g.roundRect(x0,y0,w,h,10); g.stroke();
    const label=`${numLabel(it)}  ${it.name||""}`, tw=g.measureText(label).width+18, lx=Math.max(4,Math.min(x0, innerWidth-tw-4)), ly=Math.max(4,y0-30);
    g.fillStyle="rgba(255,255,255,.95)"; g.beginPath(); g.roundRect(lx,ly,tw,26,13); g.fill();
    g.fillStyle="#1d1d1b"; g.fillText(label, lx+9, ly+13);
    camBoxes.push({id:it.id, x:x0, y:y0, w, h});
  }
  if(shown.length){
    camStatusSet(`畫面裡認出 ${shown.length} 件<div class="open">點標籤可以打開那一件</div>`);
    setHTML($("camAlt"), shown.slice(0,8).map(([idx])=>itemList[idx]).filter(Boolean).sort((a,b)=>a.num-b.num).map(it=>`<button data-id="${esc(it.id)}">${numLabel(it)} ${esc(it.name||"")}</button>`).join(""));
  } else {
    camStatusSet(`把鏡頭對著漂流木<div class="open">還沒認出來，可以靠近一點，或把靈敏度調高</div>`);
    setHTML($("camAlt"),"");
  }
}

let findRun=0, findUrl=null;
function findStatus(t, frac){
  $("findStatus").textContent=t;
  $("findBarWrap").classList.toggle("hidden", frac==null);
  if(frac!=null) $("findBar").style.width=Math.round(frac*100)+"%";
}
$("findBtn").addEventListener("click", startCam);
$("findAgain").addEventListener("click", ()=>$("findFile").click());
$("findFile").addEventListener("change", e=>{ const f=e.target.files[0]; e.target.value=""; if(f) runFind(f); });
document.querySelectorAll('[data-close="findOv"]').forEach(b=>b.addEventListener("click", ()=>{ findRun++; }));

async function runFind(file){
  const run=++findRun;
  if(findUrl) URL.revokeObjectURL(findUrl);
  findUrl=URL.createObjectURL(file); $("findImg").src=findUrl;
  $("findRes").innerHTML="";
  const inCat = tab!=="__all" && tab!=="";
  const scope = items.filter(i=>(tab==="__all"||i.categoryId===tab) && (i.photos||[]).length);
  $("findScope").textContent = inCat ? `在「${catById(tab)?.name||""}」裡比對` : (tab===""?"在「未分類」裡比對":"在全部收藏裡比對");
  open("findOv");
  if(!scope.length){ findStatus("這裡還沒有附照片的收藏可以比對。"); return; }

  const loaded = {};
  onModelProgress = p => {
    if(run!==findRun || p.status!=="progress" || !p.total) return;
    loaded[p.file]={l:p.loaded,t:p.total};
    const all=Object.values(loaded), l=all.reduce((a,b)=>a+b.l,0), t=all.reduce((a,b)=>a+b.t,0);
    findStatus(`第一次使用，正在下載辨識模型（${(t/1048576).toFixed(0)} MB）…`, l/t);
  };
  findStatus("準備辨識模型…", null);
  try{ await loadModel(); }
  catch(err){ if(run===findRun) findStatus("辨識模型載入失敗，請確認網路後再試一次。（"+errMsg(err)+"）"); return; }
  if(run!==findRun) return;

  let qv;
  try{ findStatus("分析你拍的照片…", null); qv = await embed(await shrink(file)); }
  catch(err){ findStatus("這張照片讀不出來，換一張試試。（"+errMsg(err)+"）"); return; }

  const vecs = await getVectors(scope, ()=>run===findRun, (d,t)=>findStatus(`比對收藏照片 ${d+1} / ${t}`, d/t));
  if(!vecs || run!==findRun) return;
  const ranked = rank(qv, vecs).slice(0,6);
  if(!ranked.length){ findStatus("收藏的照片讀取失敗，請稍後再試。"); return; }
  const top = ranked[0].s;
  findStatus(top>=0.55 ? `最像的是 ${numLabel(ranked[0].it)}「${ranked[0].it.name||"未命名"}」` : "沒有找到很像的，可能還沒收錄，或換個角度再拍一張。", null);
  $("findRes").innerHTML = ranked.map(({it,s},ix)=>{
    const p=it.photos[0];
    return `<button class="res ${ix===0&&top>=0.55?"top":""}" data-id="${esc(it.id)}">
      ${p?`<img src="${esc(photoUrl(p))}" alt="">`:`<span class="noimg"></span>`}
      <span class="t"><b>${numLabel(it)}　${esc(it.name||"未命名")}${ix===0&&top>=0.55?'<span class="badge">最像</span>':""}</b><small>${esc(it.place||fmtDate(it.date)||"")}</small></span>
      <span class="pct">${Math.max(0,Math.round(s*100))}%</span></button>`;
  }).join("");
}
$("findRes").addEventListener("click", e=>{ const b=e.target.closest(".res"); if(b) openDetail(b.dataset.id); });

/* ---------- boot ---------- */
(async()=>{
  applyStyle(); render();
  if(!sb){ setNotice("網站還沒設定 Supabase：請在 config.js 填入專案網址和金鑰。"); $("authBtn").classList.add("hidden"); return; }
  const { data:{ session } } = await sb.auth.getSession();
  setAuthUI(session);
  sb.auth.onAuthStateChange((_e, s)=>setAuthUI(s));
  try{ await loadAll(); setNotice(""); }
  catch(err){ setNotice("讀取資料時出錯："+errMsg(err)); }
})();
