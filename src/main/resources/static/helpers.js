
const paths={
  pin:"M19 10c0 5.3-7 11-7 11S5 15.3 5 10a7 7 0 1114 0ZM14.5 10a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0Z",
  clock:"M21 12a9 9 0 11-18 0 9 9 0 0118 0ZM12 7v5l3.5 2",
  bell:"M18 9a6 6 0 10-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8ZM10 20q2 3 4 0M12 2v1",
  back:"M20 12H4m7-7-7 7 7 7",
  arrow:"M4 12h16m-7-7 7 7-7 7",
  down:"m6 9 6 6 6-6",close:"M6 6l12 12M6 18 18 6",plus:"M12 5v14M5 12h14",
  user:"M16 8a4 4 0 11-8 0 4 4 0 018 0ZM4 21v-2a5 5 0 015-5h6a5 5 0 015 5v2",
  bag:"M5 8h14l1.5 13h-17L5 8ZM8 10V7a4 4 0 018 0v3",
  search:"M17 10a7 7 0 11-14 0 7 7 0 0114 0ZM15 15l6 6",
  help:"M21 12a9 9 0 11-18 0 9 9 0 0118 0ZM9.5 9a2.5 2.5 0 115 .3c0 2-2.5 2-2.5 4M12 16.5v.15",
  tick:"m4 12 5 5L20 6",info:"M21 12a9 9 0 11-18 0 9 9 0 0118 0ZM12 7v.2M12 11v6",
  shop:"M3 9l2-6h14l2 6v1a3 3 0 01-6 0 3 3 0 01-6 0 3 3 0 01-6 0V9ZM5 13v8h14v-8M10 21v-5h4v5",
  switch:"m16 3 4 4-4 4M4 7h16M8 21l-4-4 4-4m12 4H4",
  logout:"M10 4H4v16h6M14 7l5 5-5 5m5-5H9",
  sort:"M3 6h12M19 6h2M3 12h2m4 0h12M3 18h12m4 0h2M15 4v4M9 10v4m6 2v4",
  scan:"M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M6 12h12",
  leaf:"M20 3C14 7 4 4 4 14a7 7 0 0011 5c6-4 5-10 5-16ZM3 21l11-11",
  list:"M5 6h.1M9 6h11M5 12h.1M9 12h11M5 18h.1M9 18h11",
  coin:"M21 12a9 9 0 11-18 0 9 9 0 0118 0ZM9 7l3 4 3-4m-3 4v6m-3-6h6m-6 3h6"
};
const icon=(name,size=18)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
const esc=v=>String(v??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
const types={bread:"烘焙",meal:"简餐",coffee:"饮品",fruit:"水果",dessert:"甜点",salad:"轻食"};
const roleLabel={STUDENT:"学生",MERCHANT:"商家",ADMIN:"管理员"};
const accounts=[["lin","小林","学生"],["zhou","小周","学生"],["chen","小陈","未取示例"],["li","小李","冷却示例"],["bakery","校园面包房","商家"],["cafe","南门咖啡店","商家"],["admin","管理员","运营"]];
const pic=key=>`/assets/${Object.hasOwn(types,key)?key:"bread"}.svg`;
const money=cents=>(Number(cents)/100).toFixed(2);
const ms=v=>new Date(v).getTime();
const local=v=>new Date(ms(v)+8*3600000).toISOString().slice(0,16);
const md=v=>local(v).slice(5,10).replace("-","月")+"日";
const hm=v=>local(v).slice(11,16);
const stamp=v=>md(v)+" "+hm(v);
const exact=v=>stamp(v)+":"+String(new Date(v).getUTCSeconds()).padStart(2,"0");
const today=(v,now)=>local(v).slice(0,10)===local(now).slice(0,10);
const slot=(b,now)=>`${today(b.pickupStart,now)?"今日":md(b.pickupStart)} ${hm(b.pickupStart)}–${today(b.pickupStart,b.pickupEnd)?"":md(b.pickupEnd)+" "}${hm(b.pickupEnd)}`;
const hint=(text,cls="")=>`<div class="hint ${cls}">${icon("info")}<div>${text}</div></div>`;
const empty=(title,text="",action="")=>`<div class="empty"><div>${icon("bag",30)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;
const label=(text,cls="")=>`<span class="label ${cls}">${esc(text)}</span>`;
const btn=(text,action,cls="",id="")=>`<button type="button" class="btn ${cls}" data-action="${action}" data-id="${esc(id)}">${text}</button>`;
const link=(text,hash,cls="")=>`<a class="btn ${cls}" href="#${hash}">${text}</a>`;
const title=(heading,desc="",actions="")=>`<div class="page-head"><div><h1>${esc(heading)}</h1>${desc?`<p>${esc(desc)}</p>`:""}</div><div class="row">${actions}</div></div>`;
const metrics=data=>`<div class="metrics">${data.map(([key,value,unit])=>`<div><span>${key}</span><b>${esc(value)}</b>${unit?`<small>${unit}</small>`:""}</div>`).join("")}</div>`;
const rate=(part,total)=>total?Math.round(1000*part/total)/10+"%":"—";
const actions=items=>items.map(([text,key,style,id])=>btn(text,key,style,id)).join("");

const s={data:null,page:"market",sync:0,q:"",category:"all",fast:false,order:"default",history:false,eventFilter:"",shopAll:true,ended:false,selecting:false,picked:new Set(),range:"today"};
const now=()=>ms(s.data.now)+Date.now()-s.sync;
const batch=id=>s.byId.get(Number(id));
const active=o=>["WAITING","RESERVED","OFFERED"].includes(o.status);
const own=b=>s.mine.get(b.id);
const refundRate=b=>now()<ms(b.closeAt)?100:now()<ms(b.pickupStart)?50:0;
const role=()=>s.data?.user?.role;
const home=()=>({ADMIN:"admin",MERCHANT:"shop",STUDENT:"market"}[role()]||"market");
const states={WAITING:"候补中",OFFERED:"待确认",RESERVED:"已预订",PICKED_UP:"已领取",EXPIRED:"资格过期",NO_SHOW:"逾期未取",CANCELLED:"已取消"};
function price(b){return `<div class="price"><strong><small>¥</small>${money(b.priceCents)}</strong>${b.originalPriceCents>b.priceCents?`<del>¥${money(b.originalPriceCents)}</del>`:""}</div>`}
function block(){return s.data.eligibility?.canBook===false}
function policy(){
 const e=s.data.eligibility;
 const {limit,windowDays,cooldownDays}=s.data.policy;
 if(!e || (e.canBook && !e.countedNoShows))return "";
 const text=block()
   ? `<strong>预订暂停至 ${exact(e.resumeAt)}</strong>触发时近 ${windowDays} 天累计 ${limit} 次未取餐。暂停新预订和候补，已确认的订单仍可正常取餐。`
   : `<strong>本轮已有 ${e.countedNoShows} 次未取餐</strong>${windowDays} 天内累计 ${limit} 次将暂停申请 ${cooldownDays} 天。无法到店时，请提前取消。`;
 return hint(text+btn("查看计入的订单 "+icon("arrow",14),"evidence","evidence-link"),"warning");
}
const allergenList=[["小麦","🌾","含麸质谷物（小麦）"],["牛奶","🥛"],["鸡蛋","🥚"],["花生","🥜"],["坚果","🌰"],["大豆","🫘"],["鱼","🐟"],["甲壳类","🦐","甲壳类（虾蟹）"],["芝麻","🥯"]];
const noAllergen="无已知过敏原";
function allergenTags(text=""){
 if(text.trim()===noAllergen)return `<div class="allergens"><span class="tag none">✅ ${noAllergen}</span></div>`;
 const emoji=name=>allergenList.find(([key])=>name.includes(key))?.[1]||(name.includes("乳")?"🥛":"⚠️");
 let maybe=false;
 const tags=text.replace(/。$/,"").split(/[，,；;]/).flatMap(clause=>{
  let part=clause.trim();
  if(part.startsWith("可能"))maybe=true;
  part=part.replace(/^(可能含有|可能含|含有|含(?!麸))/,"");
  return part.split(/[、和及]/).map(v=>v.trim()).filter(Boolean).map(name=>`<span class="tag${maybe?" maybe":""}">${emoji(name)} ${maybe?"可能含":""}${esc(name)}</span>`);
 }).join("");
 return tags?`<div class="allergens" aria-label="过敏原">${tags}</div>`:"";
}
function readAllergens(text=""){
 const clean=text.trim();
 if(!clean||clean===noAllergen)return {picked:clean?[noAllergen]:[],other:""};
 if(clean.includes("可能"))return {picked:[],other:clean};
 const alias={乳制品:"牛奶",含麸质谷物:"小麦"},picked=[],rest=[];
 for(const part of clean.replace(/^含/,"").replace(/。$/,"").split(/[、，,和及]/).map(v=>v.trim()).filter(Boolean)){
  const name=alias[part]||part;
  (allergenList.some(a=>a[0]===name)?picked:rest).push(name);
 }
 return {picked,other:rest.join("、")};
}
function allergenPicker(text,disabled){
 const {picked,other}=readAllergens(text),off=disabled?"disabled":"";
 const tick=(value,emoji,name)=>`<label><input type="checkbox" name="allergen" value="${value}" ${(value==="其他"?other:picked.includes(value))?"checked":""} ${off}><span>${emoji} ${name}</span></label>`;
 return `<fieldset class="allergens"><legend>过敏原（可多选）</legend><div class="ticks">${allergenList.map(([v,e,n])=>tick(v,e,n||v)).join("")}${tick("其他","✏️","其他")}${tick(noAllergen,"✅",noAllergen)}</div>
 <input name="allergenOther" maxlength="150" aria-label="其他过敏原" placeholder="请填写其他过敏原" value="${esc(other)}" ${other?"":"hidden"} ${disabled||!other?"disabled":""}></fieldset>`;
}
function gallery(selected="bread",disabled=false){
 return `<div class="cards">${Object.entries(types).map(([k,v],index)=>`<label><input type="radio" name="category" value="${k}" ${k===selected?"checked":""} ${disabled?"disabled":""} required><span><img alt="" src="${pic(k)}">${v}</span></label>`).join("")}</div>`;
}

export {icon,esc,types,roleLabel,accounts,pic,money,ms,local,md,hm,stamp,exact,today,slot,hint,empty,label,btn,link,title,metrics,rate,s,now,batch,active,own,refundRate,role,home,states,price,block,policy,gallery,allergenPicker,noAllergen,allergenTags};
