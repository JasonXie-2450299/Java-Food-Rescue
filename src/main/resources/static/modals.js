import {icon,esc,types,roleLabel,accounts,pic,money,ms,md,hm,stamp,pickupDeadline,hint,label,btn,s,now,active,own,role,states,price,block,policy,allergenTags} from "./helpers.js?v=pickup2";
import {phase,phaseNames} from "./tasks.js?v=pickup2";
import {t,localize} from "./i18n.js?v=pickup2";

const dataText=value=>esc(localize(value));
const shell=(heading,body,photo="")=>`${photo}<div class="dialog-body"><h2 id="dialogTitle">${esc(heading)}</h2><button class="x" aria-label="${t("关闭","Close")}" data-action="close">${icon("close",21)}</button>${body}</div>`;
function login(register=false){
 const usernameHint=register?t("3–24 位字母、数字或下划线","3–24 letters, digits or underscores"):t("输入账号","Enter username");
 const passwordHint=register?t("8–64 位密码","8–64 characters"):t("输入密码","Enter password");
 const fields=`${register?`<label>${t("昵称","Display name")}<input name="name" maxlength="24" required autocomplete="nickname" placeholder="${t("你的昵称","Your display name")}"></label>`:""}
 <label>${t("账号","Username")}<input name="username" autocomplete="username" required maxlength="24" ${register?'pattern="[a-zA-Z0-9_]{3,24}" minlength="3"':""} placeholder="${usernameHint}"></label>
 <label>${t("密码","Password")}<input name="password" type="password" autocomplete="${register?"new":"current"}-password" maxlength="64" minlength="8" placeholder="${passwordHint}" required></label>`;
 return shell(register?t("注册学生账号","Create a student account"):t("登录 FoodRescue","Sign in to FoodRescue"),`<form class="form" id="${register?"register":"login"}">${fields}<button class="btn solid">${register?t("注册并登录","Create account"):t("登录","Sign in")}</button></form>
 <div class="auth-links">${btn(register?t("已有账号，去登录","Already registered? Sign in"):t("注册学生账号","Create a student account"),register?"login":"register","link")}${s.data.demo?btn(icon("switch",16)+t("使用演示账号","Try a demo account"),"switch","link"):""}</div>`);
}
function quick(){
 const options=accounts.map(([key,name,note])=>{
   const display=localize(name);
   return `<button data-action="quick" data-id="${key}"><span class="avatar">${esc(display[0])}</span><div><strong>${esc(display)}</strong><small>${key} · ${dataText(note)}</small></div>${s.data.user?.username===key?label(t("当前","Current"),"green"):icon("arrow",16)}</button>`;
 }).join("");
 return shell(t("切换演示账号","Demo accounts"),`<p>${t("同济大学嘉定校区场景演示，订单不发送至真实门店。","Jiading Campus demo. Orders are not sent to the actual shops.")}</p><div class="options">${options}</div>`);
}
function info(){
 const {limit,windowDays,cooldownDays}=s.data.policy;
 return shell(t("预订与取餐指南","Ordering and pickup"),`<ol class="guide">
 <li><h3>${t("预订与支付","Ordering and payment")}</h3><p>${t("每个批次限订一份。确认餐品和过敏原后再预订，费用从钱包扣除。","You can reserve one portion per batch. Check the meal and allergens before confirming. Payment comes from your wallet.")}</p></li>
 <li><h3>${t("售罄可以候补","Joining a waitlist")}</h3><p>${t("有人取消后，名额按顺序递补。收到邀请后须在 5 分钟内且在截单前确认并支付，超时将顺延给下一位。","If a meal sells out, join the waitlist. When someone cancels, the next person in line gets an offer. Confirm and pay within 5 minutes and before orders close, or the spot goes to the next person.")}</p></li>
 <li><h3>${t("确认后即可取餐","Pick up after confirmation")}</h3><p>${t("预订或递补确认后即可到店，在「我的预订」出示取餐码。无需等到推荐时间。届时若还没取餐，你会收到站内提醒。请在取餐截止前领取。","Once you confirm a booking or accept an offer, you can show your code from My orders and collect your meal right away. If you haven’t picked up by the suggested time, we’ll remind you in the app. Collect before the pickup deadline.")}</p></li>
 <li><h3>${t("取消与退款","Cancellations and refunds")}</h3><dl class="refunds">
 <div><dt>${t("截单前取消","Before orders close")}</dt><dd>${t("全额退款","Full refund")}</dd></div>
 <div><dt>${t("截单后、推荐取餐时间前取消","After orders close, before the suggested pickup time")}</dt><dd>${t("退款 50%","50% refund")}</dd></div>
 <div><dt>${t("自推荐取餐时间起取消","From the suggested pickup time")}</dt><dd>${t("不退款","No refund")}</dd></div>
 </dl><p>${t("已领取的订单不能取消。未领取订单的取消截止时间为截单时间与取餐截止前 15 分钟中较晚的一个。商家下架时，未领取的订单全额退款。","You can cancel an uncollected order until the later of the booking cutoff and 15 minutes before pickup ends. If the shop withdraws the batch, it refunds uncollected orders in full.")}</p></li>
 <li><h3>${t("未取餐记录","Missed pickups")}</h3><p>${t(`近 ${windowDays} 天内，跨店累计 ${limit} 笔预订未按时领取，从第 ${limit} 笔取餐截止起暂停预订和候补 ${cooldownDays} 天。系统会释放候补名额，已确认的订单仍可领取。已取消和未确认的候补不计入，冷却期不延长，期满后重新计次。`,
 `If you miss ${limit} pickups across stores within ${windowDays} days, orders and waitlists pause for ${cooldownDays} days from the last missed pickup deadline. You lose your waitlist spots but can still collect confirmed orders. Cancellations and unconfirmed offers do not count. Further missed pickups do not extend the pause. Your count resets when the pause ends.`)}</p></li></ol>${btn(t("知道了","Got it"),"close","solid full")}`);
}
function details(b,credited=false){
 const mine=own(b),booked=mine?.status==="CANCELLED"?undefined:mine,student=!role()||role()==="STUDENT";
 const upcoming=b.openAt&&ms(b.openAt)>now(),closed=!!b.withdrawnAt||ms(b.closeAt)<=now()||upcoming;
 const ended=booked&&!active(booked);
 const short=student&&!booked&&!closed&&!block()&&b.available>0&&role()&&s.data.user.balanceCents<b.priceCents;
 let action,info="";
 const closeBtn=btn(t("关闭","Close"),"close","soft");
 if(ended)action=s.page==="mine"?closeBtn:btn(t("历史详情","Past order"),"past","soft",b.id);
 else if(booked)action=btn(t("查看我的预订","My orders"),"mine","solid");
 else if(!student||closed)action=closeBtn;
 else if(block())action=btn(t("查看限制","View limits"),"mine","soft");
 else if(short)action=btn(s.data.demo?t("余额不足，去充值","Top up"):t("查看钱包","View wallet"),"wallet","solid",b.id);
 else if(b.available)action=btn(role()&&b.priceCents?t("确认预订并支付","Confirm & pay"):t("确认预订","Confirm order"),"reserve","solid",b.id);
 else action=btn(t("确认加入候补","Join waitlist"),"waitlist","solid",b.id);
 if(student){
   if(ended)info=hint(`${t("该批次已结束参与，不能再次预订或候补。","You can no longer order or join the waitlist for this batch.")}<br>${t("订单","Order")} #${booked.id} · ${states[booked.status]}${booked.reason?" · "+dataText(booked.reason):""}`);
   else if(block())info=policy();
   else if(booked)info=hint(`${t("当前状态","Status")} · ${phaseNames[phase(booked,b)]}`);
   else if(closed)info=hint(b.withdrawnAt?t("这份餐品已下架。","The store has withdrawn this meal."):upcoming?t(`${stamp(b.openAt)} 开放预订。`,`Orders open ${stamp(b.openAt)}.`):t("该批次已截止预订。","Orders have closed for this batch."));
   else if(short){
     const balance=money(s.data.user.balanceCents),gap=money(b.priceCents-s.data.user.balanceCents);
     info=hint(t(`余额 ¥${balance}，还差 ¥${gap}。`,`Wallet balance ¥${balance}. You need ¥${gap} more. `)+
       (s.data.demo?t("充值后仍需确认预订，库存以确认时为准。","Confirm your order after topping up. Availability may change."):t("当前环境不支持充值。","Top-ups are unavailable here.")),"warning");
   }else if(b.available){
     const amount=money(b.priceCents);
     const balance=role()?t(`，当前余额 ¥${money(s.data.user.balanceCents)}`,` Your balance is ¥${money(s.data.user.balanceCents)}.`):"";
     info=hint(t(`剩余 ${b.available} 份。确认预订将从钱包支付 ¥${amount}${balance}。`,`${b.available} left. Confirming charges ¥${amount} to your wallet.${balance}`));
   }else info=hint(t(`已售完，暂时无法直接预订。当前有 ${b.waiting} 人候补。获得资格后须在 5 分钟内且在截单前确认。`,
     `Sold out. ${b.waiting} waiting. If you get an offer, confirm within 5 minutes and before orders close.`));
 }
 return shell(localize(b.title),`<p>${dataText(b.storeName)} · ${types[b.category]||t("余餐","Meal")}</p><p class="description">${dataText(b.description)}</p>
 <dl class="details"><dt>${icon("pin")}${t("取餐地点","Location")}</dt><dd>${dataText(b.location)}</dd>
 <dt>${icon("bag")}${t("预订截止","Order by")}</dt><dd>${stamp(b.closeAt)}</dd>
 <dt>${icon("clock")}${t("取餐截止","Pick up by")}</dt><dd>${pickupDeadline(b)}</dd>
 <dt>${icon("bell")}${t("推荐取餐时间","Suggested pickup")}</dt><dd>${stamp(b.pickupStart)}</dd>
 <dt>${icon("info")}${t("过敏原","Allergens")}</dt><dd>${allergenTags(b.allergens)}</dd></dl>
 ${student&&!booked&&!closed&&!block()?`<p>${t("确认付款后即可凭码领取，无需等到推荐时间。","Pick up with your code as soon as you pay, even before the suggested time.")}</p>`:""}
 ${credited&&!booked?`<p class="wallet-success" role="status">${t("充值成功，尚未支付餐费。","Top-up complete. You still need to pay for your meal.")}</p>`:""}
 ${info}
 <div class="dialog-actions">${price(b)}${action}</div>`, `<figure class="dish-photo"><img class="cover" src="${pic(b.category,b.title)}" alt=""><figcaption>${s.data.demo?t("课程演示 · 餐品、图片、价格和库存均为示例","Class demo · Sample meal, photo, price and stock"):t("图片为品类示意，实际餐品以门店为准","Sample photo. Actual meal may vary.")}</figcaption></figure>`);
}
function receipt(b){
 const o=own(b);
 if(!o)return shell(t("申请已提交","Request submitted"),btn(t("查看我的预订","My orders"),"mine","solid full"));
 const status=phase(o,b);
 const meal=`<p>${dataText(b.title)} · ${dataText(b.storeName)}</p>`;
 if(!["WAITING","READY"].includes(status)){
   return shell(phaseNames[status],meal+btn(t("查看订单","View order"),"order","solid full",o.id));
 }
 const waiting=o.status==="WAITING";
 const paid=o.paidCents!=null?`<p class="paid-note">${icon("tick",16)} ${t("已支付","Paid")} ¥${money(o.paidCents)}</p>`:"";
 const ticket=waiting
   ?`<span>${t("当前排位","Waitlist position")}</span><strong>${t(`第 ${esc(o.position)} 位`,`#${esc(o.position)}`)}</strong><p>${t("请关注消息，收到资格后及时确认。","Watch your messages and confirm promptly if you get an offer.")}</p>`
   :`<span>${t("取餐码","Pickup code")}</span><strong>${esc(o.pickupCode)}</strong><p>${t("现在可取餐 · 截止","Pick up now · Collect by")} ${pickupDeadline(b)}<br>${dataText(b.location)}</p>${paid}`;
 return shell(waiting?t("已加入候补","On the waitlist"):t("预订成功","Order confirmed"),`${meal}<div class="ticket">${ticket}</div><div class="row end gap-top">${btn(t("继续浏览","Browse"),"close","ghost")}${btn(t("我的预订","My orders"),"mine","solid")}</div>`);
}
function profile(){
 const u=s.data.user,days=s.data.policy?.windowDays;
 const eligible=t(`当前可正常预订，近 ${days} 天无计入本轮的未取餐记录。`,`You can place orders. No missed pickups count toward your limit in the past ${days} days.`);
 return shell(localize(u.name),`<p>${roleLabel[u.role]} · ${esc(u.username)}</p>${role()==="STUDENT"?(policy()||hint(eligible)):""}<div class="stack">${s.data.demo?btn(t("切换演示账号","Switch demo account"),"switch","soft"):""}${btn(t("退出登录","Sign out"),"logout","ghost")}</div>`);
}
function wallet(b=null,offerId="",credited=false){
 const kinds={TOPUP:t("充值","Top-up"),PAYMENT:t("支付","Payment"),REFUND:t("退款","Refund")};
 const rows=s.data.wallet.map(w=>`<li><div><strong>${kinds[w.type]||esc(w.type)}</strong><small>${w.type==="TOPUP"?"":dataText(w.title)+" · "}${stamp(w.createdAt)}</small></div><b class="${w.amountCents<0?"out":"in"}">${w.amountCents<0?"−":"+"}¥${money(Math.abs(w.amountCents))}</b></li>`).join("");
 const balance=`<div class="balance"><span>${t("当前余额","Available balance")}</span><strong>¥${money(s.data.user.balanceCents)}</strong>${icon("leaf",72)}</div>`;
 const topup=`<p>${t("点击金额即可模拟充值，不会实际扣款。","Select an amount for a demo top-up. No real money is charged.")}</p>
 <div class="advances">${[5,10,20,50,100,200].map(n=>btn("+¥"+n,"topup","soft compact",n*100)).join("")}</div>
 <form class="form inline" id="topup"><input aria-label="${t("自定义充值金额","Custom top-up amount")}" name="amount" type="number" step="0.01" min="1" max="500" required placeholder="${t("自定义金额 ¥1–500","Amount ¥1–500")}"><button class="btn solid">${t("充值","Top up")}</button></form>`;
 const ledger=rows?`<h3 class="ledger-title">${t("收支明细","Transactions")}</h3><ul class="ledger">${rows}</ul>`:"";
 const heading=t("我的钱包","My wallet");
 if(!b)return shell(heading,balance+(s.data.demo?topup:"")+ledger);
 const gap=b.priceCents-s.data.user.balanceCents;
 const back=offerId?btn(t("返回订单","Back"),"order","ghost",offerId):btn(t("返回详情","Back"),"detail","ghost",b.id);
 const amount=Math.max(100,gap);
 const fill=s.data.demo&&gap>0&&amount<=50000?btn(`${t("模拟充值","Demo top-up")} ¥${money(amount)}`,"topup","solid",amount):"";
 const until=offerId?Math.min(ms(own(b).offerUntil),ms(b.closeAt)):ms(b.closeAt);
 const timer=`<b data-until="${until}"></b>`;
 const note=offerId?t(`请在 ${timer} 内确认递补并支付。`,`Confirm and pay within ${timer} to keep your spot.`):
   gap>0?t("补足后会返回餐品详情，请再确认支付。","Once you have enough, you’ll return to the meal to confirm payment."):t("请返回餐品详情确认支付，库存以确认时为准。","Return to the meal to pay. Availability may change.");
 const context=`<section class="wallet-context" id="wallet-context" data-batch-id="${b.id}" data-offer-id="${esc(offerId)}">
 <div><strong>${dataText(b.title)}</strong><span>¥${money(b.priceCents)}</span></div>
 <p role="status">${credited?t("充值成功，","Top-up complete. "):""}<strong>${gap>0?t(`还差 ¥${money(gap)}`,`You need ¥${money(gap)} more`):t("余额已足够","You have enough")}</strong>${t("。",". ")}${!s.data.demo&&gap>0?t("当前环境不支持充值。","Top-ups are unavailable here."):note}</p>
 ${fill&&gap<100?`<p>${t("单次最低充值 ¥1.00。","Minimum top-up is ¥1.00.")}</p>`:""}
 <div>${back}${fill}</div></section>`;
 return shell(heading,balance+context+(s.data.demo&&gap>0?topup:""));
}
function clock(){
 const canAdvance=accounts.some(a=>a[0]===s.data.user?.username);
 const presets=[1,5,20,30,60,1440].map(n=>btn("+"+(n===1440?t("1 天","1 day"):n+t(" 分钟"," min")),"advance","soft compact",n)).join("");
 const controls=canAdvance?`<div class="advances">${presets}</div><form class="form inline" id="advance">
 <input aria-label="${t("自定义推进分钟数","Minutes to advance")}" name="minutes" type="number" step="1" min="1" max="10080" required placeholder="${t("1–10080 分钟","1–10080 min")}"><button class="btn solid">${t("推进时间","Advance")}</button></form>`:btn(t("登录演示账号","Use a demo account"),"switch","soft full");
 return shell(t("演示时钟","Demo clock"),`<div class="ticket"><span>${t("校园当地时间","Campus time")}</span><strong data-clock>${hm(now())}</strong>${md(now())}</div>
 <p>${t("演示环境的时间按正常速度流逝。推进会影响所有用户，可能使候补或取餐资格过期。","The demo clock runs in real time. Advancing it affects everyone and may cause waitlist offers or pickup windows to expire.")}</p>
 ${controls}${role()==="ADMIN"?btn(t("重置示例环境","Reset demo data"),"reset","link danger full"):""}`);
}

export {shell,login,quick,info,details,receipt,profile,clock,wallet};
