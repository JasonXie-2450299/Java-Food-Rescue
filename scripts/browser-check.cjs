
"use strict";
// Run against a newly seeded, isolated, throwaway instance only.
// PowerShell: $env:BASE_URL='http://127.0.0.1:18081'; $env:FOODRESCUE_E2E='isolated'; node scripts/browser-check.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const base = new URL(process.env.BASE_URL || "http://127.0.0.1:18081");
assert.equal(process.env.FOODRESCUE_E2E, "isolated", "Set FOODRESCUE_E2E=isolated only for a fresh, disposable database.");
assert.ok(base.protocol==="http:" && ["127.0.0.1","localhost"].includes(base.hostname)
  && base.port && base.port!=="8080" && base.pathname==="/" && !base.username && !base.password && !base.search && !base.hash,
  "BASE_URL must be a loopback test origin with a dedicated, non-default port.");
const work = path.resolve(__dirname, "..", "work");
const problems=[];
const chrome = [
  path.join(process.env.PROGRAMFILES || "C:\\Program Files","Google","Chrome","Application","chrome.exe"),
  path.join(process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)","Google","Chrome","Application","chrome.exe"),
  path.join(process.env.LOCALAPPDATA || "C:\\Users\\Default\\AppData\\Local","Google","Chrome","Application","chrome.exe")
].find(p=>fs.existsSync(p));
const waitVisible = async (p,selector)=>p.locator(selector).first().waitFor({state:"visible"});
const tap = async (p,action)=>p.locator(`[data-action="${action}"]`).first().click();
async function state(p){
  const r=await p.request.get(base.origin+"/api/state",{maxRedirects:0});
  assert.equal(r.status(),200);
  return r.json();
}
async function shot(p,name){
  await p.evaluate(async()=>{
    await document.fonts.ready;
    await Promise.all(Array.from(document.images).map(el=>el.decode()));
    window.scrollTo(0,0);
  });
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+": page overflows viewport");
  await p.screenshot({path:path.join(work,"ui-"+name+".png"),fullPage:!(await p.locator("dialog[open]").count()),animations:"disabled",style:"#notice{visibility:hidden}"});
}
async function clickWrite(p,endpoint,click){
  const [response]=await Promise.all([
    p.waitForResponse(r=>r.url()===base.origin+"/api/"+endpoint && r.request().method()==="POST"),
    click()
  ]);
  assert.ok(response.ok(),`${endpoint}: ${response.status()} ${await response.text()}`);
}
async function selectRole(p,username,landing){
  await tap(p,"switch");
  await clickWrite(p,"login",()=>p.locator(`[data-action="quick"][data-id="${username}"]`).click());
  await waitVisible(p,".profile");
  await waitVisible(p,landing);
  assert.equal((await state(p)).user.username,username);
}
async function topUp(p,meal=null){
  assert.equal((await state(p)).user.balanceCents,0);
  const amount=meal?meal.priceCents:1000;
  await p.locator(`${meal?"#modal":"#tools"} [data-action="wallet"]`).click();
  const options=meal?"#wallet-context":"#modal .advances";
  await clickWrite(p,"wallet/topup",()=>p.locator(`${options} [data-action="topup"][data-id="${amount}"]`).click());
  await waitVisible(p,meal?`#modal [data-action="reserve"][data-id="${meal.id}"]`:"#modal .ledger");
  assert.equal((await state(p)).user.balanceCents,amount);
  if(!meal)await tap(p,"close");
}
async function go(p,hash,selector){
  await p.locator(`#nav a[href="#${hash}"]`).click();
  await waitVisible(p,selector);
}
async function run(){
  const browser=await chromium.launch(chrome?{headless:true,executablePath:chrome}:{headless:true,channel:"chrome"});
  try{
    async function session(mobile=false){
      const ctx=await browser.newContext({locale:"zh-CN",timezoneId:"Asia/Shanghai",viewport:mobile?{width:390,height:844}:{width:1440,height:950},isMobile:mobile,hasTouch:mobile});
      await ctx.route("**/*",route=>{
        const url=new URL(route.request().url());
        if(url.origin!==base.origin||url.pathname==="/api/demo/reset")return route.abort();
        return route.continue();
      });
      const p=await ctx.newPage();p.setDefaultTimeout(18000);
      p.on("pageerror",e=>problems.push(e.message));
      p.on("response",r=>{if(r.status()>=400)problems.push(`${r.status()} ${r.url()}`)});
      await p.goto(base.origin,{waitUntil:"domcontentloaded"});
      await waitVisible(p,".box-card");
      return p;
    }
    fs.mkdirSync(work,{recursive:true});
    const lin=await session(),stock=await state(lin);
    assert.ok(stock.demo===true&&stock.user===null,"Only anonymous demo instances may be tested.");
    const open=stock.batches.filter(b=>Date.parse(b.closeAt)>Date.parse(stock.now));
    const shops=new Set(["春禾苑西点部","艺嘉楼咖啡厅","悦享济忆屋","秋谷苑","夏菽苑"]);
    assert.equal(open.length,12,"Expected the twelve original, open demo batches.");
    assert.deepEqual(new Set(open.map(b=>b.storeName)),shops);
    const box=open.find(b=>b.title==="晚间面包盲盒");
    assert.equal(box.storeName,"春禾苑西点部");
    assert.ok(stock.batches.length===open.length&&box.available===1&&box.capacity===1&&box.priceCents===690);
    assert.ok(open.every(b=>b.available===b.capacity&&!b.waiting&&!b.offered&&!b.reserved&&!b.pickedUp&&!b.noShow));
    assert.ok(stock.batches.every(b=>Date.parse(b.closeAt)>Date.parse(stock.now)),"Anonymous history leak.");
    assert.ok(Date.parse(box.closeAt)-Date.parse(stock.now)>2*60*1000,"Use a newly started test database.");
    await shot(lin,"market");
    await lin.locator("#search").fill(box.title);
    assert.equal(await lin.locator(".box-card").count(),1);
    await tap(lin,"language");
    assert.equal(await lin.locator("html").getAttribute("lang"),"en");
    assert.equal(await lin.locator("#search").inputValue(),box.title);
    assert.equal(await lin.locator(".box-card h3").innerText(),"Bakery Surprise Box");
    await lin.reload();
    await waitVisible(lin,".box-card");
    assert.equal(await lin.locator("html").getAttribute("lang"),"en");
    await lin.locator("#search").fill("Bakery Surprise Box");
    await tap(lin,"language");
    assert.equal(await lin.locator("html").getAttribute("lang"),"zh-CN");
    assert.equal(await lin.locator(".box-card h3").innerText(),box.title);
    await lin.locator("#clearFilters").click();
    assert.equal(await lin.locator(".box-card").count(),open.length);
    for(const name of ["悦享济忆屋","秋谷苑","夏菽苑"]){
      await lin.locator("#search").fill(name);
      const matches=open.filter(b=>b.storeName===name);
      assert.equal(matches.length,2);
      assert.equal(await lin.locator(".box-card .store").filter({hasText:name}).count(),matches.length);
    }
    await lin.locator("#clearFilters").click();
    const shopFilter=lin.locator("#storeFilter");
    assert.equal(await shopFilter.locator("option").count(),shops.size+1);
    await shopFilter.selectOption({label:"秋谷苑"});
    assert.equal(await lin.locator(".box-card").count(),2);
    await lin.locator("#search").fill("Claypot");
    assert.equal(await lin.locator(".box-card h3").innerText(),"香菇滑鸡煲仔饭");
    await tap(lin,"language");
    assert.equal(await shopFilter.locator("option:checked").innerText(),"Qiugu Canteen");
    assert.equal(await lin.locator(".box-card h3").innerText(),"Chicken & Mushroom Claypot Rice");
    await tap(lin,"language");
    await lin.locator("#clearFilters").click();
    assert.equal(await shopFilter.inputValue(),"");
    assert.equal(await lin.locator(".box-card").count(),open.length);
    const admin=await session();
    await selectRole(admin,"admin",".metrics");
    const initial=await state(admin);
    assert.equal(initial.events.length,0,"Existing demo activity detected. Refusing to alter it.");
    assert.equal(initial.stats.pickedUp,0);
    assert.equal(initial.stats.noShows,5);
    assert.equal(initial.batches.length,open.length+5);
    assert.deepEqual(new Set(initial.stats.stores.map(s=>s.storeName)),shops);
    assert.equal(initial.batches.filter(b=>b.noShow===1).length,5);
    await selectRole(lin,"lin",".products");
    await topUp(lin);
    const bid=box.id;
    const card=`.box-card [data-action="choose"][data-id="${bid}"]`;
    await lin.locator(card).click();
    await waitVisible(lin,'[data-action="reserve"]');
    await shot(lin,"detail");
    await clickWrite(lin,`batches/${bid}/reserve`,()=>tap(lin,"reserve"));
    await waitVisible(lin,".ticket");
    assert.match(await lin.locator("#modal").innerText(),/现在可取餐/);
    await lin.locator('#modal [data-action="mine"]').click();
    await waitVisible(lin,".pickup strong");
    const paid=await state(lin),linBooking=paid.bookings.find(b=>b.batchId===bid);
    assert.equal(linBooking.status,"RESERVED");
    assert.match(await lin.locator(`#record-${bid}`).innerText(),/可取餐/);
    assert.equal(linBooking.paidCents,box.priceCents);
    assert.equal(paid.user.balanceCents,1000-box.priceCents);
    await shot(lin,"reserved");
    const zhou=await session();
    await selectRole(zhou,"zhou",".products");
    await topUp(zhou);
    await zhou.locator(card).click();
    await clickWrite(zhou,`batches/${bid}/waitlist`,()=>tap(zhou,"waitlist"));
    await waitVisible(zhou,".ticket");
    await zhou.locator('#modal [data-action="mine"]').click();
    await waitVisible(zhou,".position");
    const queued=await state(zhou),candidate=queued.bookings.find(b=>b.batchId===bid);
    assert.equal(candidate.status,"WAITING");assert.equal(candidate.position,1);
    assert.equal(candidate.pickupCode,null);
    assert.equal(queued.user.balanceCents,1000);
    await shot(zhou,"waiting");
    await tap(lin,"cancel");
    await clickWrite(lin,`bookings/${linBooking.id}/cancel`,()=>tap(lin,"cancelYes"));
    await waitVisible(lin,".empty");
    const cancelled=await state(lin);
    assert.equal(cancelled.bookings[0].status,"CANCELLED");
    assert.equal(cancelled.bookings[0].refundedCents,box.priceCents);
    assert.equal(cancelled.user.balanceCents,1000);
    await tap(lin,"history");
    await waitVisible(lin,`#record-${bid}`);
    assert.match(await lin.locator(`#record-${bid}`).innerText(),/已取消/);
    await go(lin,"market",card);
    assert.match(await lin.locator(card).innerText(),/候补/);
    // Stay in the same tab while another user releases the spot.
    await go(zhou,"market",".agenda");
    await zhou.locator(".agenda.attention").waitFor({timeout:24000});
    assert.match(await zhou.locator(".agenda").innerText(),/递补待确认/);
    await shot(zhou,"agenda-offer");
    await zhou.locator(".agenda [data-action=order]").click();
    await waitVisible(zhou,".countdown");
    const offer=(await state(zhou)).bookings[0];
    assert.equal(offer.status,"OFFERED");
    assert.equal(offer.pickupCode,null);
    await shot(zhou,"offered");
    await clickWrite(zhou,`bookings/${candidate.id}/confirm`,()=>tap(zhou,"confirm"));
    await waitVisible(zhou,".pickup strong");
    const confirmed=await state(zhou);
    assert.equal(confirmed.user.balanceCents,1000-box.priceCents);
    const code=(await zhou.locator(".pickup strong").textContent()).trim();
    assert.match(code,/^[0-9]{8}$/);
    // A paid waitlist offer is ready even while the shop is still taking orders.
    assert.ok(Date.parse(confirmed.now)<Date.parse(box.closeAt));
    await go(zhou,"market",".agenda");
    await zhou.locator(".agenda").filter({hasText:"现在可取餐"}).waitFor({timeout:24000});
    await shot(zhou,"agenda");
    await zhou.locator(".agenda [data-action=ticket]").click();
    assert.equal(await zhou.locator(".pass-code strong").innerText(),code);
    await tap(zhou,"close");
    await zhou.locator(".agenda [data-action=order]").click();
    await waitVisible(zhou,".deadline.live");
    assert.equal(Number(await zhou.locator(".deadline.live [data-until]").getAttribute("data-until")),Date.parse(box.pickupEnd));
    assert.equal((await zhou.locator(".pickup strong").textContent()).trim(),code);
    await shot(zhou,"ready");

    // Redeem another student's paid order immediately, before advancing the demo clock.
    const cake=open.find(b=>b.title==="草莓奶油切片");
    await lin.locator(`.box-card [data-action="choose"][data-id="${cake.id}"]`).click();
    await clickWrite(lin,`batches/${cake.id}/reserve`,()=>tap(lin,"reserve"));
    await waitVisible(lin,".ticket strong");
    const cakeCode=await lin.locator(".ticket strong").innerText();
    assert.match(cakeCode,/^[0-9]{8}$/);
    const bakery=await session();
    await selectRole(bakery,"bakery",".shop-card");
    await shot(bakery,"merchant");
    await go(bakery,"redeem","#redeem");
    await bakery.locator('[name="pickupCode"]').fill(cakeCode);
    await clickWrite(bakery,"pickups/redeem",()=>bakery.locator("#redeem button").click());
    await waitVisible(bakery,"#redeem-result .hint");
    await bakery.waitForFunction(()=>!document.body.classList.contains("busy"));
    assert.ok((await bakery.locator("#redeem-result").innerText()).includes(cake.title));
    const early=await state(lin),collected=early.bookings.find(b=>b.batchId===cake.id);
    assert.ok(Date.parse(early.now)<Date.parse(cake.closeAt)&&Date.parse(early.now)<Date.parse(cake.pickupStart));
    assert.equal(collected.status,"PICKED_UP");
    assert.equal(collected.pickupCode,null);
    assert.equal(early.user.balanceCents,1000-cake.priceCents);
    assert.equal(early.batches.find(b=>b.id===cake.id).available,cake.capacity-1);

    // The suggested time still triggers a reminder for Zhou's outstanding order.
    await go(bakery,"shop",".shop-card");
    await tap(bakery,"clock");
    await clickWrite(bakery,"demo/advance",()=>bakery.locator('[data-action="advance"][data-id="30"]').click());
    await bakery.waitForFunction(()=>!document.body.classList.contains("busy"));
    await tap(bakery,"close");
    await zhou.locator(".bell").click();
    const reminder=zhou.locator(".message").filter({hasText:"取餐提醒"});
    await reminder.waitFor({timeout:26000});
    assert.equal(await reminder.count(),1);
    assert.ok(!(await reminder.innerText()).includes(code));
    await reminder.locator("[data-action=order]").click();
    await waitVisible(zhou,".deadline.live");
    await go(bakery,"redeem","#redeem");
    await bakery.locator('[name="pickupCode"]').fill(code);
    // Drop just the refresh following a successful redemption. The sale receipt must survive.
    let acknowledged=false,interrupted=false;
    await bakery.route("**/api/pickups/redeem",async route=>{
      const response=await route.fetch();
      acknowledged=response.ok();
      await route.fulfill({response});
    },{times:1});
    await bakery.route("**/api/state",route=>{
      if(!acknowledged||interrupted)return route.fallback();
      interrupted=true;
      return route.abort();
    });
    await clickWrite(bakery,"pickups/redeem",()=>bakery.locator("#redeem button").click());
    await waitVisible(bakery,"#redeem-result .hint");
    await bakery.waitForFunction(()=>!document.body.classList.contains("busy"));
    assert.ok(interrupted,"Expected a lost refresh after confirmation");
    await bakery.unroute("**/api/state");

    const receipt=await bakery.locator("#redeem-result").innerText();
    assert.ok(receipt.includes("领取成功")&&receipt.includes(box.title)&&receipt.includes("已在线支付")&&receipt.includes("6.90")&&!receipt.includes(code));
    assert.equal(await bakery.locator('[name="pickupCode"]').inputValue(),"");
    await shot(bakery,"redeemed");
    await bakery.locator('[name="pickupCode"]').fill(code);
    assert.equal(await bakery.locator("#redeem-result .hint").count(),0);
    const [repeat]=await Promise.all([
      bakery.waitForResponse(r=>r.url()===base.origin+"/api/pickups/redeem"&&r.request().method()==="POST"),
      bakery.locator("#redeem button").click()
    ]);
    assert.equal(repeat.status(),409);
    assert.equal((await repeat.json()).code,"ALREADY_PICKED_UP");
    await waitVisible(bakery,"#redeem .error");
    assert.equal(await bakery.locator("#redeem-result .hint").count(),0);
    assert.equal(await bakery.locator('[name="pickupCode"]').inputValue(),"");

    assert.equal((await state(zhou)).bookings[0].status,"PICKED_UP");
    await admin.reload();await waitVisible(admin,".metrics");
    const latest=await state(admin);
    assert.equal(latest.stats.pickedUp,2);assert.equal(latest.stats.waitlistPickups,1);
    assert.ok(latest.events.length>=5);
    await shot(admin,"admin");
    await go(admin,"audit",".event-list");
    await shot(admin,"events");
    const mobile=await session(true);
    await shot(mobile,"mobile");
    await tap(mobile,"login");
    await tap(mobile,"register");
    const username="qa_"+Date.now().toString(36);
    await mobile.locator('#register [name="name"]').fill("测试同学");
    await mobile.locator('#register [name="username"]').fill(username);
    await mobile.locator('#register [name="password"]').fill("Example!"+Date.now());
    await clickWrite(mobile,"register",()=>mobile.locator("#register button").click());
    await waitVisible(mobile,".profile");
    const registered=await state(mobile);
    assert.equal(registered.user.username,username);assert.equal(registered.user.role,"STUDENT");
    await mobile.locator("#search").fill("咖啡与曲奇");
    assert.equal(await mobile.locator(".box-card").count(),1);
    await shot(mobile,"mobile-filter");
    // A newly registered account has no simulated top-up controls. Use a
    // separate demo identity for the paid mobile order and its expiry.
    assert.equal(registered.demo,false);
    await tap(mobile,"profile");
    await clickWrite(mobile,"logout",()=>tap(mobile,"logout"));
    await waitVisible(mobile,"[data-action=switch]");
    await selectRole(mobile,"chen",".products");
    const blocked=await session(true);
    await selectRole(blocked,"li",".warning");
    await shot(blocked,"cooldown");
    assert.equal((await state(blocked)).eligibility.canBook,false);
    await tap(blocked,"evidence");
    await waitVisible(blocked,".evidence");
    assert.equal(await blocked.locator(".evidence li").count(),3);
    assert.match(await blocked.locator(".restore").innerText(),/可重新申请/);
    await shot(blocked,"evidence");
    await blocked.locator(".evidence button").first().click();
    await waitVisible(blocked,".line-card:focus");
    assert.match(await blocked.locator(".line-card:focus").innerText(),/逾期未取/);
    await go(blocked,"market",".warning");

    assert.equal(await blocked.locator(".box-card button").filter({hasText:"立即预订"}).count(),0);
    await blocked.locator(".box-card button").filter({hasText:"查看详情"}).first().click();
    await waitVisible(blocked,"#modal .warning");
    await tap(blocked,"close");
    assert.deepEqual(stock.policy,{limit:3,windowDays:30,cooldownDays:7});
    assert.match(await blocked.locator(".warning").innerText(),/30 天累计 3 次/);
    // Validate eventual message delivery in the student's independent session.
    let delivered;
    const until=Date.now()+30000;
    do {
      const recent=await state(zhou);
      delivered=recent.notifications.find(n=>n.message.includes("已到店领取")||n.message.includes("取餐码已核销"));
      if(!delivered)await new Promise(resolve=>setTimeout(resolve,500));
    } while(!delivered&&Date.now()<until);
    assert.ok(delivered,"Pickup notification was not delivered within 30 seconds");
    await zhou.reload();
    await waitVisible(zhou,".bell");
    await zhou.locator(".bell").click();
    await waitVisible(zhou,".message");
    assert.ok((await zhou.locator("#main").innerText()).includes(delivered.message));
    await shot(zhou,"messages");
    await zhou.locator(".message [data-action=order]").first().click();
    await waitVisible(zhou,".line-card:focus");
    assert.match(await zhou.locator(".line-card:focus").innerText(),/已领取/);
    assert.equal(await zhou.locator(".pickup").count(),0);
    await zhou.locator(".bell").click();
    await waitVisible(zhou,".message");
    await clickWrite(zhou,"notifications/read",()=>tap(zhou,"read"));
    await zhou.waitForFunction(()=>!document.body.classList.contains("busy"));
    assert.ok((await state(zhou)).notifications.find(n=>n.id===delivered.id).read);
    // The blank form gets fresh, valid pickup times from the same server clock.
    await go(bakery,"publish","#publish");
    const title="测试烘焙组合";
    for(const [key,value] of Object.entries({
      title,description:"今日烘焙，面包两件。",capacity:"3",original:"12.00",price:"5.80"
    })) await bakery.locator(`#publish [name="${key}"]`).fill(value);
    for(const name of ["小麦","鸡蛋"])await bakery.locator(`#publish label:has(input[name="allergen"][value="${name}"])`).click();
    await tap(bakery,"language");
    assert.equal(await bakery.locator('#publish [name="title"]').inputValue(),title);
    assert.equal(await bakery.locator('#publish [name="allergen"]:checked').count(),2);
    await tap(bakery,"language");
    await shot(bakery,"publish");
    await clickWrite(bakery,"batches",()=>bakery.locator("#publish button.solid").click());
    await waitVisible(bakery,".shop-card");
    const added=(await state(bakery)).batches.find(b=>b.title===title);
    assert.ok(added&&added.available===3&&added.priceCents===580&&added.originalPriceCents===1200);
    assert.equal(added.allergens,"小麦、鸡蛋");
    await mobile.reload();
    await waitVisible(mobile,`.box-card [data-id="${added.id}"]`);
    await mobile.locator("#search").fill(title);
    assert.equal(await mobile.locator(".box-card").count(),1);
    await shot(mobile,"published");
    await mobile.locator(".box-card [data-action=choose]").click();
    await topUp(mobile,added);
    await clickWrite(mobile,`batches/${added.id}/reserve`,()=>tap(mobile,"reserve"));
    // Keep the receipt open as the other session moves beyond the pickup deadline.
    await waitVisible(mobile,".ticket strong");
    await tap(bakery,"clock");
    await clickWrite(bakery,"demo/advance",()=>bakery.locator('[data-action="advance"][data-id="60"]').click());
    await bakery.waitForFunction(()=>!document.body.classList.contains("busy"));
    await tap(bakery,"close");
    await mobile.locator("#dialogTitle").filter({hasText:"逾期未取"}).waitFor({timeout:26000});
    assert.equal(await mobile.locator("#modal .ticket strong").count(),0);
    const expired=(await state(mobile)).bookings.find(o=>o.batchId===added.id);
    assert.equal(expired.status,"NO_SHOW");
    assert.equal(expired.pickupCode,null);
    const afterSuggestion=await state(lin);
    assert.ok(Date.parse(afterSuggestion.now)>=Date.parse(cake.pickupStart));
    assert.ok(!afterSuggestion.notifications.some(n=>n.bookingId===collected.id&&n.type==="PICKUP_REMINDER"));
    await mobile.locator("#modal [data-action=order]").click();
    await waitVisible(mobile,".line-card:focus");
    await shot(mobile,"mobile-miss");
    // A change of identity in a shared cookie jar must discard the old merchant form.
    await go(bakery,"publish","#publish");
    await bakery.locator('#publish [name="title"]').fill("旧账户的草稿");
    const other=await bakery.context().newPage();
    await other.goto(base.origin);
    await waitVisible(other,".shop-card");
    await selectRole(other,"lin",".products");
    await bakery.locator(".products").waitFor({timeout:26000});
    assert.equal(await bakery.locator("#publish").count(),0);
    assert.equal((await state(bakery)).user.username,"lin");
    // Only this deliberate duplicate barcode submission may return 409.
    assert.deepEqual(problems,["409 "+base.origin+"/api/pickups/redeem"]);

    console.log("PASS FoodRescue browser checks: scoped batches, top-up, reservation payment, live waitlist and pickup agenda, cancellation refund, confirmation, immediate and later redemption, audit, registration, mobile layout, cooldown evidence, duplicate rejection, JMS reminder, current and historical order links and batch publishing with allergens.");
  } finally {
    await browser.close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1});
