import {t,labels,isEnglish} from "./i18n.js?v=jiading1";

const paths={
  all:"M4 3h5a1 1 0 011 1v5a1 1 0 01-1 1H4a1 1 0 01-1-1V4a1 1 0 011-1Zm11 0h5a1 1 0 011 1v5a1 1 0 01-1 1h-5a1 1 0 01-1-1V4a1 1 0 011-1ZM4 14h5a1 1 0 011 1v5a1 1 0 01-1 1H4a1 1 0 01-1-1v-5a1 1 0 011-1Zm11 0h5a1 1 0 011 1v5a1 1 0 01-1 1h-5a1 1 0 01-1-1v-5a1 1 0 011-1Z",
  bread:"M5 12a4.7 4.7 0 01-2-4c0-3 3-5 9-5s9 2 9 5a4.7 4.7 0 01-2 4v7a2 2 0 01-2 2H7a2 2 0 01-2-2ZM10 8l-1 2m6-2-1 2",
  meal:"M2 11h20a10 10 0 01-20 0Zm6 10h8M4 11a7 7 0 014-5m-1 4a7 7 0 0113 1m-5-5 5-4m-2 6 4-3",
  coffee:"M3 8h14v6a7 6 0 01-14 0ZM17 9h2a3 3 0 010 6h-2M3 21h15M7 5V2m4 3V2m4 3V2",
  fruit:"M12 8c9-5 11 4 8 10-3 6-5 2-8 2s-5 4-8-2C1 12 3 3 12 8ZM12 8c0-4 2-6 6-6-.2 3-2 5-6 6Zm0 0L9 3",
  dessert:"M3 12h18v8H3Zm0 0 12-7 6 7M3 16q2-2 4 0t4 0 4 0 4 0l2-1M10 8a3 3 0 113-2m-3-3L9 1",
  salad:"M2 12h20a10 9 0 01-20 0ZM4 12a4 4 0 015-6c5-7 12-3 10 2a3 3 0 012 4M9 6l3 6m1 0 3-4M9 21h6",
  wallet:"M20 8H5a2 2 0 010-4h13v4M3 6v12a2 2 0 002 2h15a1 1 0 001-1V9a1 1 0 00-1-1m1 4h-5a2 2 0 000 4h5",
  calendar:"M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2Zm2-3v6m10-6v6M3 11h18M8 15h1m3 0h1",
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
  reset:"M3 4v6h6M3 10a9 9 0 1 1 1.6 7.5",
  chart:"M4 3v17h17M9 15v-4m5 4V5m5 10V8",
  list:"M5 6h.1M9 6h11M5 12h.1M9 12h11M5 18h.1M9 18h11",
  coin:"M21 12a9 9 0 11-18 0 9 9 0 0118 0ZM9 7l3 4 3-4m-3 4v6m-3-6h6m-6 3h6"
};
const icon=(name,size=18)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
const esc=v=>String(v??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
export const chineseTypes={bread:"烘焙",meal:"简餐",coffee:"饮品",fruit:"水果",dessert:"甜点",salad:"轻食"};
export const englishTypes={bread:"Bakery",meal:"Meals",coffee:"Drinks",fruit:"Fruit",dessert:"Sweets",salad:"Salads"};
const types=labels(Object.fromEntries(Object.keys(chineseTypes).map(k=>[k,[chineseTypes[k],englishTypes[k]]])));
const roleLabel=labels({STUDENT:["学生","Student"],MERCHANT:["商家","Merchant"],ADMIN:["管理员","Admin"]});
const accounts=[["lin","小林","学生"],["zhou","小周","学生"],["chen","小陈","未取示例"],["li","小李","冷却示例"],
 ["bakery","春禾苑西点部","商家"],
 ["cafe","艺嘉楼咖啡厅","商家"],
 ["demo.jiyi","悦享济忆屋","商家"],
 ["demo.qiugu","秋谷苑","商家"],
 ["demo.xiashu","夏菽苑","商家"],
 ["admin","管理员","运营"]];
// A custom or renamed listing falls back to its category image.
const dishPhotos=new Map([
 ["海盐卷与黄油可颂","ji-pretzel"],
 ["桂花拿铁与司康","ji-latte"],
 ["香菇滑鸡煲仔饭","qiu-claypot"],
 ["葱油拌面配素鸡","qiu-noodles"],
 ["油泼鸡饭","xia-chicken"],
 ["番茄鸡蛋炒饭","xia-rice"]
]);
const pic=(key,title)=>`./assets/${dishPhotos.get(title)??(Object.hasOwn(types,key)?key:"bread")}.webp`;
const money=cents=>(Number(cents)/100).toFixed(2);
const ms=v=>new Date(v).getTime();
const local=v=>new Date(ms(v)+8*3600000).toISOString().slice(0,16);
const englishDate=new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",timeZone:"Asia/Shanghai"});
const md=v=>isEnglish()?englishDate.format(ms(v)):local(v).slice(5,10).replace("-","月")+"日";
const hm=v=>local(v).slice(11,16);
const stamp=v=>md(v)+" "+hm(v);
const exact=v=>stamp(v)+":"+String(new Date(v).getUTCSeconds()).padStart(2,"0");
const today=(v,now)=>local(v).slice(0,10)===local(now).slice(0,10);
const slot=(b,now)=>`${today(b.pickupStart,now)?t("今日","Today"):md(b.pickupStart)} ${hm(b.pickupStart)}–${today(b.pickupStart,b.pickupEnd)?"":md(b.pickupEnd)+" "}${hm(b.pickupEnd)}`;
const hint=(text,cls="")=>`<div class="hint ${cls}">${icon("info")}<div>${text}</div></div>`;
const empty=(title,text="",action="")=>`<div class="empty"><div>${icon("bag",30)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;
const label=(text,cls="")=>`<span class="label ${cls}">${esc(text)}</span>`;
const btn=(text,action,cls="",id="")=>`<button type="button" class="btn ${cls}" data-action="${action}" data-id="${esc(id)}">${text}</button>`;
const link=(text,hash,cls="")=>`<a class="btn ${cls}" href="#${hash}">${text}</a>`;
const title=(heading,desc="",actions="")=>`<div class="page-head"><div><h1>${esc(heading)}</h1>${desc?`<p>${esc(desc)}</p>`:""}</div><div class="row">${actions}</div></div>`;
const metrics=data=>`<div class="metrics">${data.map(([key,value,unit])=>`<div><span>${key}</span><b>${esc(value)}</b>${unit?`<small>${unit}</small>`:""}</div>`).join("")}</div>`;
const rate=(part,total)=>total?Math.round(1000*part/total)/10+"%":"—";
const actions=items=>items.map(([text,key,style,id])=>btn(text,key,style,id)).join("");

const s={data:null,page:"market",sync:0,q:"",category:"all",storeId:"",fast:false,order:"default",history:false,eventFilter:"",shopAll:true,ended:false,selecting:false,picked:new Set(),range:"today",salesOpen:false};
const now=()=>ms(s.data.now)+Date.now()-s.sync;
const batch=id=>s.byId.get(Number(id));
const active=o=>["WAITING","RESERVED","OFFERED"].includes(o.status);
const own=b=>s.mine.get(b.id);
const refundRate=b=>now()<ms(b.closeAt)?100:now()<ms(b.pickupStart)?50:0;
const role=()=>s.data?.user?.role;
const home=()=>({ADMIN:"admin",MERCHANT:"shop",STUDENT:"market"}[role()]||"market");
const states=labels({
 WAITING:["候补中","Waitlisted"],OFFERED:["待确认","Offer pending"],RESERVED:["已预订","Reserved"],
 PICKED_UP:["已领取","Picked up"],EXPIRED:["资格过期","Offer expired"],NO_SHOW:["逾期未取","Missed pickup"],CANCELLED:["已取消","Cancelled"]
});
function price(b){return `<div class="price"><strong><small>¥</small>${money(b.priceCents)}</strong>${b.originalPriceCents>b.priceCents?`<del>¥${money(b.originalPriceCents)}</del>`:""}</div>`}
function block(){return s.data.eligibility?.canBook===false}
function policy(){
 const e=s.data.eligibility;
 const {limit,windowDays,cooldownDays}=s.data.policy;
 if(!e || (e.canBook && !e.countedNoShows))return "";
 const text=block()
   ? t(`<strong>预订暂停至 ${exact(e.resumeAt)}</strong>触发时近 ${windowDays} 天累计 ${limit} 次未取餐。暂停新预订和候补，已确认的订单仍可正常取餐。`,
       `<strong>Bookings paused until ${exact(e.resumeAt)}</strong>You missed ${limit} pickups in ${windowDays} days. You can still collect confirmed orders, but new bookings and waitlist requests are paused.`)
   : t(`<strong>本轮已有 ${e.countedNoShows} 次未取餐</strong>${windowDays} 天内累计 ${limit} 次将暂停申请 ${cooldownDays} 天。无法到店时，请提前取消。`,
       `<strong>Missed pickups this round · ${e.countedNoShows}</strong>Missing ${limit} pickups in ${windowDays} days pauses bookings for ${cooldownDays} days. Please cancel early if you can’t make it.`);
 return hint(text+btn(t("查看计入的订单 ","View counted orders ")+icon("arrow",14),"evidence","evidence-link"),"warning");
}
const allergenList=[["小麦","🌾","含麸质谷物（小麦）"],["牛奶","🥛"],["鸡蛋","🥚"],["花生","🥜"],["坚果","🌰"],["大豆","🫘"],["鱼","🐟"],["甲壳类","🦐","甲壳类（虾蟹）"],["芝麻","🥯"]];
const noAllergen="无已知过敏原";
const allergenNames=new Map([
 ["小麦","Wheat"],["含麸质谷物（小麦）","Gluten (wheat)"],["含麸质谷物","Gluten"],["牛奶","Milk"],["乳制品","Dairy"],["鸡蛋","Eggs"],["蛋","Eggs"],
 ["花生","Peanuts"],["坚果","Tree nuts"],["大豆","Soy"],["鱼","Fish"],["甲壳类","Crustaceans"],["甲壳类（虾蟹）","Crustaceans (shrimp, crab)"],
 ["芝麻","Sesame"],["芒果","Mango"],["猕猴桃","Kiwi"],["咖啡因","Caffeine"],["其他","Other"],[noAllergen,"No known allergens"]
]);
function allergenName(name,possible=false){
 const english=allergenNames.get(name);
 return t(name,english&&possible?english.toLowerCase():english??name);
}
function allergenTags(text="",compact=false){
 if(text.trim()===noAllergen)return `<div class="allergens"><span class="tag none">${compact?"":"✅ "}${allergenName(noAllergen)}</span></div>`;
 const emoji=name=>allergenList.find(([key])=>name.includes(key))?.[1]||(name.includes("乳")?"🥛":"⚠️");
 let maybe=false;
 const tags=text.replace(/。$/,"").split(/[，,；;]/).flatMap(clause=>{
  let part=clause.trim();
  if(part.startsWith("可能"))maybe=true;
  part=part.replace(/^(可能含有|可能含|含有|含(?!麸))/,"");
  return part.split(/[、和及]/).map(v=>v.trim()).filter(Boolean).map(name=>`<span class="tag${maybe?" maybe":""}">${compact?"":emoji(name)+" "}${maybe?t("可能含","May contain "):""}${esc(allergenName(name,maybe))}</span>`);
 }).join("");
 return tags?`<div class="allergens" aria-label="${t("过敏原","Allergens")}">${compact?`<span class="allergen-label">${t("过敏原","Allergens")}</span>`:""}${tags}</div>`:"";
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
 const tick=(value,emoji,name)=>`<label><input type="checkbox" name="allergen" value="${value}" ${(value==="其他"?other:picked.includes(value))?"checked":""} ${off}><span>${emoji} ${esc(allergenName(name))}</span></label>`;
 return `<fieldset class="allergens"><legend>${t("过敏原（可多选）","Allergens (select all that apply)")}</legend><div class="ticks">${allergenList.map(([v,e,n])=>tick(v,e,n||v)).join("")}${tick("其他","✏️","其他")}${tick(noAllergen,"✅",noAllergen)}</div>
 <input name="allergenOther" maxlength="150" aria-label="${t("其他过敏原","Other allergens")}" placeholder="${t("请填写其他过敏原","List any other allergens")}" value="${esc(other)}" ${other?"":"hidden"} ${disabled||!other?"disabled":""}></fieldset>`;
}
function gallery(selected="bread",disabled=false){
 return `<div class="cards">${Object.entries(types).map(([k,v],index)=>`<label><input type="radio" name="category" value="${k}" ${k===selected?"checked":""} ${disabled?"disabled":""} required><span><img alt="" src="${pic(k)}">${v}</span></label>`).join("")}</div>`;
}

export {icon,esc,types,roleLabel,accounts,pic,money,ms,local,md,hm,stamp,exact,today,slot,hint,empty,label,btn,link,title,metrics,rate,s,now,batch,active,own,refundRate,role,home,states,price,block,policy,gallery,allergenPicker,noAllergen,allergenTags};
