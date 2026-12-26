import {icon,esc,types,roleLabel,accounts,pic,money,ms,local,md,hm,stamp,today,slot,hint,empty,label,btn,link,title,metrics,rate,s,now,batch,active,own,role,home,states,price,block,policy,gallery,allergenTags} from "./helpers.js";

import {phase,phaseNames} from "./tasks.js";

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
 return shell("预订与取餐指南",`<div class="guide">
 <h3>01　预订当日余餐</h3><p>每个批次限订一份。下单前请阅读餐品和过敏原说明。预订时从钱包扣款。截单前取消全额退款；截单后至开始取餐前退款 50%；取餐开始后取消不退款。取餐结束前 15 分钟起不可取消。商家下架全额退款。</p>
 <h3>02　售罄可以候补</h3><p>如果有人取消，系统按排队顺序分配空位。收到邀请后，请在 5 分钟内且在截单前确认，过期名额将顺延给下一位。</p>
 <h3>03　按时到店取餐</h3><p>取餐开始后可在站内收到提醒。请按订单时间到店，在「我的预订」出示取餐码，由店员核销。即使未读消息，取餐截止时间也不变。</p>
 <h3>04　留意履约记录</h3><p>跨店滚动 ${windowDays} 天内，累计 ${limit} 笔预订未按时领取，将从第 ${limit} 笔取餐截止起暂停预订和候补 ${cooldownDays} 天。原有候补资格释放，已确认订单仍可领取。取消和未确认候补不计入，冷却期间不续罚，期满后重新计次。</p></div>${btn("知道了","close","solid full")}`);
}
function details(b){
 const mine=own(b),booked=mine?.status==="CANCELLED"?undefined:mine,student=!role()||role()==="STUDENT",closed=!!b.withdrawnAt||ms(b.closeAt)<=now();
 const ended=booked&&!active(booked);
 const short=student&&!booked&&!closed&&!block()&&b.available>0&&role()&&s.data.user.balanceCents<b.priceCents;
 const action=short?btn("余额不足，去充值","wallet","solid"):ended?(s.page==="mine"?btn("关闭","close","soft"):btn("历史详情","past","soft",b.id)):booked?btn("查看我的预订","mine","solid"):!student||closed?btn("关闭","close","soft"):block()?btn("查看限制","mine","soft"):btn(b.available?"确认预订":"确认加入候补",b.available?"reserve":"waitlist","solid",b.id);
 return shell(b.title,`<p>${esc(b.storeName)} · ${types[b.category]||"余餐"}</p><p class="description">${esc(b.description)}</p>
 <div class="details"><p>${icon("pin")}<span>取餐地点</span><b>${esc(b.location)}</b></p>
 <p>${icon("clock")}<span>取餐时间</span><b>${slot(b,now())}</b></p>
 <p>${icon("bag")}<span>预订截止</span><b>${stamp(b.closeAt)}</b></p>
 <p>${icon("info")}<span>过敏原</span><b>${allergenTags(b.allergens)}</b></p></div>
 ${student?(ended?hint(`该批次已结束参与，不能再次预订或候补。<br>订单 #${booked.id} · ${states[booked.status]}${booked.reason?" · "+esc(booked.reason):""}`):block()?policy():hint(booked?`当前状态 · ${states[booked.status]}`:closed?"该批次已截止预订。":b.available?`剩余 ${b.available} 份。确认预订将从钱包支付 ¥${money(b.priceCents)}${role()?`，当前余额 ¥${money(s.data.user.balanceCents)}`:""}。`:`已售完，暂时无法直接预订。当前有 ${b.waiting} 人候补。获得资格后须在 5 分钟内且在截单前确认。`)):""}
 <div class="dialog-actions">${price(b)}${action}</div>`, `<img class="cover" src="${pic(b.category)}" alt="">`);
}
function receipt(b){
 const o=own(b);
 if(!o)return shell("申请已提交",btn("查看我的预订","mine","solid full"));
 const status=phase(o,b);
 if(!["WAITING","RESERVED","READY"].includes(status)){
   return shell(phaseNames[status],`<p>${esc(b.title)} · ${esc(b.storeName)}</p>${btn("查看订单","order","solid full",o.id)}`);
 }
 const waiting=o.status==="WAITING";
 return shell(waiting?"已加入候补":"预订成功",`<p>${esc(b.title)} · ${esc(b.storeName)}</p><div class="ticket">${waiting?`<span>当前排位</span><strong>第 ${esc(o.position)} 位</strong><p>请关注消息，收到资格后及时确认。</p>`:`<span>取餐码</span><strong>${esc(o.pickupCode)}</strong><p>${slot(b,now())} · ${esc(b.location)}</p>`}</div><div class="row end gap-top">${btn("继续浏览","close","ghost")}${btn("我的预订","mine","solid")}</div>`);
}
function profile(){
 const u=s.data.user;
 return shell(u.name,`<p>${roleLabel[u.role]} · ${esc(u.username)}</p>${role()==="STUDENT"?(policy()||hint(`当前可正常预订，近 ${s.data.policy.windowDays} 天无计入本轮的未取餐记录。`)):""}<div class="stack">${s.data.demo?btn("切换演示账号","switch","soft"):""}${btn("退出登录","logout","ghost")}</div>`);
}
function wallet(){
 const kinds={TOPUP:"充值",PAYMENT:"支付",REFUND:"退款"};
 const rows=s.data.wallet.map(w=>`<li><div><strong>${kinds[w.type]||esc(w.type)}</strong><small>${w.type==="TOPUP"?"":esc(w.title)+" · "}${stamp(w.createdAt)}</small></div><b class="${w.amountCents<0?"out":"in"}">${w.amountCents<0?"−":"+"}¥${money(Math.abs(w.amountCents))}</b></li>`).join("");
 return shell("我的钱包",`<div class="ticket"><span>当前余额</span><strong>¥${money(s.data.user.balanceCents)}</strong></div><p>模拟充值，不会产生真实扣款。点击金额立即到账。</p>${s.data.demo?`<div class="advances">${[5,10,20,50,100,200].map(n=>btn("+¥"+n,"topup","soft compact",n*100)).join("")}</div><form class="form inline" id="topup"><input aria-label="自定义充值金额" name="amount" type="number" step="0.01" min="1" max="500" required placeholder="¥1–500"><button class="btn solid">充值</button></form>`:""}${rows?`<ul class="ledger">${rows}</ul>`:""}`);
}
function clock(){
 const canAdvance=accounts.some(a=>a[0]===s.data.user?.username);
 return shell("演示时钟",`<div class="ticket"><span>校园当地时间</span><strong data-clock>${hm(now())}</strong>${md(now())}</div><p>演示环境的时间按正常速度流逝。推进会影响所有用户，可能使候补或取餐资格过期。</p>${canAdvance?`<div class="advances">${[1,5,20,30,60,1440].map(n=>btn("+"+(n===1440?"1 天":n+" 分钟"),"advance","soft compact",n)).join("")}</div><form class="form inline" id="advance"><input aria-label="自定义推进分钟数" name="minutes" type="number" step="1" min="1" max="10080" required placeholder="1–10080 分钟"><button class="btn solid">推进时间</button></form>`:btn("登录演示账号","switch","soft full")}${role()==="ADMIN"?btn("重置示例环境","reset","link danger full"):""}`);
}

export {shell,login,quick,info,details,receipt,profile,clock,wallet};
