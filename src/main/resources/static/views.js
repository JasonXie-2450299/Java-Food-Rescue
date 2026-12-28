import {t,localize,translateEnglish} from "./i18n.js?v=pickup2";
import {icon,esc,types,englishTypes,chineseTypes,pic,money,ms,local,md,hm,stamp,pickupDeadline,hint,empty,label,btn,link,title,metrics,rate,s,now,batch,active,own,refundRate,role,states,price,block,policy,gallery,allergenPicker,allergenTags} from "./helpers.js?v=pickup2";

import {agenda,currentOrders,messageRow,phase,phaseNames} from "./tasks.js?v=pickup2";

const display=value=>esc(localize(value));

function quotaChip(){
 const {canBook,countedNoShows,resumeAt}=s.data.eligibility,{limit,cooldownDays}=s.data.policy;
 const left=Math.max(0,limit-countedNoShows);
 const text=canBook?`${t("未取餐","Missed")} <b>${countedNoShows}/${limit}</b>`:`${t("暂停至","Paused until")} ${md(ms(resumeAt))}`;
 const tip=canBook
   ? t(`本轮未取餐 ${countedNoShows} 次，再有 ${left} 次将暂停预订 ${cooldownDays} 天`,`Missed pickups this round: ${countedNoShows}. After ${left} more, bookings will pause for ${cooldownDays} days.`)
   : t(`预订暂停至 ${stamp(resumeAt)}`,`Bookings paused until ${stamp(resumeAt)}`);
 return `<button class="clock quota${!canBook?" stopped":left===1?" warn":""}" data-action="rules" title="${tip}" aria-label="${tip}">${text}</button>`;
}
function toolbar(){
 const {demo,user,notifications}=s.data,unread=notifications.filter(n=>!n.read).length;
 const pages=role()==="MERCHANT"
   ? [["shop",t("批次管理","Batches")],["publish",t("发布余餐","Publish")],["redeem",t("取餐核销","Pickups")]]
   : role()==="ADMIN"?[["admin",t("运营看板","Dashboard")],["audit",t("事件记录","Events")]]
   : [["market",t("今日余餐","Browse")],["mine",t("我的预订","My orders")]];
 const symbols={market:"meal",mine:"bag",messages:"bell",shop:"shop",publish:"plus",redeem:"scan",admin:"chart",audit:"list"};
 if(role()==="STUDENT")pages.push(["messages",t("消息通知","Inbox")]);
 const nav=pages.map(([key,text])=>`<a href="#${key}" class="${key==="messages"?"nav-messages"+(unread?" unread":""):""}" ${s.page===key||(s.page==="edit"&&key==="shop")?'aria-current="page"':""}>${icon(symbols[key],19)}${text}</a>`).join("")+`<button data-action="rules">${icon("help",19)}${t("取餐指南","Guide")}</button>`;
 const time=demo?`<button class="clock" data-action="clock" title="${t("演示时钟","Demo clock")}" aria-label="${t("演示时钟","Demo clock")}">${icon("clock",16)}<span>${t("演示","Demo")}</span><time data-clock>${hm(now())}</time></button>`:"";
 const fast=demo?`<button class="switch" data-action="switch" title="${t("切换演示账号","Switch demo account")}" aria-label="${t("切换演示账号","Switch demo account")}">${icon("switch",17)}<span>${user?t("切换角色","Switch role"):t("体验账号","Try demo")}</span></button>`:"";
 const bell=role()==="STUDENT"?`<a href="#messages" aria-label="${t("消息通知","Inbox")}" class="bell${unread?" unread":""}">${icon("bell",21)}</a>`:"";
 const purse=role()==="STUDENT"?`<button class="clock wallet" data-action="wallet" title="${t("钱包","Wallet")}" aria-label="${t("钱包","Wallet")}">${icon("wallet",17)}<span>${t("钱包","Wallet")}</span><b>¥${money(user.balanceCents)}</b></button>`:"";
 const quota=role()==="STUDENT"?quotaChip():"";
 const name=localize(user?.name??"");
 const profile=user?`${bell}<button class="profile" data-action="profile" aria-label="${t(`${esc(name)}的账号`,`${esc(name)}’s account`)}"><span class="avatar">${esc(Array.from(name)[0])}</span><span class="name">${esc(name)}</span>${icon("down",15)}</button>`:btn(t('登录<span class="optional"> / 注册</span>','Sign in<span class="optional"> / Sign up</span>'),"login","solid compact");
 return {nav,tools:time+quota+purse+fast+profile};
}
const upcoming=b=>!!b.openAt&&ms(b.openAt)>now();
function boxCard(b){
 const mine=own(b), booked=mine?.status==="CANCELLED"?undefined:mine, ended=booked&&!active(booked);
 const badge=ended?t("已结束","Ended"):booked?phaseNames[phase(booked,b)]:b.available?
   t(`剩余 ${b.available} 份`,`${b.available} left`):
   t("已售完","Sold out")+(b.waiting?t(` · ${b.waiting} 人候补`,` · ${b.waiting} waiting`):"");
 const action=ended?t("历史详情","Past order"):booked?t("查看预订","View order"):block()?t("查看详情","Details"):b.available?t("立即预订","Book now"):t("加入候补","Join waitlist");
 return `<article class="box-card${!b.available&&!booked?" sold":""}">
 <div class="photo"><img src="${pic(b.category,b.title)}" alt="" width="620" height="410"><span class="stock ${ended?"out":booked?"booked":!b.available?"out":b.available<3?"low":""}">${badge}</span></div>
 <div class="copy">
 <div class="dish-heading"><div><h3><button data-action="detail" data-id="${b.id}">${display(b.title)}</button></h3>
 <p class="store">${icon("shop",16)}${display(b.storeName)}</p></div>${price(b)}</div>
 ${allergenTags(b.allergens,true)}
 <div class="card-bottom"><div class="pickup-time"><span>${icon("clock",14)}${t("取餐截止","Pick up by")}</span><b>${pickupDeadline(b)}</b></div>${btn(action+icon("arrow",16),ended?"past":booked?"order":"choose",b.available&&!booked&&!block()?"solid compact":"soft compact",booked&&!ended?booked.id:b.id)}</div>
 </div></article>`;
}
// Search both names so a language change never hides a matching listing.
const searchText=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const openListings=()=>s.data.batches.filter(b=>ms(b.closeAt)>now()&&!b.withdrawnAt&&!upcoming(b));
function choices(all=openListings()){
 const query=searchText(s.q.trim());
 const matches=b=>[b.title,b.storeName,b.location,b.description,chineseTypes[b.category],englishTypes[b.category]]
   .some(v=>searchText(v).includes(query)||searchText(translateEnglish(v)).includes(query));
 const list=all.filter(b=>(!s.storeId||String(b.storeId)===s.storeId)&&(s.category==="all"||b.category===s.category)&&(!s.fast||b.available>0)&&(!query||matches(b)));
 if(s.order==="price")list.sort((x,y)=>x.priceCents-y.priceCents);
 if(s.order==="close")list.sort((x,y)=>ms(x.closeAt)-ms(y.closeAt));
 if(s.order==="pickup")list.sort((x,y)=>ms(x.pickupEnd)-ms(y.pickupEnd));
 const filtered=!!(s.q||s.storeId||s.category!=="all"||s.fast||s.order!=="default");
 return {n:list.length,canReset:filtered&&list.length>0,content:list.length?`<div class="products">${list.map(boxCard).join("")}</div>`:
 all.length?empty(t("没有符合条件的余餐","No matching meals"),t("换个关键词，或清除筛选后再试。","Try a different search or clear your filters."),btn(t("清除筛选","Clear filters"),"clear","soft")):empty(t("当前没有开放预订的余餐","No meals available yet"),t("新批次发布后会出现在这里。","Check back when new meals are listed."),btn(t("刷新列表","Refresh"),"reload","soft"))};
}
function market(){
 const all=openListings();
 const stores=new Map(all.map(b=>[String(b.storeId),b.storeName]));
 if(s.storeId&&!stores.has(s.storeId))s.storeId="";
 const {n,content,canReset}=choices(all);
 const banner=agenda()||`<section class="hero"><div class="hero-text"><p class="date">${icon("calendar",17)}${md(now())} · ${t(["周日","周一","周二","周三","周四","周五","周六"],["Sun","Mon","Tue","Wed","Thu","Fri","Sat"])[new Date(now()+28800000).getUTCDay()]}</p>
 <h1>${t("趁新鲜，","Eat well. ")}<span>${t("别浪费","Waste less.")}<svg class="brush" aria-hidden="true" viewBox="0 0 170 14" fill="currentColor"><path d="M2 10Q77 -4 164 4Q171 6 166 7Q84 4 5 14Q0 13 2 10"/></svg></span><svg class="rays" aria-hidden="true" viewBox="0 0 38 40" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="4"><path d="m5 16 6-13m3 20 17-12M19 31l14-1"/></svg></h1>
 <p class="tagline">${s.data.demo?t("同济大学嘉定校区","Tongji · Jiading Campus"):t("预订校园当日余餐，","Save a meal. ")}<span>${s.data.demo?t(" · 余餐预订演示"," · Demo menu"):t("线上支付，到店领取。","Pay online, pick up on campus.")}</span></p>
 </div><img src="./assets/banner.webp" fetchpriority="high" alt="" width="1921" height="819"></section>`;
 return `${banner}${policy()}
 <div class="market-controls"><div class="market-title"><h2>${t("今日余餐","Today’s deals")}<span id="total" aria-live="polite">${n}</span></h2>
 <button type="button" id="clearFilters" data-action="clear" aria-label="${t("清除筛选","Clear filters")}" ${canReset?"":"hidden"}>${icon("reset",15)}${t("重置","Reset")}</button></div><div class="filters">
 <label class="search">${icon("search",17)}<input type="search" id="search" placeholder="${t("搜索餐品、店铺或地点","Find a meal")}" aria-label="${t("搜索餐品、店铺或地点","Search food, shop or location")}" value="${esc(s.q)}" aria-keyshortcuts="/"><kbd aria-hidden="true">/</kbd></label>
 <label class="sort store-filter">${icon("shop",16)}<select id="storeFilter" aria-label="${t("筛选门店","Filter by shop")}">
 <option value="">${t("全部门店","All shops")}</option>${[...stores].map(([id,name])=>`<option value="${esc(id)}" ${s.storeId===id?"selected":""}>${display(name)}</option>`).join("")}</select>${icon("down",16)}</label>
 <label class="sort">${icon("sort",16)}<select aria-label="${t("排序","Sort")}" id="sort">${[["default",t("默认排序","Default")],["price",t("价格从低到高","Lowest price")],["close",t("即将截止","Closing soon")],["pickup",t("取餐截止","Pick up by")]].map(([k,v])=>`<option value="${k}" ${s.order===k?"selected":""}>${v}</option>`).join("")}</select>${icon("down",16)}</label>
 </div>
 <div class="tabs categories" role="group" aria-label="${t("餐品分类","Categories")}">${Object.entries({all:t("全部","All"),...types}).map(([k,v])=>`<button data-action="cat" data-id="${k}" aria-pressed="${s.category===k}">${icon(k,17)}${v}</button>`).join("")}</div>
 <label class="only"><input type="checkbox" id="available" ${s.fast?"checked":""}>${t("仅看有余量","In stock")}</label></div>
 <div id="results">${content}</div>`;
}
function bookingRow(o){
 const b=batch(o.batchId);if(!b)return "";
 const status=phase(o,b),ready=status==="READY",offered=status==="OFFERED";
 const detail=status==="SETTLING"?`<span class="muted">${t("时限已过，正在同步结果","Time’s up. Updating status…")}</span>`:
 ready?`<button type="button" class="pickup" data-action="ticket" data-id="${o.id}"><span>${icon("scan",16)} ${t("放大取餐码","Show pickup code")}</span><strong>${esc(o.pickupCode)}</strong></button>`:
 offered?`<div class="countdown">${t("请在","Confirm within")} <b data-until="${ms(o.offerUntil)}">--:--</b>${t(" 内确认","")}</div>`:
 o.status==="WAITING"?`<strong class="position">${t(`当前排在第 ${esc(o.position)} 位`,`Waitlist position #${esc(o.position)}`)}</strong>`:
 o.reason?`<p class="muted">${display(o.reason)}</p>`:"";
 const paymentAction=s.data.user.balanceCents<b.priceCents
   ? btn(s.data.demo?t("余额不足，去充值","Top up to pay"):t("查看钱包","View wallet"),"offerWallet","solid compact",o.id)
   : btn(t("确认并支付","Confirm & pay"),"confirm","solid compact",o.id);
 const cancel=active(o)&&status!=="SETTLING"&&ms(ready?o.cancelUntil:b.closeAt)>now()?btn(ready?t("取消预订","Cancel order"):offered?t("放弃资格","Decline"):t("退出候补","Leave waitlist"),"cancel","ghost compact cancel-order",o.id):"";
 const timeNote=ready?`<span class="deadline live">${t("取餐剩余","Time left")} <b data-until="${ms(b.pickupEnd)}"></b></span>`:"";
 const refund=ready&&cancel&&o.paidCents!=null?refundNote(o,b):"";
 return `<article class="line-card" id="record-${b.id}" tabindex="-1">
 <img class="thumb" src="${pic(b.category,b.title)}" alt="">
 <div class="line-info"><div class="row">${label(phaseNames[status],active(o)?offered?"orange":"green":"")}<span class="muted">${display(b.storeName)}</span></div>
 <h3><button data-action="detail" data-id="${b.id}">${display(b.title)} ${icon("arrow",15)}</button></h3>
 <p class="sub">${icon("clock",16)}${t("取餐截止","Pick up by")} ${pickupDeadline(b)}</p>
 <p class="sub">${icon("pin",16)}${display(b.location)}</p>
 <p class="sub">${t("订单","Order")} #${o.id} · ${payment(o,b)}</p>${refund?`<p class="sub">${refund}</p>`:""}</div>
 <div class="line-right">${detail}${timeNote}<div class="row">${cancel}${offered&&!block()?paymentAction:""}</div></div></article>`;
}
function refundNote(o,b){
 const rate=refundRate(b);
 if(rate===100)return t(`${stamp(b.closeAt)} 前取消全额退款`,`Full refund if canceled before ${stamp(b.closeAt)}`);
 if(rate===50){
   const until=stamp(Math.min(ms(o.cancelUntil),ms(b.pickupStart)));
   return t(`${until} 前取消退款 50%`,`50% refund if canceled before ${until}`);
 }
 return t("现在取消不退款","No refund if canceled now");
}
function payment(o,b){
 if(o.paidCents!=null)return `${t("已支付","Paid")} ¥${money(o.paidCents)}${o.refundedCents==null?"":o.refundedCents?` · ${t("已退款","Refunded")} ¥${money(o.refundedCents)}`:t(" · 未退款"," · No refund")}`;
 if(o.status==="WAITING"||o.status==="OFFERED")return t(`确认后支付 ¥${money(b.priceCents)}`,`Pay ¥${money(b.priceCents)} on confirmation`);
 return o.status==="CANCELLED"||o.status==="EXPIRED"?t("未支付","Unpaid"):t(`到店支付 ¥${money(b.priceCents)}`,`Pay ¥${money(b.priceCents)} at pickup`);
}
function mine(){
 const current=currentOrders().map(task=>task.o),past=s.data.bookings.filter(o=>!active(o));
 const view=s.history?past:current;
 return title(t("我的预订","My orders"),t("确认后即可取餐，请在截止前向店员出示取餐码。","Collect as soon as your order is confirmed. Show your code before the pickup deadline."),link(t("浏览余餐","Browse meals"),"market","soft"))+policy()+
 `<div class="tabs gap">${btn(`${t("进行中","Active")} ${current.length}`,"current",!s.history?"chosen":"")}${btn(`${t("历史记录","History")} ${past.length}`,"history",s.history?"chosen":"")}</div>`+
 (view.length?view.map(bookingRow).join(""):empty(s.history?t("暂无历史订单","No past orders"):t("暂无进行中的预订","No active orders"),t("预订、候补和取餐进度都能在这里查看。","Your bookings, waitlist positions and pickups will appear here."),link(t("去看看余餐","Browse meals"),"market","solid")));
}
function messages(){
 const notices=s.data.notifications;
 const unread=notices.filter(n=>!n.read).length;
 const updates=t("预订进度与取餐提醒","Order updates and pickup reminders");
 return title(t("消息通知","Inbox"),unread?`${unread} ${t("条未读","unread")} · ${updates}`:updates,unread?btn(t("全部标记已读","Mark all as read"),"read","soft"):"")+
   (notices.length?`<div class="panel inset">${notices.map(messageRow).join("")}</div>`:empty(t("暂无消息","No messages yet")));
}
function earnings(){
 const day=v=>local(v).slice(0,10);
 const inRange=x=>s.range==="all"||(s.range==="today"?day(x.at)===day(now()):ms(x.at)>now()-30*86400000);
 const pending=s.data.sales.filter(x=>x.type==="RESERVED");
 const rows=s.data.sales.filter(x=>x.type!=="RESERVED"&&inRange(x));
 const of=type=>rows.filter(x=>x.type===type),sum=list=>list.reduce((a,x)=>a+x.cents,0);
 const collected=of("PICKED_UP"),late=of("CANCELLED"),missed=of("NO_SHOW"),refunds=of("REFUND");
 const net=money(sum(collected)+sum(late)+sum(missed));
 const ranges=[["today",t("今日","Today")],["month",t("近 30 天","Last 30 days")],["all",t("全部","All time")]];
 const period=ranges.find(([key])=>key===s.range)[1];
 const tabs=ranges.map(([key,text])=>btn(text,"range",s.range===key?"chosen":"",key)).join("");
 return `<button type="button" id="salesToggle" data-action="sales" aria-controls="salesDetails" aria-expanded="${s.salesOpen}">
   <span>${icon("wallet",18)}${t(`${period}实收`,`Net · ${period}`)} <b>¥${net}</b></span><span>${t("收支明细","Details")} ${icon("down",17)}</span>
 </button><div id="salesDetails"><div class="tabs">${tabs}</div>`+
 metrics([[t("实收金额","Net sales"),"¥"+net],[t("退款金额","Refunded"),"¥"+money(sum(refunds))],[t("退款笔数","Refunds"),refunds.length,t("笔","")]])+
 `<p class="muted breakdown">${t("实收构成：已取餐","Pickups")} ¥${money(sum(collected))} · ${t("取消未全额退款","Retained on cancellation")} ¥${money(sum(late))} · ${t("未取餐","No-shows")} ¥${money(sum(missed))}</p>
 <div class="panel pending"><span>${t("待取餐金额","Pending sales")}</span><b>¥${money(sum(pending))}</b><small>${t(`${pending.length} 份，取餐或结束后计入实收`,`${pending.length} pending. Revenue counts after pickup or expiry.`)}</small></div></div>`;
}
function shop(){
 const list=s.data.batches,tot=k=>list.reduce((a,b)=>a+b[k],0);
 const published=list.reduce((a,b)=>a+(b.withdrawnAt?b.pickedUp:b.capacity),0);
 const rank=b=>b.withdrawnAt||ms(b.pickupEnd)<=now()?3:ms(b.closeAt)<=now()?2:upcoming(b)?1:0;
 const visible=list.filter(b=>!b.hidden&&(s.shopAll||(s.ended?ms(b.pickupEnd)<=now():rank(b)<3)))
  .sort((x,y)=>rank(x)-rank(y)||(rank(x)<3?ms(x.closeAt)-ms(y.closeAt):ms(y.pickupEnd)-ms(x.pickupEnd)));
 const removable=b=>!!b.withdrawnAt||ms(b.pickupEnd)<=now();
 const choices=visible.filter(removable).map(b=>b.id);
 for(const id of s.picked)if(!choices.includes(id))s.picked.delete(id);
 const bulk=!s.selecting?btn(t("选择","Select"),"select","ghost compact"):
  `<span class="muted">${choices.length?t("只能选择已结束或已下架的餐品","Select ended or withdrawn batches only."):t("当前列表没有可删除的餐品","No batches to delete.")}</span>${choices.length?btn(s.picked.size===choices.length?t("全不选","Deselect all"):t("全选","Select all"),"pickAll","ghost compact"):""}${s.picked.size?btn(t(`删除所选（${s.picked.size}）`,`Delete (${s.picked.size})`),"removePicked","ghost compact remove"):""}${btn(t("完成","Done"),"select","ghost compact")}`;
 return title(localize(s.data.user.storeName)||t("批次管理","Batches"),t("查看本店余餐与取餐进度","Manage your meals and track pickups."),link(icon("scan")+t("核销取餐","Verify pickup"),"redeem","ghost")+link(icon("plus")+t("发布余餐","Publish"),"publish","solid"))+
 earnings()+
metrics([[t("累计发布","Listed"),published,t("份","")],[t("待核销","Due"),tot("reserved"),t("份","")],[t("候补中","Waiting"),tot("waiting"),t("人","")],[t("已领取","Picked up"),tot("pickedUp"),t("份","")]])+
 `<div class="list-tools"><div class="tabs gap">${btn(t("全部批次","All"),"shopAll",s.shopAll?"chosen":"")}${btn(t("进行中","Active"),"shopOpen",!s.shopAll&&!s.ended?"chosen":"")}${btn(t("已结束","Ended"),"shopEnded",!s.shopAll&&s.ended?"chosen":"")}</div><div class="bulk">${bulk}</div></div>`+
 (visible.length?visible.map(b=>`<article class="line-card shop-card ${ms(b.pickupEnd)<=now()?"ended":b.withdrawnAt?"withdrawn":ms(b.closeAt)<=now()?"closed":upcoming(b)?"upcoming":"open"}">${s.selecting&&removable(b)?`<input type="checkbox" class="pick" data-pick="${b.id}" aria-label="${t("选择","Select")} ${display(b.title)}" ${s.picked.has(b.id)?"checked":""}>`:""}<img class="thumb" src="${pic(b.category,b.title)}" alt="">
 <div class="line-info"><div class="row">${ms(b.pickupEnd)<=now()?label(t("已结束","Ended")):b.withdrawnAt?label(t("已下架","Withdrawn"),"amber"):ms(b.closeAt)<=now()?label(t("已截单","Closed"),"blue"):upcoming(b)?label(t("未开售","Scheduled"),"purple"):label(t("开放预订","Open"),"green")}<span class="muted">¥${money(b.priceCents)} · ${t(`共 ${b.capacity} 份`,`${b.capacity} total`)}</span></div><h3><button data-action="detail" data-id="${b.id}">${display(b.title)} ${icon("arrow",15)}</button></h3>${upcoming(b)?`<p class="sub">${t("开售","Opens")} ${stamp(b.openAt)}</p>`:""}<p class="sub">${t("预订截止","Orders close")} ${stamp(b.closeAt)}</p><p class="sub">${t("取餐截止","Pickup ends")} ${pickupDeadline(b)}</p>${s.selecting?"":`<div class="row gap-top">${rank(b)<2||(b.withdrawnAt&&!b.relisted&&ms(b.pickupEnd)>now())?btn(t("编辑","Edit"),"edit","ghost compact",b.id):""}${ms(b.pickupEnd)<=now()?btn(t("再次上架","Relist"),"edit","ghost compact",b.id):""}${rank(b)<3?btn(t("下架","Withdraw"),"withdraw","ghost compact withdraw",b.id):btn(t("删除","Delete"),"remove","ghost compact remove",b.id)}</div>`}</div>
 <div class="numbers">${[[t("可订","Left"),b.available],[t("候补","Waitlist"),b.waiting],[t("待确认","Offers"),b.offered],[t("已订","Booked"),b.reserved],[t("领取","Picked up"),b.pickedUp],[t("未取","Missed"),b.noShow]].map(([k,v])=>`<div><b>${v}</b>${k}</div>`).join("")}</div>
 </article>`).join(""):empty(t("暂无批次","No batches yet"),t("发布后即可接受学生预订。","Publish a batch to start taking orders."),link(t("发布余餐","Publish"),"publish","solid")));
}
function batchForm(b){
 const ended=!!b&&ms(b.pickupEnd)<=now(),relist=ended||!!b?.withdrawnAt;
 const locked=!!b&&!relist&&b.reserved+b.offered+b.waiting+b.pickedUp>0,off=locked?"disabled":"";
 const value=v=>b?`value="${esc(v)}"`:"";
 const field=(name,label,offset)=>`<label>${label}<input name="${name}" required type="datetime-local" value="${local(b&&!ended?b[name]:now()+offset*60000)}" ${off}></label>`;
 return `<div class="head-row">`+(b?`<button type="button" class="btn back-arrow" data-action="back" title="${t("返回批次列表","Back to batches")}" aria-label="${t("返回批次列表","Back to batches")}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg></button>`:"")+title(ended?t("再次上架","Relist batch"):relist?t("编辑并重新上架","Edit and relist"):b?t("编辑批次","Edit batch"):t("发布余餐","Publish a batch"),localize(s.data.user.storeName) + t(" · 所有时间均为北京时间"," · All times in Beijing time (UTC+8)"))+`</div>`+
 `<form id="${relist?"relist":b?"edit":"publish"}" class="panel publish form">
 ${locked?hint(t("已有学生预订或候补，只能修改餐品介绍或增加份数。","Orders or waitlist entries already exist. You can only edit the description or add portions.")):""}
 <h2>${t("餐品信息","Meal details")}</h2><label>${t("批次名称","Batch name")}<input name="title" required maxlength="50" placeholder="${t("例如 晚间面包盲盒","e.g. Bakery Surprise Box")}" ${value(b?.title)} ${off}></label>
 <fieldset><legend>${t("餐品分类","Category")}</legend>${gallery(b?.category,locked)}</fieldset>
 <label>${t("餐品介绍","Description")}<textarea name="description" required maxlength="300" rows="3" placeholder="${t("介绍品类、份量和取餐注意事项","Describe the food, portion size and pickup instructions.")}">${b?esc(b.description):""}</textarea></label>
 ${allergenPicker(b?.allergens,locked)}
 <h2>${t("数量与价格","Quantity and pricing")}</h2>
 <div class="columns"><label>${t("发布份数","Portions")}<input type="number" name="capacity" min="${locked?b.capacity:1}" max="300" required placeholder="1–300" ${value(b&&(relist&&!ended?Math.max(1,b.capacity-b.pickedUp):b.capacity))}></label><label>${t("原价（元）","Original price (¥)")}<input type="number" name="original" min=".01" step=".01" max="10000" required ${value(b&&b.originalPriceCents/100)} ${off}></label>
 <label>${t("余餐价（元）","Sale price (¥)")}<input type="number" name="price" min=".01" step=".01" max="10000" required ${value(b&&b.priceCents/100)} ${off}></label></div>
 <h2>${t("预订与取餐时间","Booking and pickup times")}</h2>
 <label>${t("开始预订（留空则立即开售）","Booking opens (leave blank to open now)")}<input name="openAt" type="datetime-local" value="${b?.openAt&&!ended?local(b.openAt):""}" ${off}></label>
 <div class="columns">${field("closeAt",t("预订截止","Booking closes"),20)}${field("pickupStart",t("推荐取餐时间","Suggested pickup"),30)}${field("pickupEnd",t("取餐截止","Pickup ends"),60)}</div>
 <p class="muted">${t("学生确认预订后即可取餐。推荐时间用于发送取餐提醒，届时起取消不退款。","Students can collect immediately after confirmation. At the suggested time, we send pickup reminders and refunds stop.")}</p>
 <div class="row end">${b?btn(t("返回批次","Back to batches"),"back","ghost"):link(t("返回批次","Back to batches"),"shop","ghost")}<button class="btn solid">${relist?t("确认上架","Relist"):b?t("保存修改","Save changes"):t("确认发布","Publish")}</button></div></form>`;
}
function publish(){return batchForm()}
function edit(){
 const b=batch(s.editId);
 return b&&!b.hidden&&(ms(b.pickupEnd)<=now()||!b.relisted&&ms(b.withdrawnAt?b.pickupEnd:b.closeAt)>now())?batchForm(b):empty(t("该批次无法编辑","Editing unavailable"),t("只有开放预订、已下架或已结束的批次可以编辑。","You can edit open, withdrawn or ended batches."),link(t("返回批次","Back to batches"),"shop","solid"));
}
function redeem(){
 return title(t("取餐核销","Pickup verification"),localize(s.data.user.storeName))+`<div class="panel redeem"><div class="seal">${icon("scan",32)}</div><h2>${t("核对到店取餐码","Check pickup code")}</h2><p>${t("订单确认后即可核销，取餐截止后失效。已在线支付的订单无需另行收款。","Verify a confirmed order anytime before its pickup deadline. Do not charge again for online payments.")}</p><form class="form" id="redeem"><input aria-label="${t("8 位取餐码","8-digit pickup code")}" name="pickupCode" autocomplete="off" inputmode="numeric" placeholder="${t("8 位取餐码","8-digit pickup code")}" required pattern="[0-9]{8}" minlength="8" maxlength="8"><button class="btn solid">${t("确认核销","Confirm pickup")}</button></form><div id="redeem-result" aria-live="polite"></div></div>`;
}
function admin(){
 const a=s.data.stats;
 if(!a)return empty(t("暂无统计数据","No data yet"));
 const columns=[
   ["published",t("发布","Listed")],["pickedUp",t("领取","Picked up")],
   ["waitlistPickups",t("候补领取","Waitlist")],["noShows",t("未取","Missed")]
 ];
 const storeRows=a.stores.map(b=>{
   const percent=rate(b.pickedUp,b.published);
   return `<tr><td>${display(b.storeName)}</td>
     ${columns.map(([key,name])=>`<td data-label="${name}">${b[key]}</td>`).join("")}
     <td><div class="meter"><span class="meter-title">${t("领取率","Pickup rate")}</span><span><i style="width:${percent||0}"></i></span>${percent}</div></td></tr>`;
 }).join("");
 return title(t("运营看板","Dashboard"),t("全部门店 · 累计履约情况","All shops · All-time totals"),link(t("查看事件 ","View events ")+icon("arrow",16),"audit","ghost"))+
 metrics([[t("累计发布","Listed"),a.published,t("份","")],[t("实际领取","Picked up"),a.pickedUp,t("份","")],[t("候补领取","Waitlist pickups"),a.waitlistPickups,t("份","")],[t("逾期未取","No-shows"),a.noShows,t("份","")]])+
 `<div class="panel store-stats"><h2>${t("门店领取情况","Pickups by shop")}</h2>
 <p class="muted">${t("领取率按实际核销份数除以累计发布份数计算，包含仍在预订中的批次。","Pickup rate is the share of all listed portions picked up, including batches still open for booking.")}</p>
 <div class="table-wrap"><table><thead><tr><th>${t("门店","Shop")}</th>${columns.map(([,name])=>`<th>${name}</th>`).join("")}<th>${t("领取率","Pickup rate")}</th></tr></thead><tbody>${storeRows}</tbody></table></div></div>`+
 `<div class="panel gap-top"><h2>${t("最近事件","Recent events")}</h2>${eventRows(s.data.events.slice(0,5))}</div>`;
}
function eventName(type){
 if(type==="TOPUP")return t("钱包充值","Top-up");
 if(type==="PICKUP_REMINDER")return t("取餐提醒","Pickup reminder");
 if(type==="REFUND")return t("退款到账","Refund");
 return states[type]||type;
}
function eventRows(rows){
 return rows.length?`<div class="event-list">${rows.map(e=>`<article><time>${stamp(e.createdAt)}</time><div>${label(eventName(e.type),"green")}</div><div><p>${display(e.detail)}</p><small>${e.batchId?t("批次 #","Batch #")+e.batchId+" ":""}${e.bookingId?t("预订 #","Order #")+e.bookingId:""}</small></div></article>`).join("")}</div>`:empty(t("没有相应的事件","No matching events"));
}
function audit(){
 const list=s.eventFilter?s.data.events.filter(e=>e.type===s.eventFilter):s.data.events;
 return title(t("事件记录","Events"),t("按事件类型筛选预订与履约记录","Filter booking and pickup events by type."),`<label class="sort">${icon("sort",16)}<select id="eventFilter" aria-label="${t("事件类型","Event type")}"><option value="">${t("全部类型","All types")}</option>${Array.from(new Set(s.data.events.map(e=>e.type))).map(k=>`<option value="${esc(k)}" ${k===s.eventFilter?"selected":""}>${esc(eventName(k))}</option>`).join("")}</select>${icon("down",16)}</label>`)+`<div class="panel">${eventRows(list)}</div>`;
}
const views={market,mine,messages,shop,publish,edit,redeem,admin,audit};

export {toolbar,views,choices};
