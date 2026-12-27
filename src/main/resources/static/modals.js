import {icon,esc,types,roleLabel,accounts,pic,money,ms,local,md,hm,stamp,today,slot,hint,empty,label,btn,link,title,metrics,rate,s,now,batch,active,own,role,home,states,price,block,policy,gallery,allergenTags} from "./helpers.js?v=market4";

import {phase,phaseNames} from "./tasks.js?v=market4";

const shell=(heading,body,photo="")=>`${photo}<div class="dialog-body"><h2 id="dialogTitle">${esc(heading)}</h2><button class="x" aria-label="关闭" data-action="close">${icon("close",21)}</button>${body}</div>`;
function login(register=false){
 const fields=`${register?'<label>昵称<input name="name" maxlength="24" required autocomplete="nickname" placeholder="你的昵称"></label>':""}
 <label>账号<input name="username" autocomplete="username" required maxlength="24" ${register?'pattern="[a-zA-Z0-9_]{3,24}" minlength="3" placeholder="3–24 位字母、数字或下划线"':'placeholder="输入账号"'}></label>
 <label>密码<input name="password" type="password" autocomplete="${register?"new":"current"}-password" maxlength="64" minlength="8" placeholder="${register?"8–64 位密码":"输入密码"}" required></label>`;
 return shell(register?"注册学生账号":"登录 FoodRescue",`<form class="form" id="${register?"register":"login"}">${fields}<button class="btn solid">${register?"注册并登录":"登录"}</button></form><div class="auth-links">${btn(register?"已有账号，去登录":"注册学生账号",register?"login":"register","link")}${s.data.demo?btn(icon("switch",16)+"使用演示账号","switch","link"):""}</div>`);
}
function quick(){
 return shell("切换演示账号",`<p>体验不同角色的预订、取餐和管理流程。</p><div class="options">${accounts.map(([key,name,note])=>`<button data-action="quick" data-id="${key}"><span class="avatar">${esc(name[0])}</span><div><strong>${name}</strong><small>${key} · ${note}</small></div>${s.data.user?.username===key?label("当前","green"):icon("arrow",16)}</button>`).join("")}</div>`);
}
function info(){
 const {limit,windowDays,cooldownDays}=s.data.policy;
 return shell("预订与取餐指南",`<ol class="guide">
 <li><h3>预订与支付</h3><p>每个批次限订一份。确认餐品和过敏原后再预订，费用从钱包扣除。</p></li>
 <li><h3>售罄可以候补</h3><p>有人取消后，名额按顺序递补。收到邀请后须在 5 分钟内且在截单前确认并支付，超时将顺延给下一位。</p></li>
 <li><h3>按时到店取餐</h3><p>取餐开始时会收到站内提醒。请按订单时段到店，在「我的预订」出示取餐码。未读提醒不会延长取餐时间。</p></li>
 <li><h3>取消与退款</h3><dl class="refunds">
 <div><dt>截单前取消</dt><dd>全额退款</dd></div>
 <div><dt>截单后、取餐开始前取消</dt><dd>退款 50%</dd></div>
 <div><dt>取餐开始后取消</dt><dd>不退款</dd></div>
 </dl><p>取餐结束前 15 分钟起不可取消。商家下架时全额退款。</p></li>
 <li><h3>未取餐记录</h3><p>近 ${windowDays} 天内，跨店累计 ${limit} 笔预订未按时领取，从第 ${limit} 笔取餐截止起暂停预订和候补 ${cooldownDays} 天。系统会释放候补名额，已确认的订单仍可领取。已取消和未确认的候补不计入，冷却期不延长，期满后重新计次。</p></li></ol>${btn("知道了","close","solid full")}`);
}
function details(b,credited=false){
 const mine=own(b),booked=mine?.status==="CANCELLED"?undefined:mine,student=!role()||role()==="STUDENT";
 const upcoming=b.openAt&&ms(b.openAt)>now(),closed=!!b.withdrawnAt||ms(b.closeAt)<=now()||upcoming;
 const ended=booked&&!active(booked);
 const short=student&&!booked&&!closed&&!block()&&b.available>0&&role()&&s.data.user.balanceCents<b.priceCents;
 let action,info="";
 if(ended)action=s.page==="mine"?btn("关闭","close","soft"):btn("历史详情","past","soft",b.id);
 else if(booked)action=btn("查看我的预订","mine","solid");
 else if(!student||closed)action=btn("关闭","close","soft");
 else if(block())action=btn("查看限制","mine","soft");
 else if(short)action=btn(s.data.demo?"余额不足，去充值":"查看钱包","wallet","solid",b.id);
 else if(b.available)action=btn(role()&&b.priceCents?"确认预订并支付":"确认预订","reserve","solid",b.id);
 else action=btn("确认加入候补","waitlist","solid",b.id);
 if(student){
   if(ended)info=hint(`该批次已结束参与，不能再次预订或候补。<br>订单 #${booked.id} · ${states[booked.status]}${booked.reason?" · "+esc(booked.reason):""}`);
   else if(block())info=policy();
   else if(booked)info=hint(`当前状态 · ${states[booked.status]}`);
   else if(closed)info=hint(b.withdrawnAt?"这份餐品已下架。":upcoming?`${stamp(b.openAt)} 开放预订。`:"该批次已截止预订。");
   else if(short)info=hint(`余额 ¥${money(s.data.user.balanceCents)}，还差 ¥${money(b.priceCents-s.data.user.balanceCents)}。${s.data.demo?"充值后仍需确认预订，库存以确认时为准。":"当前环境不支持充值。"}`,"warning");
   else if(b.available)info=hint(`剩余 ${b.available} 份。确认预订将从钱包支付 ¥${money(b.priceCents)}${role()?`，当前余额 ¥${money(s.data.user.balanceCents)}`:""}。`);
   else info=hint(`已售完，暂时无法直接预订。当前有 ${b.waiting} 人候补。获得资格后须在 5 分钟内且在截单前确认。`);
 }
 return shell(b.title,`<p>${esc(b.storeName)} · ${types[b.category]||"余餐"}</p><p class="description">${esc(b.description)}</p>
 <dl class="details"><dt>${icon("pin")}取餐地点</dt><dd>${esc(b.location)}</dd>
 <dt>${icon("clock")}取餐时间</dt><dd>${slot(b,now())}</dd>
 <dt>${icon("bag")}预订截止</dt><dd>${stamp(b.closeAt)}</dd>
 <dt>${icon("info")}过敏原</dt><dd>${allergenTags(b.allergens)}</dd></dl>
 ${credited&&!booked?'<p class="wallet-success" role="status">充值成功，尚未支付餐费。</p>':""}
 ${info}
 <div class="dialog-actions">${price(b)}${action}</div>`, `<figure class="dish-photo"><img class="cover" src="${pic(b.category)}" alt=""><figcaption>图片为品类示意，实际餐品以门店为准</figcaption></figure>`);
}
function receipt(b){
 const o=own(b);
 if(!o)return shell("申请已提交",btn("查看我的预订","mine","solid full"));
 const status=phase(o,b);
 if(!["WAITING","RESERVED","READY"].includes(status)){
   return shell(phaseNames[status],`<p>${esc(b.title)} · ${esc(b.storeName)}</p>${btn("查看订单","order","solid full",o.id)}`);
 }
 const waiting=o.status==="WAITING";
 const paid=o.paidCents!=null?`<p class="paid-note">${icon("tick",16)} 已支付 ¥${money(o.paidCents)}</p>`:"";
 return shell(waiting?"已加入候补":"预订成功",`<p>${esc(b.title)} · ${esc(b.storeName)}</p><div class="ticket">${waiting?`<span>当前排位</span><strong>第 ${esc(o.position)} 位</strong><p>请关注消息，收到资格后及时确认。</p>`:`<span>取餐码</span><strong>${esc(o.pickupCode)}</strong><p>${slot(b,now())} · ${esc(b.location)}</p>${paid}`}</div><div class="row end gap-top">${btn("继续浏览","close","ghost")}${btn("我的预订","mine","solid")}</div>`);
}
function profile(){
 const u=s.data.user;
 return shell(u.name,`<p>${roleLabel[u.role]} · ${esc(u.username)}</p>${role()==="STUDENT"?(policy()||hint(`当前可正常预订，近 ${s.data.policy.windowDays} 天无计入本轮的未取餐记录。`)):""}<div class="stack">${s.data.demo?btn("切换演示账号","switch","soft"):""}${btn("退出登录","logout","ghost")}</div>`);
}
function wallet(b=null,offerId="",credited=false){
 const kinds={TOPUP:"充值",PAYMENT:"支付",REFUND:"退款"};
 const rows=s.data.wallet.map(w=>`<li><div><strong>${kinds[w.type]||esc(w.type)}</strong><small>${w.type==="TOPUP"?"":esc(w.title)+" · "}${stamp(w.createdAt)}</small></div><b class="${w.amountCents<0?"out":"in"}">${w.amountCents<0?"−":"+"}¥${money(Math.abs(w.amountCents))}</b></li>`).join("");
 const balance=`<div class="balance"><span>当前余额</span><strong>¥${money(s.data.user.balanceCents)}</strong>${icon("leaf",72)}</div>`;
 const topup=`<p>点击金额即可模拟充值，不会实际扣款。</p>
 <div class="advances">${[5,10,20,50,100,200].map(n=>btn("+¥"+n,"topup","soft compact",n*100)).join("")}</div>
 <form class="form inline" id="topup"><input aria-label="自定义充值金额" name="amount" type="number" step="0.01" min="1" max="500" required placeholder="自定义金额 ¥1–500"><button class="btn solid">充值</button></form>`;
 const ledger=rows?`<h3 class="ledger-title">收支明细</h3><ul class="ledger">${rows}</ul>`:"";
 if(!b)return shell("我的钱包",balance+(s.data.demo?topup:"")+ledger);
 const gap=b.priceCents-s.data.user.balanceCents;
 const back=offerId?btn("返回订单","order","ghost",offerId):btn("返回详情","detail","ghost",b.id);
 const amount=Math.max(100,gap);
 const fill=s.data.demo&&gap>0&&amount<=50000?btn(`模拟充值 ¥${money(amount)}`,"topup","solid",amount):"";
 const until=offerId?Math.min(ms(own(b).offerUntil),ms(b.closeAt)):ms(b.closeAt);
 const note=offerId?`请在 <b data-until="${until}"></b> 内确认递补并支付。`:
   gap>0?"补足后会返回餐品详情，请再确认支付。":"请返回餐品详情确认支付，库存以确认时为准。";
 const context=`<section class="wallet-context" id="wallet-context" data-batch-id="${b.id}" data-offer-id="${esc(offerId)}">
 <div><strong>${esc(b.title)}</strong><span>¥${money(b.priceCents)}</span></div>
 <p role="status">${credited?"充值成功，":""}<strong>${gap>0?`还差 ¥${money(gap)}`:"余额已足够"}</strong>。${!s.data.demo&&gap>0?"当前环境不支持充值。":note}</p>
 ${fill&&gap<100?"<p>单次最低充值 ¥1.00。</p>":""}
 <div>${back}${fill}</div></section>`;
 return shell("我的钱包",balance+context+(s.data.demo&&gap>0?topup:""));
}
function clock(){
 const canAdvance=accounts.some(a=>a[0]===s.data.user?.username);
 return shell("演示时钟",`<div class="ticket"><span>校园当地时间</span><strong data-clock>${hm(now())}</strong>${md(now())}</div><p>演示环境的时间按正常速度流逝。推进会影响所有用户，可能使候补或取餐资格过期。</p>${canAdvance?`<div class="advances">${[1,5,20,30,60,1440].map(n=>btn("+"+(n===1440?"1 天":n+" 分钟"),"advance","soft compact",n)).join("")}</div><form class="form inline" id="advance"><input aria-label="自定义推进分钟数" name="minutes" type="number" step="1" min="1" max="10080" required placeholder="1–10080 分钟"><button class="btn solid">推进时间</button></form>`:btn("登录演示账号","switch","soft full")}${role()==="ADMIN"?btn("重置示例环境","reset","link danger full"):""}`);
}

export {shell,login,quick,info,details,receipt,profile,clock,wallet};
