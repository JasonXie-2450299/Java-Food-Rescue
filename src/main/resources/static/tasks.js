import {active,batch,block,btn,esc,exact,icon,ms,now,pic,s,slot,stamp,states} from "./helpers.js?v=market4";

// Local countdowns are presentation only. A write always rechecks the server clock.
export function phase(order,b,at=now()){
  if(!active(order))return order.status;
  if(order.status==="RESERVED"){
    if(at>=ms(b.pickupEnd))return "SETTLING";
    return at>=ms(b.pickupStart)?"READY":"RESERVED";
  }
  if(at>=ms(b.closeAt) || (order.status==="OFFERED" && at>=ms(order.offerUntil)))return "SETTLING";
  return order.status;
}

export const phaseNames={...states,READY:"取餐中",SETTLING:"已到期，等待结算"};

export function currentOrders(){
  const at=now();
  const tasks=[];
  for(const o of s.data.bookings.filter(active)){
    const b=batch(o.batchId);
    if(!b)continue;
    const status=phase(o,b,at);
    const deadlines={OFFERED:o.offerUntil,READY:b.pickupEnd,RESERVED:b.pickupStart,WAITING:b.closeAt};
    // An offer or an open pickup window needs action first, then upcoming pickups and queues.
    const rank={OFFERED:0,READY:0,RESERVED:1,WAITING:2,SETTLING:3}[status];
    tasks.push({o,b,status,rank,deadline:ms(deadlines[status]||0)});
  }
  return tasks.sort((x,y)=>x.rank-y.rank||x.deadline-y.deadline||x.o.id-y.o.id);
}

export function agenda(){
  const tasks=currentOrders().filter(t=>t.status!=="SETTLING");
  if(!tasks.length)return "";
  const {o,b,status,deadline}=tasks[0];
  const offer=status==="OFFERED",ready=status==="READY",waiting=status==="WAITING";
  const caption=offer?"递补待确认":ready?"现在可取餐":waiting?"正在候补":"下次取餐";
  const info=offer||ready
    ? `剩余 <b data-until="${deadline}"></b> · ${ready?esc(b.location):"超时将顺延给下一位"}`
    : waiting?`当前排在第 ${o.position} 位 · ${stamp(b.closeAt)} 截单`:`${slot(b,now())} · ${esc(b.location)}`;
  const pass=o.pickupCode&&(ready||status==="RESERVED");
  const orderLink=btn((offer?"查看递补":"查看预订")+icon("arrow",15),"order",pass?"compact agenda-link":"compact agenda-cta",o.id);
  return `<aside class="agenda ${offer?"attention":""}" aria-label="最近待办">
    <img alt="" src="${pic(b.category)}"><div class="task-copy">
    <div class="task-caption">${icon(offer?"bell":"clock",15)}${caption}${tasks.length>1?`<span>共 ${tasks.length} 笔进行中</span>`:""}</div>
    <h1>${esc(b.title)}</h1><p>${info}</p></div>
    <div class="task-actions">${orderLink}${pass?btn(icon("scan",19)+"出示取餐码","ticket","compact agenda-cta",o.id):""}</div></aside>`;
}

export function pickupPass(id){
  const o=s.data.bookings.find(item=>item.id===Number(id));
  const b=o&&batch(o.batchId);
  if(!b||!o.pickupCode||!["READY","RESERVED"].includes(phase(o,b)))return "";
  const ready=phase(o,b)==="READY";
  return `<div class="pickup-pass">
    <div class="pass-code"><span>${ready?"请向店员出示取餐码":"请在取餐时段出示"}</span>
    <strong>${esc(o.pickupCode)}</strong>
    ${ready?`<span>取餐剩余 <b data-until="${ms(b.pickupEnd)}"></b></span>`:""}</div>
    <h3>${esc(b.title)}</h3>
    <p class="sub">${icon("clock")}${slot(b,now())}</p>
    <p class="sub">${icon("shop")}${esc(b.storeName)}</p>
    <p class="sub">${icon("pin")}${esc(b.location)}</p>
  </div>`;
}

export function evidenceBody(){
  const {policy,eligibility:e,bookings}=s.data;
  const ids=e.roundBookingIds;
  const explanation=block()
    ? `以下 ${ids.length} 笔订单触发了 ${policy.cooldownDays} 天的预订暂停。冷却期间的未取餐不会延长暂停时间。`
    : `近 ${policy.windowDays} 天内计入本轮的订单如下。达到 ${policy.limit} 次后将暂停申请 ${policy.cooldownDays} 天。`;
  const rows=ids.map(id=>{
    const o=bookings.find(o=>o.id===id), b=batch(o.batchId);
    return `<li><button data-action="order" data-id="${id}"><img src="${pic(b.category)}" alt="">
      <span><b>${esc(b.title)}</b><small>${esc(b.storeName)} · #${id}</small>
      <small>截止 ${exact(b.pickupEnd)}</small></span>${icon("arrow",16)}</button></li>`;
  }).join("");
  const recovery=block()?`<div class="restore"><span>可重新申请</span><strong>${exact(e.resumeAt)}</strong></div>`:"";
  return `<p>${explanation}</p><ol class="evidence">${rows}</ol>${recovery}
    <p>按北京时间的取餐截止时刻跨店计算。已取消和未确认的候补不计入。</p>`;
}

export function messageRow(n){
  const order=s.data.bookings.find(o=>o.id===n.bookingId);
  const status=order?phase(order,batch(order.batchId)):null;
  const category=n.type==="PICKUP_REMINDER"?"取餐提醒":n.type==="REFUND"?"退款到账":n.type==="TOPUP"?"充值到账":states[n.type]||"预订通知";
  const action=order?btn("查看订单 "+icon("arrow",15),"order","compact link",order.id):"";
  return `<article class="message ${n.read?"":"unseen"}">
    <div class="mark" aria-hidden="true">${n.type==="REFUND"||n.type==="TOPUP"?"💵":"🍚"}</div><div class="message-body"><div class="message-head">
      <b>${category}</b><small>${stamp(n.createdAt)}</small></div>
      <p>${esc(n.message)}</p>
      ${order?`<div class="message-order"><small>#${order.id} · 当前${phaseNames[status]}</small>${action}</div>`:""}
    </div></article>`;
}
