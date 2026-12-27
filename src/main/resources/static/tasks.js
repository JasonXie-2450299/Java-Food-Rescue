import {active,batch,block,btn,esc,exact,icon,ms,now,pic,s,slot,stamp,states} from "./helpers.js?v=jiading1";
import {t,localize} from "./i18n.js?v=jiading1";

const dataText=value=>esc(localize(value));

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

// Read the current language at render time, including the shared order states.
export const phaseNames={
  __proto__:states,
  get READY(){return t("取餐中","Ready for pickup")},
  get SETTLING(){return t("已到期，等待结算","Expired, updating status")}
};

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
  const caption=offer?t("递补待确认","Spot available"):ready?t("现在可取餐","Pick up now"):waiting?t("正在候补","On the waitlist"):t("下次取餐","Next pickup");
  const info=offer||ready
    ? `${t("剩余","Time left")} <b data-until="${deadline}"></b> · ${ready?dataText(b.location):t("超时将顺延给下一位","Your spot goes to the next person when time runs out")}`
    : waiting?t(`当前排在第 ${o.position} 位 · ${stamp(b.closeAt)} 截单`,`No. ${o.position} in line · Closes ${stamp(b.closeAt)}`)
      :`${slot(b,now())} · ${dataText(b.location)}`;
  const pass=o.pickupCode&&(ready||status==="RESERVED");
  const orderLink=btn((offer?t("查看递补","View offer"):t("查看预订","View order"))+icon("arrow",15),"order",pass?"compact agenda-link":"compact agenda-cta",o.id);
  return `<aside class="agenda ${offer?"attention":""}" aria-label="${t("最近待办","Next action")}">
    <img alt="" src="${pic(b.category,b.title)}"><div class="task-copy">
    <div class="task-caption">${icon(offer?"bell":"clock",15)}${caption}${tasks.length>1?`<span>${t(`共 ${tasks.length} 笔进行中`,`${tasks.length} active orders`)}</span>`:""}</div>
    <h1>${dataText(b.title)}</h1><p>${info}</p></div>
    <div class="task-actions">${orderLink}${pass?btn(icon("scan",19)+t("出示取餐码","Show code"),"ticket","compact agenda-cta",o.id):""}</div></aside>`;
}

export function pickupPass(id){
  const o=s.data.bookings.find(item=>item.id===Number(id));
  const b=o&&batch(o.batchId);
  if(!b||!o.pickupCode||!["READY","RESERVED"].includes(phase(o,b)))return "";
  const ready=phase(o,b)==="READY";
  return `<div class="pickup-pass">
    <div class="pass-code"><span>${ready?t("请向店员出示取餐码","Show this code to staff"):t("请在取餐时段出示","Show this code at pickup")}</span>
    <strong>${esc(o.pickupCode)}</strong>
    ${ready?`<span>${t("取餐剩余","Time left")} <b data-until="${ms(b.pickupEnd)}"></b></span>`:""}</div>
    <h3>${dataText(b.title)}</h3>
    <p class="sub">${icon("clock")}${slot(b,now())}</p>
    <p class="sub">${icon("shop")}${dataText(b.storeName)}</p>
    <p class="sub">${icon("pin")}${dataText(b.location)}</p>
  </div>`;
}

export function evidenceBody(){
  const {policy,eligibility:e,bookings}=s.data;
  const ids=e.roundBookingIds;
  const explanation=block()
    ? t(`以下 ${ids.length} 笔订单触发了 ${policy.cooldownDays} 天的预订暂停。冷却期间的未取餐不会延长暂停时间。`,
        `These ${ids.length} missed pickups triggered a ${policy.cooldownDays}-day booking pause. Further missed pickups during this period do not extend the pause.`)
    : t(`近 ${policy.windowDays} 天内计入本轮的订单如下。达到 ${policy.limit} 次后将暂停申请 ${policy.cooldownDays} 天。`,
        `These orders count toward your limit for the past ${policy.windowDays} days. After ${policy.limit} missed pickups, bookings pause for ${policy.cooldownDays} days.`);
  const rows=ids.map(id=>{
    const o=bookings.find(o=>o.id===id), b=batch(o.batchId);
    return `<li><button data-action="order" data-id="${id}"><img src="${pic(b.category,b.title)}" alt="">
      <span><b>${dataText(b.title)}</b><small>${dataText(b.storeName)} · #${id}</small>
      <small>${t("截止","Pickup ended")} ${exact(b.pickupEnd)}</small></span>${icon("arrow",16)}</button></li>`;
  }).join("");
  const recovery=block()?`<div class="restore"><span>${t("可重新申请","Bookings resume")}</span><strong>${exact(e.resumeAt)}</strong></div>`:"";
  return `<p>${explanation}</p><ol class="evidence">${rows}</ol>${recovery}
    <p>${t("按北京时间的取餐截止时刻跨店计算。已取消和未确认的候补不计入。","Missed pickups count across all stores at the end of each pickup window, Beijing time. Cancellations and unconfirmed waitlist offers do not count.")}</p>`;
}

export function messageRow(n){
  const order=s.data.bookings.find(o=>o.id===n.bookingId);
  const status=order?phase(order,batch(order.batchId)):null;
  const category=n.type==="PICKUP_REMINDER"?t("取餐提醒","Pickup reminder"):n.type==="REFUND"?t("退款到账","Refund received"):
    n.type==="TOPUP"?t("充值到账","Top-up received"):states[n.type]||t("预订通知","Order update");
  const action=order?btn(t("查看订单 ","View order ")+icon("arrow",15),"order","compact link",order.id):"";
  return `<article class="message ${n.read?"":"unseen"}">
    <div class="mark" aria-hidden="true">${n.type==="REFUND"||n.type==="TOPUP"?"💵":"🍚"}</div><div class="message-body"><div class="message-head">
      <b>${category}</b><small>${stamp(n.createdAt)}</small></div>
      <p>${dataText(n.message)}</p>
      ${order?`<div class="message-order"><small>#${order.id} · ${t("当前","")}${phaseNames[status]}</small>${action}</div>`:""}
    </div></article>`;
}
