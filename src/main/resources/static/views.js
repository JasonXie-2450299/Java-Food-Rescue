import {icon,esc,types,roleLabel,accounts,pic,money,ms,local,md,hm,stamp,today,slot,hint,empty,label,btn,link,title,metrics,rate,s,now,batch,active,own,refundRate,role,home,states,price,block,policy,gallery,allergenPicker,allergenTags} from "./helpers.js?v=market4";

import {agenda,currentOrders,messageRow,phase,phaseNames} from "./tasks.js?v=market4";

function quotaChip(){
 const {canBook,countedNoShows,resumeAt}=s.data.eligibility,{limit,cooldownDays}=s.data.policy;
 const left=Math.max(0,limit-countedNoShows);
 const text=canBook?`未取餐 <b>${countedNoShows}/${limit}</b>`:`暂停至 ${md(ms(resumeAt))}`;
 const tip=canBook?`本轮未取餐 ${countedNoShows} 次，再有 ${left} 次将暂停预订 ${cooldownDays} 天`:`预订暂停至 ${stamp(resumeAt)}`;
 return `<button class="clock quota${!canBook?" stopped":left===1?" warn":""}" data-action="rules" title="${tip}" aria-label="${tip}">${text}</button>`;
}
function toolbar(){
 const {demo,user,notifications}=s.data,unread=notifications.filter(n=>!n.read).length;
 const pages=role()==="MERCHANT"?[["shop","批次管理"],["publish","发布余餐"],["redeem","取餐核销"]]:role()==="ADMIN"?[["admin","运营看板"],["audit","事件记录"]]:[["market","今日余餐"],["mine","我的预订"]];
 const symbols={market:"meal",mine:"bag",messages:"bell",shop:"shop",publish:"plus",redeem:"scan",admin:"chart",audit:"list"};
 if(role()==="STUDENT")pages.push(["messages","消息通知"]);
 const nav=pages.map(([key,text])=>`<a href="#${key}" class="${key==="messages"?"nav-messages"+(unread?" unread":""):""}" ${s.page===key||(s.page==="edit"&&key==="shop")?'aria-current="page"':""}>${icon(symbols[key],19)}${text}</a>`).join("")+`<button data-action="rules">${icon("help",19)}取餐指南</button>`;
 const time=demo?`<button class="clock" data-action="clock" title="演示时钟" aria-label="演示时钟">${icon("clock",16)}<span>演示</span><time data-clock>${hm(now())}</time></button>`:"";
 const fast=demo?`<button class="switch" data-action="switch" title="切换演示账号" aria-label="切换演示账号">${icon("switch",17)}<span>${user?"切换角色":"体验账号"}</span></button>`:"";
 const bell=role()==="STUDENT"?`<a href="#messages" aria-label="消息通知" class="bell${unread?" unread":""}">${icon("bell",21)}</a>`:"";
 const purse=role()==="STUDENT"?`<button class="clock wallet" data-action="wallet" title="钱包" aria-label="钱包">${icon("wallet",17)}<span>钱包</span><b>¥${money(user.balanceCents)}</b></button>`:"";
 const quota=role()==="STUDENT"?quotaChip():"";
 const profile=user?`${bell}<button class="profile" data-action="profile" aria-label="${esc(user.name)}的账号"><span class="avatar">${esc(Array.from(user.name)[0])}</span><span class="name">${esc(user.name)}</span>${icon("down",15)}</button>`:btn('登录<span class="optional"> / 注册</span>',"login","solid compact");
 return {nav,tools:time+quota+purse+fast+profile};
}
const upcoming=b=>!!b.openAt&&ms(b.openAt)>now();
function boxCard(b){
 const mine=own(b), booked=mine?.status==="CANCELLED"?undefined:mine, ended=booked&&!active(booked);
 const badge=ended?"已结束":booked?states[booked.status]:b.available?`剩余 ${b.available} 份`:`已售完${b.waiting?" · "+b.waiting+" 人候补":""}`;
 const action=ended?"历史详情":booked?"查看预订":block()?"查看详情":b.available?"立即预订":"加入候补";
 return `<article class="box-card${!b.available&&!booked?" sold":""}">
 <div class="photo"><img src="${pic(b.category)}" alt="" width="620" height="410"><span class="stock ${ended?"out":booked?"booked":!b.available?"out":b.available<3?"low":""}">${badge}</span></div>
 <div class="copy">
 <div class="dish-heading"><div><h3><button data-action="detail" data-id="${b.id}">${esc(b.title)}</button></h3>
 <p class="store">${icon("shop",16)}${esc(b.storeName)}</p></div>${price(b)}</div>
 ${allergenTags(b.allergens,true)}
 <div class="card-bottom"><div class="pickup-time"><span>${icon("clock",14)}取餐时段</span><b>${slot(b,now())}</b></div>${btn(action+icon("arrow",16),ended?"past":booked?"order":"choose",b.available&&!booked&&!block()?"solid compact":"soft compact",booked&&!ended?booked.id:b.id)}</div>
 </div></article>`;
}
function choices(){
 const all=s.data.batches.filter(b=>ms(b.closeAt)>now()&&!b.withdrawnAt&&!upcoming(b));
 const list=all.filter(b=>(s.category==="all"||b.category===s.category)&&(!s.fast||b.available>0)&&[b.title,b.storeName,b.location,b.description,types[b.category]].some(v=>String(v).toLowerCase().includes(s.q.trim().toLowerCase())));
 if(s.order==="price")list.sort((x,y)=>x.priceCents-y.priceCents);
 if(s.order==="close")list.sort((x,y)=>ms(x.closeAt)-ms(y.closeAt));
 if(s.order==="pickup")list.sort((x,y)=>ms(x.pickupStart)-ms(y.pickupStart));
 const filtered=!!(s.q||s.category!=="all"||s.fast||s.order!=="default");
 return {n:list.length,canReset:filtered&&list.length>0,content:list.length?`<div class="products">${list.map(boxCard).join("")}</div>`:
 all.length?empty("没有符合条件的余餐","换个关键词，或清除筛选后再试。",btn("清除筛选","clear","soft")):empty("当前没有开放预订的余餐","新批次发布后会出现在这里。",btn("刷新列表","reload","soft"))};
}
function market(){
 const {n,content,canReset}=choices();
 const banner=agenda()||`<section class="hero"><div class="hero-text"><p class="date">${icon("calendar",17)}${md(now())} · ${["周日","周一","周二","周三","周四","周五","周六"][new Date(now()+28800000).getUTCDay()]}</p>
 <h1>趁新鲜，<span>别浪费<svg class="brush" aria-hidden="true" viewBox="0 0 170 14" fill="currentColor"><path d="M2 10Q77 -4 164 4Q171 6 166 7Q84 4 5 14Q0 13 2 10"/></svg></span><svg class="rays" aria-hidden="true" viewBox="0 0 38 40" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="4"><path d="m5 16 6-13m3 20 17-12M19 31l14-1"/></svg></h1>
 <p class="tagline">预订校园当日余餐，<span>线上支付，到店领取。</span></p>
 </div><img src="/assets/banner.webp" fetchpriority="high" alt="" width="1921" height="819"></section>`;
 return `${banner}${policy()}
 <div class="market-controls"><div class="market-title"><h2>今日余餐<span id="total" aria-live="polite">${n}</span></h2>
 <button type="button" id="clearFilters" data-action="clear" aria-label="清除筛选" ${canReset?"":"hidden"}>${icon("reset",15)}重置</button></div><div class="filters">
 <label class="search">${icon("search",17)}<input type="search" id="search" placeholder="搜索餐品、店铺或地点" aria-label="搜索餐品、店铺或地点" value="${esc(s.q)}" aria-keyshortcuts="/"><kbd aria-hidden="true">/</kbd></label>
 <label class="sort">${icon("sort",16)}<select aria-label="排序" id="sort">${[["default","默认排序"],["price","价格从低到高"],["close","即将截止"],["pickup","最早取餐"]].map(([k,v])=>`<option value="${k}" ${s.order===k?"selected":""}>${v}</option>`).join("")}</select>${icon("down",16)}</label>
 </div>
 <div class="tabs categories" role="group" aria-label="餐品分类">${Object.entries({all:"全部",...types}).map(([k,v])=>`<button data-action="cat" data-id="${k}" aria-pressed="${s.category===k}">${icon(k,17)}${v}</button>`).join("")}</div>
 <label class="only"><input type="checkbox" id="available" ${s.fast?"checked":""}>仅看有余量</label></div>
 <div id="results">${content}</div>`;
}
function bookingRow(o){
 const b=batch(o.batchId);if(!b)return "";
 const status=phase(o,b),ready=status==="READY",reserved=ready||status==="RESERVED",offered=status==="OFFERED";
 const detail=status==="SETTLING"?`<span class="muted">时限已过，正在同步结果</span>`:
 reserved?`<button type="button" class="pickup" data-action="ticket" data-id="${o.id}"><span>${icon("scan",16)} 放大取餐码</span><strong>${esc(o.pickupCode)}</strong></button>`:
 offered?`<div class="countdown">请在 <b data-until="${ms(o.offerUntil)}">--:--</b> 内确认</div>`:
 o.status==="WAITING"?`<strong class="position">当前排在第 ${esc(o.position)} 位</strong>`:
 o.reason?`<p class="muted">${esc(o.reason)}</p>`:"";
 const paymentAction=s.data.user.balanceCents<b.priceCents
   ? btn(s.data.demo?"余额不足，去充值":"查看钱包","offerWallet","solid compact",o.id)
   : btn("确认并支付","confirm","solid compact",o.id);
 const cancel=active(o)&&ms(reserved||ready?o.cancelUntil:b.closeAt)>now()&&status!=="SETTLING"?btn(reserved?"取消预订":offered?"放弃资格":"退出候补","cancel","ghost compact cancel-order",o.id):"";
 const timeNote=ready?`<span class="deadline live">取餐剩余 <b data-until="${ms(b.pickupEnd)}"></b></span>`:
   reserved?`<span class="deadline">${!cancel?"请按时领取":refundRate(b)===100?stamp(b.closeAt)+" 前取消全额退款":refundRate(b)===50?stamp(b.pickupStart)+" 前取消退款 50%":"现在取消不退款"}</span>`:"";
 return `<article class="line-card" id="record-${b.id}" tabindex="-1">
 <img class="thumb" src="${pic(b.category)}" alt="">
 <div class="line-info"><div class="row">${label(phaseNames[status],active(o)?offered?"orange":"green":"")}<span class="muted">${esc(b.storeName)}</span></div>
 <h3><button data-action="detail" data-id="${b.id}">${esc(b.title)} ${icon("arrow",15)}</button></h3>
 <p class="sub">${icon("clock",16)}${slot(b,now())}</p>
 <p class="sub">${icon("pin",16)}${esc(b.location)}</p>
 <p class="sub">订单 #${o.id} · ${payment(o,b)}</p></div>
 <div class="line-right">${detail}${timeNote}<div class="row">${cancel}${offered&&!block()?paymentAction:""}</div></div></article>`;
}
function payment(o,b){
 if(o.paidCents!=null)return `已支付 ¥${money(o.paidCents)}${o.refundedCents==null?"":o.refundedCents?` · 已退款 ¥${money(o.refundedCents)}`:" · 未退款"}`;
 if(o.status==="WAITING"||o.status==="OFFERED")return `确认后支付 ¥${money(b.priceCents)}`;
 return o.status==="CANCELLED"||o.status==="EXPIRED"?"未支付":`到店支付 ¥${money(b.priceCents)}`;
}
function mine(){
 const current=currentOrders().map(task=>task.o),past=s.data.bookings.filter(o=>!active(o));
 const view=s.history?past:current;
 return title("我的预订","到店后请向商家出示取餐码，完成核销。",link("浏览余餐","market","soft"))+policy()+
 `<div class="tabs gap">${btn(`进行中 ${current.length}`,"current",!s.history?"chosen":"")}${btn(`历史记录 ${past.length}`,"history",s.history?"chosen":"")}</div>`+
 (view.length?view.map(bookingRow).join(""):empty(s.history?"暂无历史订单":"暂无进行中的预订","预订、候补和取餐进度都能在这里查看。",link("去看看余餐","market","solid")));
}
function messages(){
 const notices=s.data.notifications;
 const unread=notices.filter(n=>!n.read).length;
 return title("消息通知",unread?`${unread} 条未读 · 预订进度与取餐提醒`:"预订进度与取餐提醒",unread?btn("全部标记已读","read","soft"):"")+
   (notices.length?`<div class="panel inset">${notices.map(messageRow).join("")}</div>`:empty("暂无消息"));
}
function earnings(){
 const day=v=>local(v).slice(0,10);
 const inRange=x=>s.range==="all"||(s.range==="today"?day(x.at)===day(now()):ms(x.at)>now()-30*86400000);
 const pending=s.data.sales.filter(x=>x.type==="RESERVED");
 const rows=s.data.sales.filter(x=>x.type!=="RESERVED"&&inRange(x));
 const of=type=>rows.filter(x=>x.type===type),sum=list=>list.reduce((a,x)=>a+x.cents,0);
 const collected=of("PICKED_UP"),late=of("CANCELLED"),missed=of("NO_SHOW"),refunds=of("REFUND");
 const net=money(sum(collected)+sum(late)+sum(missed));
 const ranges=[["today","今日"],["month","近 30 天"],["all","全部"]];
 const period=ranges.find(([key])=>key===s.range)[1];
 const tabs=ranges.map(([key,text])=>btn(text,"range",s.range===key?"chosen":"",key)).join("");
 return `<button type="button" id="salesToggle" data-action="sales" aria-controls="salesDetails" aria-expanded="${s.salesOpen}">
   <span>${icon("wallet",18)}${period}实收 <b>¥${net}</b></span><span>收支明细 ${icon("down",17)}</span>
 </button><div id="salesDetails"><div class="tabs">${tabs}</div>`+
 metrics([["实收金额","¥"+net],["退款金额","¥"+money(sum(refunds))],["退款笔数",refunds.length,"笔"]])+
 `<p class="muted breakdown">实收构成：已取餐 ¥${money(sum(collected))} · 取消未全额退款 ¥${money(sum(late))} · 未取餐 ¥${money(sum(missed))}</p>
 <div class="panel pending"><span>待取餐金额</span><b>¥${money(sum(pending))}</b><small>${pending.length} 份，取餐或结束后计入实收</small></div></div>`;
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
 const bulk=!s.selecting?btn("选择","select","ghost compact"):
  `<span class="muted">${choices.length?`只能选择已结束或已下架的餐品`:`当前列表没有可删除的餐品`}</span>${choices.length?btn(s.picked.size===choices.length?"全不选":"全选","pickAll","ghost compact"):""}${s.picked.size?btn(`删除所选（${s.picked.size}）`,"removePicked","ghost compact remove"):""}${btn("完成","select","ghost compact")}`;
 return title(s.data.user.storeName||"批次管理","查看本店余餐与取餐进度",link(icon("scan")+"核销取餐","redeem","ghost")+link(icon("plus")+"发布余餐","publish","solid"))+
 earnings()+
metrics([["累计发布",published,"份"],["待核销",tot("reserved"),"份"],["候补中",tot("waiting"),"人"],["已领取",tot("pickedUp"),"份"]])+
 `<div class="list-tools"><div class="tabs gap">${btn("全部批次","shopAll",s.shopAll?"chosen":"")}${btn("进行中","shopOpen",!s.shopAll&&!s.ended?"chosen":"")}${btn("已结束","shopEnded",!s.shopAll&&s.ended?"chosen":"")}</div><div class="bulk">${bulk}</div></div>`+
 (visible.length?visible.map(b=>`<article class="line-card shop-card ${ms(b.pickupEnd)<=now()?"ended":b.withdrawnAt?"withdrawn":ms(b.closeAt)<=now()?"closed":upcoming(b)?"upcoming":"open"}">${s.selecting&&removable(b)?`<input type="checkbox" class="pick" data-pick="${b.id}" aria-label="选择 ${esc(b.title)}" ${s.picked.has(b.id)?"checked":""}>`:""}<img class="thumb" src="${pic(b.category)}" alt="">
 <div class="line-info"><div class="row">${ms(b.pickupEnd)<=now()?label("已结束"):b.withdrawnAt?label("已下架","amber"):ms(b.closeAt)<=now()?label("已截单","blue"):upcoming(b)?label("未开售","purple"):label("开放预订","green")}<span class="muted">¥${money(b.priceCents)} · 共 ${b.capacity} 份</span></div><h3><button data-action="detail" data-id="${b.id}">${esc(b.title)} ${icon("arrow",15)}</button></h3>${upcoming(b)?`<p class="sub">开售 ${stamp(b.openAt)}</p>`:""}<p class="sub">截止 ${stamp(b.closeAt)}</p><p class="sub">取餐 ${slot(b,now())}</p>${s.selecting?"":`<div class="row gap-top">${rank(b)<2||(b.withdrawnAt&&!b.relisted&&ms(b.pickupEnd)>now())?btn("编辑","edit","ghost compact",b.id):""}${ms(b.pickupEnd)<=now()?btn("再次上架","edit","ghost compact",b.id):""}${rank(b)<3?btn("下架","withdraw","ghost compact withdraw",b.id):btn("删除","remove","ghost compact remove",b.id)}</div>`}</div>
 <div class="numbers">${[["可订",b.available],["候补",b.waiting],["待确认",b.offered],["已订",b.reserved],["领取",b.pickedUp],["未取",b.noShow]].map(([k,v])=>`<div><b>${v}</b>${k}</div>`).join("")}</div>
 </article>`).join(""):empty("暂无批次","发布后即可接受学生预订。",link("发布余餐","publish","solid")));
}
function batchForm(b){
 const ended=!!b&&ms(b.pickupEnd)<=now(),relist=ended||!!b?.withdrawnAt;
 const locked=!!b&&!relist&&b.reserved+b.offered+b.waiting+b.pickedUp>0,off=locked?"disabled":"";
 const value=v=>b?`value="${esc(v)}"`:"";
 const field=(name,label,offset)=>`<label>${label}<input name="${name}" required type="datetime-local" value="${local(b&&!ended?b[name]:now()+offset*60000)}" ${off}></label>`;
 return `<div class="head-row">`+(b?`<button type="button" class="btn back-arrow" data-action="back" title="返回批次列表" aria-label="返回批次列表"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg></button>`:"")+title(ended?"再次上架":relist?"编辑并重新上架":b?"编辑批次":"发布余餐",s.data.user.storeName + " · 所有时间均为北京时间")+`</div>`+
 `<form id="${relist?"relist":b?"edit":"publish"}" class="panel publish form">
 ${locked?hint("已有学生预订或候补，只能修改餐品介绍或增加份数。"):""}
 <h2>餐品信息</h2><label>批次名称<input name="title" required maxlength="50" placeholder="例如 晚间面包盲盒" ${value(b?.title)} ${off}></label>
 <fieldset><legend>餐品分类</legend>${gallery(b?.category,locked)}</fieldset>
 <label>餐品介绍<textarea name="description" required maxlength="300" rows="3" placeholder="介绍品类、份量和取餐注意事项">${b?esc(b.description):""}</textarea></label>
 ${allergenPicker(b?.allergens,locked)}
 <h2>数量与价格</h2>
 <div class="columns"><label>发布份数<input type="number" name="capacity" min="${locked?b.capacity:1}" max="300" required placeholder="1–300" ${value(b&&(relist&&!ended?Math.max(1,b.capacity-b.pickedUp):b.capacity))}></label><label>原价（元）<input type="number" name="original" min=".01" step=".01" max="10000" required ${value(b&&b.originalPriceCents/100)} ${off}></label>
 <label>余餐价（元）<input type="number" name="price" min=".01" step=".01" max="10000" required ${value(b&&b.priceCents/100)} ${off}></label></div>
 <h2>预订与取餐时间</h2>
 <label>开始预订（留空则立即开售）<input name="openAt" type="datetime-local" value="${b?.openAt&&!ended?local(b.openAt):""}" ${off}></label>
 <div class="columns">${field("closeAt","预订截止",20)}${field("pickupStart","开始取餐",30)}${field("pickupEnd","结束取餐",60)}</div>
 <div class="row end">${b?btn("返回批次","back","ghost"):link("返回批次","shop","ghost")}<button class="btn solid">${relist?"确认上架":b?"保存修改":"确认发布"}</button></div></form>`;
}
function publish(){return batchForm()}
function edit(){
 const b=batch(s.editId);
 return b&&!b.hidden&&(ms(b.pickupEnd)<=now()||!b.relisted&&ms(b.withdrawnAt?b.pickupEnd:b.closeAt)>now())?batchForm(b):empty("该批次无法编辑","只有开放预订、已下架或已结束的批次可以编辑。",link("返回批次","shop","solid"));
}
function redeem(){
 return title("取餐核销",s.data.user.storeName)+`<div class="panel redeem"><div class="seal">${icon("scan",32)}</div><h2>核对到店取餐码</h2><p>核对学生订单后再确认核销，在线订单无需另行收款。</p><form class="form" id="redeem"><input aria-label="8 位取餐码" name="pickupCode" autocomplete="off" inputmode="numeric" placeholder="8 位取餐码" required pattern="[0-9]{8}" minlength="8" maxlength="8"><button class="btn solid">确认核销</button></form><div id="redeem-result" aria-live="polite"></div></div>`;
}
function admin(){
 const a=s.data.stats;
 if(!a)return empty("暂无统计数据");
 return title("运营看板","全部门店 · 累计履约情况",link("查看事件 "+icon("arrow",16),"audit","ghost"))+
 metrics([["累计发布",a.published,"份"],["实际领取",a.pickedUp,"份"],["候补领取",a.waitlistPickups,"份"],["逾期未取",a.noShows,"份"]])+
 `<div class="panel store-stats"><h2>门店领取情况</h2><p class="muted">领取率按实际核销份数除以累计发布份数计算，包含仍在预订中的批次。</p><div class="table-wrap"><table><thead><tr><th>门店</th><th>发布</th><th>领取</th><th>候补领取</th><th>未取</th><th>领取率</th></tr></thead><tbody>${a.stores.map(b=>`<tr><td>${esc(b.storeName)}</td><td data-label="发布">${b.published}</td><td data-label="领取">${b.pickedUp}</td><td data-label="候补领取">${b.waitlistPickups}</td><td data-label="未取">${b.noShows}</td><td><div class="meter"><span class="meter-title">领取率</span><span><i style="width:${rate(b.pickedUp,b.published)||0}"></i></span>${rate(b.pickedUp,b.published)}</div></td></tr>`).join("")}</tbody></table></div></div>`+
 `<div class="panel gap-top"><h2>最近事件</h2>${eventRows(s.data.events.slice(0,5))}</div>`;
}
const eventNames={...states,TOPUP:"钱包充值",PICKUP_REMINDER:"取餐提醒"};
function eventRows(rows){
 return rows.length?`<div class="event-list">${rows.map(e=>`<article><time>${stamp(e.createdAt)}</time><div>${label(eventNames[e.type]||e.type,"green")}</div><div><p>${esc(e.detail)}</p><small>${e.batchId?"批次 #"+e.batchId+" ":""}${e.bookingId?"预订 #"+e.bookingId:""}</small></div></article>`).join("")}</div>`:empty("没有相应的事件");
}
function audit(){
 const list=s.eventFilter?s.data.events.filter(e=>e.type===s.eventFilter):s.data.events;
 return title("事件记录","按事件类型筛选预订与履约记录",`<label class="sort">${icon("sort",16)}<select id="eventFilter" aria-label="事件类型"><option value="">全部类型</option>${Array.from(new Set(s.data.events.map(e=>e.type))).map(k=>`<option value="${esc(k)}" ${k===s.eventFilter?"selected":""}>${esc(eventNames[k]||k)}</option>`).join("")}</select>${icon("down",16)}</label>`)+`<div class="panel">${eventRows(list)}</div>`;
}
const views={market,mine,messages,shop,publish,edit,redeem,admin,audit};

export {toolbar,views,choices};
