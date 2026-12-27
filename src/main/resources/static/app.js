import {icon,esc,types,roleLabel,accounts,pic,money,ms,local,md,hm,stamp,today,slot,hint,empty,label,btn,link,title,metrics,rate,s,now,batch,active,own,refundRate,role,home,states,price,block,policy,gallery,noAllergen} from "./helpers.js?v=market4";

import {toolbar,views,choices} from "./views.js?v=market4";
import * as M from "./modals.js?v=market4";
import {evidenceBody,phase,pickupPass} from "./tasks.js?v=market4";

const $=id=>document.getElementById(id);
const dialog=$("dialog"),main=$("main");
let requestedBatch=null,toastTimer,serial=0,writing=false,desired="",revision="",stale=false;
let pendingRelist=null,livePanel=null,liveMarkup="",nextBoundary=Infinity;
const modal=(html,renderAgain=null)=>{
 livePanel=renderAgain;
 liveMarkup=html;
 $("modal").innerHTML=html;
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
};
function close(){
 livePanel=null;
 if(dialog.open)dialog.close();
 $("modal").replaceChildren();
}
function syncPanel(){
 if(!dialog.open||!livePanel)return;
 const html=livePanel();
 if(!html){close();return}
 if(html!==liveMarkup)modal(html,livePanel);
}
function toast(text,bad=false){
 const target=$("notice");
 target.className=bad?"bad showing":"showing";
 target.innerHTML=icon(bad?"info":"tick",18)+`<span>${esc(text)}</span>`;
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>target.className="",4200);
}
function problem(message){
 const target=dialog.open?$("modal").querySelector(".dialog-body"):document.querySelector("form");
 if(!target)return toast(message,true);
 target.querySelector(".error")?.remove();
 const el=document.createElement("p");el.className="error";el.setAttribute("role","alert");el.textContent=message;target.appendChild(el);
 el.scrollIntoView({block:"nearest"});
}
function tick(){
 if(!s.data)return;
 const at=now();
 if(at>=nextBoundary&&!writing){
  scheduleBoundary(at);
  renderChanges();
  poll();
 }
 document.querySelectorAll("[data-clock]").forEach(el=>el.textContent=hm(now()));
 document.querySelectorAll("[data-until]").forEach(el=>{
  const r=Math.max(0,Math.ceil((Number(el.dataset.until)-now())/1000));
  const two=v=>String(v).padStart(2,"0");
  el.textContent=(r>=3600?Math.floor(r/3600)+":"+two(Math.floor(r/60)%60):Math.floor(r/60))+":"+two(r%60);
 });
}
function scheduleBoundary(at){
 nextBoundary=Infinity;
 const check=value=>{
  const t=ms(value);
  if(t>at&&t<nextBoundary)nextBoundary=t;
 };
 for(const b of s.data.batches){
  check(b.openAt);check(b.closeAt);check(b.pickupStart);check(b.pickupEnd);
 }
 for(const o of s.data.bookings){if(o.cancelUntil)check(o.cancelUntil);if(o.offerUntil)check(o.offerUntil)}
 if(block())check(s.data.eligibility.resumeAt);
}
function list(){
 const data=choices();
 $("clearFilters").hidden=!data.canReset;
 $("total").textContent=data.n;$("results").innerHTML=data.content;
}
function redraw(){
 const {nav,tools}=toolbar();
 $("nav").innerHTML=nav;$("tools").innerHTML=tools;$("brand").href="#"+home();
}
function show(){
 redraw();main.innerHTML=views[s.page]();
 tick();
 document.title=($("nav").querySelector("[aria-current]")?.textContent||"消息通知")+" · FoodRescue";
}
function route(key,scroll=true){
 close();
 if(!s.data)return;
 const pages={STUDENT:["market","mine","messages"],MERCHANT:["shop","publish","edit","redeem"],ADMIN:["admin","audit"]};
 const loginNeeded=!role()&&["mine","messages"].includes(key);
 s.page=(pages[role()]||["market"]).includes(key)&&(key!=="edit"||s.editId)?key:home();
 history.replaceState(null,"","#"+s.page);
 show();if(scroll)window.scrollTo(0,0);
 if(loginNeeded){desired=key;modal(M.login())}
}
async function api(path,body){
 const opts={cache:"no-store",credentials:"same-origin",headers:{Accept:"application/json"}};
 if(body!==undefined){
  opts.method="POST";
  opts.headers["Content-Type"]="application/json";
  opts.headers["X-CSRF-Token"]=s.data.csrfToken;
  opts.body=JSON.stringify(body);
 }
 let res;
 try{res=await fetch("/api/"+path,opts)}catch{throw new Error("服务暂不可用，请检查网络后重试。")}
 const payload=await res.json().catch(()=>null);
 if(!res.ok)throw new Error(payload?.message||"请求未成功，请刷新页面重试。");
 if(body===undefined&&!payload?.now)throw new Error("暂时无法获取数据，请稍后重试。");
 return payload;
}
function version(data){
 const {now:clock,csrfToken,...rest}=data;
 const at=ms(clock);
 return JSON.stringify(rest)+local(clock).slice(0,10)+data.bookings.map(o=>at<ms(o.cancelUntil||0)?"c":"-").join("")+data.batches.map(b=>
   b.openAt&&at<ms(b.openAt)?"u":at<ms(b.closeAt)?"0":at<ms(b.pickupStart)?"1":at<ms(b.pickupEnd)?"2":"3").join("");
}
function renderChanges(){
 redraw();
 if(!["publish","edit","redeem"].includes(s.page)){
   const focused=document.activeElement;
   const selection=focused&&focused===$("search")?[focused.selectionStart,focused.selectionEnd]:null;
   const scroll=document.querySelector(".categories")?.scrollLeft;
   main.innerHTML=views[s.page]();
   if(scroll&&s.page==="market")document.querySelector(".categories").scrollLeft=scroll;
   if(selection&&$("search")){$("search").focus({preventScroll:true});$("search").setSelectionRange(...selection)}
 }
 syncPanel();
}
async function refresh(force=false){
 const id=++serial;
 const data=await api("state");
 if(id!==serial)return;
 const v=version(data),first=!s.data,session=!first&&data.user?.id!==s.data.user?.id;
 const changed=revision!==v;
 s.data=data;s.sync=Date.now();revision=v;stale=false;
 s.byId=new Map(data.batches.map(b=>[b.id,b]));
 s.mine=new Map(data.bookings.map(o=>[o.batchId,o]));
 scheduleBoundary(ms(data.now));
 if(session){
   Object.assign(s,{history:false,shopAll:true,selecting:false,eventFilter:"",salesOpen:false,range:"today",q:"",category:"all",fast:false,order:"default"});
   if(!force){desired="";requestedBatch=null}
   route(home());
   return;
 }
 if(force)return;
 if(first)return route(location.hash.slice(1));
 if(changed)renderChanges();
 tick();
}
async function init(){
 try{await refresh()}catch(e){
   main.innerHTML=empty("暂时无法连接服务",e.message,btn("重新连接","reload","solid"));
 }
}
async function post(path,body={},after,onAccepted){
 if(writing)return;
 writing=true;++serial;
 document.body.classList.add("busy");
 const old=s.data.user?.id;
 try{
  const result=await api(path,body);
  // A subsequent state fetch can fail. Preserve an acknowledged merchant receipt.
  if(onAccepted)onAccepted(result);
  try{await refresh(true)}catch{
    close();toast("操作已提交，数据同步中，请稍后刷新查看。",true);stale=true;return;
  }
  close();
  if(old!==s.data.user?.id&&!["login","register","logout"].includes(path)){
   desired="";requestedBatch=null;
   return toast("当前账号已切换，已刷新页面。");
  }
  if(after)after(result);
  else if(!onAccepted)show();
 }catch(e){
  try{await refresh()}catch{stale=true}
  problem(e.message);
 }finally{writing=false;document.body.classList.remove("busy")}
}
function loginDone(){
 const target=role()==="STUDENT"&&desired?desired:home(); const pending=role()==="STUDENT"&&requestedBatch?batch(requestedBatch):null; requestedBatch=null;desired="";
 route(target); if(pending){handlers.detail(pending.id);return}
 toast("已登录 · "+s.data.user.name);
}
function checkoutIssue(b,offerId){
 if(!b||b.withdrawnAt)return "这份餐品已下架。";
 if(b.openAt&&ms(b.openAt)>now())return "这份餐品暂未开放预订。";
 if(now()>=ms(b.closeAt))return "这份餐品已截止预订。";
 if(block())return "当前账号已暂停预订。";
 const o=own(b);
 if(offerId)return o?.id===Number(offerId)&&phase(o,b)==="OFFERED"?"":"递补资格已失效，请查看最新订单状态。";
 if(o&&o.status!=="CANCELLED")return "你已参与这个批次，请查看我的预订。";
 if(!b.available)return "这份餐品已售罄，可返回详情查看候补情况。";
 return "";
}
function openWallet(batchId,offerId="",credited=false){
 const render=()=>{
   if(role()!=="STUDENT")return null;
   if(!batchId)return M.wallet();
   const b=batch(batchId),issue=checkoutIssue(b,offerId);
   if(issue)return M.shell(credited?"充值成功，未支付餐费":"预订状态已更新",hint(issue,"warning")+
     (offerId||!b?btn("查看我的预订","mine","solid full"):btn("返回餐品详情","detail","solid full",b.id)));
   return M.wallet(b,offerId,credited);
 };
 const html=render();
 if(html){modal(html,render);if(offerId)tick()}
}
const handlers={
 cat(id){s.category=id;document.querySelectorAll("[data-action=cat]").forEach(e=>e.setAttribute("aria-pressed",String(e.dataset.id===id)));list()},
 clear(){Object.assign(s,{category:"all",q:"",fast:false,order:"default"});show()},
 detail(id,credited=false){
  const render=()=>batch(id)?M.details(batch(id),credited):null;
  if(batch(id))modal(render(),render);
 },
 choose(id){handlers.detail(id)},
 mine(){s.history=false;route("mine")},
 ticket(id){
   const render=()=>{
     const pass=pickupPass(id);
     return pass?M.shell("取餐凭证",pass):null;
   };
   const html=render();
   if(!html)return toast("取餐码已失效，请查看订单状态。",true);
   modal(html,render);
   tick();
 },
 order(id){
   const o=s.data.bookings.find(o=>o.id===Number(id));
   if(!o)return toast("订单状态已更新，请重新查看。",true);
   s.history=!active(o);
   route("mine");
   const el=$("record-"+o.batchId);
   el?.focus({preventScroll:true});el?.scrollIntoView({block:"center"});
 },
 evidence(){
   const render=()=>s.data.eligibility?.roundBookingIds.length?M.shell("本轮未取餐记录",evidenceBody()):null;
   if(render())modal(render(),render);
 },
 past(id){s.history=true;route("mine");const item=$("record-"+id);item?.focus({preventScroll:true});item?.scrollIntoView({block:"center"})},
 current(){s.history=false;show()},
 history(){s.history=true;show()},
 shopOpen(){s.shopAll=false;s.ended=false;show()},
 shopEnded(){s.shopAll=false;s.ended=true;show()},
 shopAll(){s.shopAll=true;show()},
 sales(){
   s.salesOpen=!s.salesOpen;
   $("salesToggle").setAttribute("aria-expanded",String(s.salesOpen));
 },
 range(key){s.range=key;show()},
 rules(){modal(M.info())},
 login(){modal(M.login())},
 register(){modal(M.login(true))},
 switch(){modal(M.quick())},
 profile(){modal(M.profile())},
 quick(username){if(s.data.demo&&accounts.some(a=>a[0]===username))return post("login",{username,password:"Rescue123"},loginDone)},
 logout(){return post("logout",{},()=>{desired="";route("market");toast("已退出登录")})},
 close(){desired="";requestedBatch=null;close()},
 reload(){if(!s.data)return init();return refresh(true).then(()=>{show();toast("已刷新")})},
 reserve(id){return request(id,"reserve")},
 waitlist(id){return request(id,"waitlist")},
 confirm(id){return post(`bookings/${id}/confirm`,{},()=>{show();toast("已确认递补，请查看取餐码")})},
 cancel(id){
   const o=s.data.bookings.find(o=>String(o.id)===id);
   if(!o)return;
   const name=o.status==="WAITING"?"退出候补":o.status==="OFFERED"?"放弃资格":"取消预订";
   const render=()=>{
     const b=batch(o.batchId),current=b&&own(b);
     if(!current||current.status!==o.status||phase(current,b)==="SETTLING"||now()>=ms(current.cancelUntil||b.closeAt))return null;
     return M.shell(name+"？",`<p>${esc(b.title)}</p><p>操作后将释放名额或移除排位，无法撤销。${current.paidCents==null?"":refundRate(b)?`¥${money(Math.floor(current.paidCents*refundRate(b)/100))} 将退回钱包（${refundRate(b)}%）。`:"取餐已开始，现在取消不退款，但不计入未取餐次数。"}</p><div class="row end gap-top">${btn("保留","close","ghost pop")}${btn("确认"+name,"cancelYes","solid danger pop bright",id)}</div>`);
   };
   if(render())modal(render(),render);
 },
 cancelYes(id){return post(`bookings/${id}/cancel`,{},()=>{show();toast("已取消，当前记录移入历史订单")})},
 edit(id){s.editId=Number(id);s.shopScroll=window.scrollY;route("edit")},
 back(){backToShop()},
 relistYes(){return pendingRelist?.()},
 select(){s.selecting=!s.selecting;s.picked.clear();show()},
 pickAll(){
  const ids=[...document.querySelectorAll("[data-pick]")].map(x=>Number(x.dataset.pick));
  const all=ids.every(id=>s.picked.has(id));
  for(const id of ids)all?s.picked.delete(id):s.picked.add(id);
  show();
 },
 removePicked(){
   const render=()=>{
     const chosen=s.data.batches.filter(b=>s.picked.has(b.id)&&!b.hidden);
     if(!chosen.length)return null;
     return M.shell(`删除 ${chosen.length} 个批次？`,`<p>${chosen.map(b=>esc(b.title)).join("、")}</p><p>删除后将从本店列表中移除，无法恢复。学生的订单记录和统计数据会保留。</p><div class="row end gap-top">${btn("保留","close","ghost pop")}${btn("确认删除","removePickedYes","solid danger pop bright")}</div>`);
   };
   if(render())modal(render(),render);
 },
 removePickedYes(){const ids=[...s.picked];return post("batches/delete",{ids},()=>{s.picked.clear();s.selecting=false;show();toast(`已删除 ${ids.length} 个批次`)})},
 withdraw(id){
   const render=()=>{
     const b=batch(Number(id));
     if(!b||b.withdrawnAt||now()>=ms(b.pickupEnd))return null;
     const people=b.reserved+b.offered+b.waiting;
     return M.shell("下架该批次？",`<p>${esc(b.title)}</p><p>${people?`将取消 ${people} 位学生的预订或候补并发送消息，已付款项全额退回，不计入未取餐次数。`:"目前没有学生预订。"}下架后无法恢复。</p><div class="row end gap-top">${btn("保留","close","ghost pop")}${btn("确认下架","withdrawYes","solid danger pop amber",id)}</div>`);
   };
   if(render())modal(render(),render);
 },
 withdrawYes(id){return post(`batches/${id}/withdraw`,{},()=>{show();toast("已下架")})},
 remove(id){
   const render=()=>{
     const b=batch(Number(id));
     if(!b||b.hidden)return null;
     return M.shell("删除该批次？",`<p>${esc(b.title)}</p><p>删除后将从本店列表中移除，无法恢复。学生的订单记录和统计数据会保留。</p><div class="row end gap-top">${btn("保留","close","ghost pop")}${btn("确认删除","removeYes","solid danger pop bright",id)}</div>`);
   };
   if(render())modal(render(),render);
 },
 removeYes(id){return post(`batches/${id}/delete`,{},()=>{show();toast("已删除")})},
 read(){
  const ids=s.data.notifications.filter(n=>!n.read).map(n=>n.id);
  return post("notifications/read",{ids},()=>{show();toast("当前列表已标记为已读")});
 },
 clock(){modal(M.clock())},
 wallet(id){openWallet(id)},
 offerWallet(id){
   const o=s.data.bookings.find(o=>o.id===Number(id));
   if(o)openWallet(o.batchId,id);
   else toast("订单状态已更新，请重新查看。",true);
 },
 topup(cents){
   if(role()!=="STUDENT"||!s.data.demo)return;
   const {batchId,offerId}=$("wallet-context")?.dataset||{};
   if(batchId&&checkoutIssue(batch(batchId),offerId))return openWallet(batchId,offerId);
   return post("wallet/topup",{amountCents:Number(cents)},()=>{
     show();
     if(!batchId){handlers.wallet();toast("充值成功");return}
     const b=batch(batchId);
     if(checkoutIssue(b,offerId)||s.data.user.balanceCents<b.priceCents)return openWallet(batchId,offerId,true);
     if(offerId){handlers.order(offerId);toast("充值成功，请确认递补并支付");return}
     handlers.detail(batchId,true);
   });
 },
 advance(value){return post("demo/advance",{minutes:Number(value)},()=>{if(["publish","edit","redeem"].includes(s.page)){redraw();tick()}else show();modal(M.clock())})},
 reset(){modal(M.shell("确定重置演示环境？",`<p>此操作会清空所有用户的预订并重置示例数据和时间，保留注册账号。现有预订无法恢复。</p><div class="row end gap-top">${btn("取消","close","ghost")}${btn("确认清除全部预订","resetYes","solid danger")}</div>`))},
 resetYes(){return post("demo/reset",{},()=>{route(home());toast("示例环境已重置")})}
};
function backToShop(){
 route("shop",false);
 window.scrollTo({top:s.shopScroll,behavior:"instant"});
}
function request(id,path){
 if(!role()){desired="market";requestedBatch=id;return modal(M.login())}
 return post(`batches/${id}/${path}`,{},()=>{
   show();
   const render=()=>batch(id)?M.receipt(batch(id)):null;
   if(render())modal(render(),render);
 });
}
document.addEventListener("click",async e=>{
 if(e.target===dialog){const rect=dialog.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)handlers.close();return}
 const pick=s.selecting&&e.target.closest(".shop-card")?.querySelector("[data-pick]");
 if(pick&&e.target!==pick&&!e.target.closest("h3 button")){pick.click();return}
 const el=e.target.closest("[data-action],a[href^='#']");
 if(!el||writing)return;
 if(el.matches("a")){
  if(e.ctrlKey||e.metaKey||e.shiftKey)return;
  e.preventDefault();const k=el.hash.slice(1);
  if(location.hash===el.hash)route(k);else location.hash=k;
  return;
 }
 try{await handlers[el.dataset.action]?.(el.dataset.id)}catch(err){problem(err.message)}
});
dialog.addEventListener("cancel",()=>{desired="";requestedBatch=null});
function clearResult(){
 $("redeem-result")?.replaceChildren();
 $("redeem")?.querySelector(".error")?.remove();
 clearTimeout(toastTimer);
 $("notice").className="";
 $("notice").replaceChildren();
}
document.addEventListener("keydown",e=>{
 if(e.key!=="/"||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||dialog.open||writing)return;
 const input=$("search");
 if(!input||e.target.isContentEditable||e.target.matches("input,textarea,select"))return;
 e.preventDefault();
 input.focus();
 input.select();
});
document.addEventListener("input",e=>{if(e.target.name==="pickupCode")clearResult();if(e.target.id==="search"){s.q=e.target.value;list()}});
document.addEventListener("change",e=>{
 if(e.target.name==="allergen"){
  const ticks=[...e.target.form.querySelectorAll("[name=allergen]")];
  if(e.target.checked)for(const t of ticks)if(t!==e.target&&(t.value===noAllergen)!==(e.target.value===noAllergen))t.checked=false;
  const other=e.target.form.elements.allergenOther,open=ticks.some(t=>t.value==="其他"&&t.checked);
  other.hidden=other.disabled=!open;other.required=open;
 }
 if(e.target.dataset.pick){const id=Number(e.target.dataset.pick);e.target.checked?s.picked.add(id):s.picked.delete(id);show()}
 if(e.target.id==="sort"){s.order=e.target.value;list()}
 if(e.target.id==="available"){s.fast=e.target.checked;list()}
 if(e.target.id==="eventFilter"){s.eventFilter=e.target.value;show()}
});
document.addEventListener("submit",async e=>{
 e.preventDefault();if(writing)return;
 const f=e.target,data=Object.fromEntries(new FormData(f));
 for(const k in data)if(k!=="password")data[k]=data[k].trim();
 if(Object.entries(data).some(([k,x])=>!x&&k!=="openAt"))return problem("请填写完整信息，不可只输入空格。");
 try{
 if(["login","register"].includes(f.id))return await post(f.id,data,loginDone);
 if(f.id==="advance")return await handlers.advance(data.minutes);
 if(f.id==="topup")return await handlers.topup(Math.round(Number(data.amount)*100));
 if(f.id==="redeem"){
   clearResult();
   f.reset();
   return await post("pickups/redeem",data,null,result=>{
     if(!$("redeem-result"))return;
     $("redeem-result").innerHTML=hint("<strong>领取成功 · "+esc(result.title)+"</strong>"+(result.paid?"已在线支付 ¥":"到店收款 ¥")+money(result.priceCents)+"，请将餐品交给学生。");
     document.querySelector("[name=pickupCode]").focus();
   });
 }
 if(["publish","edit","relist"].includes(f.id)){
  const old=f.id==="publish"?null:batch(s.editId);
  if(f.id!=="publish"&&!old)return problem("该批次已无法编辑，请返回批次列表。");
  const body={};
  for(const field of ["title","category","description"])body[field]=data[field]??old[field];
  const ticks=[...f.querySelectorAll("[name=allergen]")];
  if(ticks[0].disabled)body.allergens=old.allergens;
  else{
   const picked=ticks.filter(t=>t.checked).map(t=>t.value);
   if(!picked.length)return problem("请勾选过敏原；如没有，请选择「无已知过敏原」。");
   body.allergens=picked.filter(v=>v!=="其他").concat(picked.includes("其他")?[data.allergenOther]:[]).join("、");
   if(body.allergens.length>150)return problem("过敏原说明过长，请精简。");
  }
  body.capacity=Number(data.capacity);
  body.priceCents=data.price===undefined?old.priceCents:Math.round(Number(data.price)*100);
  body.originalPriceCents=data.original===undefined?old.originalPriceCents:Math.round(Number(data.original)*100);
  for(const field of ["closeAt","pickupStart","pickupEnd"])body[field]=old&&(data[field]===undefined||data[field]===local(old[field]))?old[field]:new Date(data[field]+":00+08:00").toISOString();
  body.openAt=data.openAt===undefined?old.openAt:!data.openAt?null:old?.openAt&&data.openAt===local(old.openAt)?old.openAt:new Date(data.openAt+":00+08:00").toISOString();
  if(body.openAt&&ms(body.openAt)>=ms(body.closeAt))return problem("开始预订时间须早于预订截止时间。");
  if(body.priceCents>body.originalPriceCents)return problem("余餐价不能超过原价。");
  if(!(now()<ms(body.closeAt)&&ms(body.closeAt)<=ms(body.pickupStart)&&ms(body.pickupStart)<ms(body.pickupEnd)))return problem("请确认截止时间晚于当前时间，且不晚于开始取餐时间。取餐结束须晚于开始。");
  const send=()=>post(old?`batches/${old.id}/${f.id}`:"batches",body,()=>{if(f.id==="edit"){backToShop();toast("修改已保存")}else{s.shopAll=true;route("shop");toast(old?"已重新上架":"发布成功，学生已可以预订")}});
  const running=f.id==="relist"&&s.data.batches.find(b=>b.title===body.title&&!b.withdrawnAt&&ms(b.pickupEnd)>now());
  if(running){
   pendingRelist=send;
   return modal(M.shell("同名餐品仍在进行中",`<p>${esc(running.title)} · 预订截止 ${stamp(running.closeAt)} · 取餐 ${slot(running,now())}</p><p>确定要再上架一份吗？</p><div class="row end gap-top">${btn("取消","close","ghost pop")}${btn("仍要上架","relistYes","solid pop")}</div>`));
  }
  return await send();
 }
 }catch(err){problem(err.message)}
});
window.addEventListener("hashchange",()=>route(location.hash.slice(1)));
async function poll(){
 if(writing||document.hidden)return;
 try{await refresh()}catch{
   if(!stale&&!dialog.open)toast("同步暂时中断，正在重试。",true);
   stale=true;
 }
}
document.addEventListener("visibilitychange",poll);
setInterval(tick,1000);
setInterval(poll,12000);
init();
