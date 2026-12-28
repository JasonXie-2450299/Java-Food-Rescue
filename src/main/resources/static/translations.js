// The server stores demo content and system messages in Chinese. Keep the API
// values intact and translate only known strings when rendering the English UI.
const demo = {
  "春禾苑西点部": "Chunhe Bakery",
  "嘉定校区 · 春禾苑二楼": "Jiading Campus · Chunhe Canteen, 2F",
  "艺嘉楼咖啡厅": "Yijia Café",
  "嘉定校区 · 艺嘉楼": "Jiading Campus · Yijia Building",
  "悦享济忆屋": "Yuexiang Jiyi Café",
  "嘉定校区 · 济忆广场": "Jiading Campus · Jiyi Square",
  "海盐卷与黄油可颂": "Sea Salt Roll & Croissant",
  "一只海盐面包卷配一只黄油可颂，当日烘焙，成对装袋。": "A freshly baked sea salt roll and a butter croissant, packed together.",
  "桂花拿铁与司康": "Osmanthus Latte & Scone",
  "一杯桂花拿铁搭配一枚原味司康，饮品取餐时制作。": "A plain scone with an osmanthus latte, made when you collect your order.",
  "秋谷苑": "Qiugu Canteen",
  "嘉定校区 · 秋谷苑食堂": "Jiading Campus · Qiugu Canteen",
  "香菇滑鸡煲仔饭": "Chicken & Mushroom Claypot Rice",
  "香菇与嫩鸡腿肉铺在煲仔饭上，配时蔬和酱汁，打包成单人份。": "Claypot rice with shiitake mushrooms, tender chicken, greens and sauce. Serves one.",
  "葱油拌面配素鸡": "Scallion Noodles & Braised Tofu",
  "秘制葱油拌面配三片卤素鸡，葱油和酱汁单独装。": "Shanghai-style noodles and three slices of braised pressed tofu. Scallion oil and sauce are packed separately.",
  "夏菽苑": "Xiashu Canteen",
  "嘉定校区 · 朋园 7 号楼": "Jiading Campus · Pengyuan Hall 7",
  "油泼鸡饭": "Chili Oil Chicken Rice",
  "葱香油泼鸡块搭配白米饭和青菜，带少许辣味。": "Chicken with scallions and hot chili oil, served with steamed rice and greens. Mildly spicy.",
  "番茄鸡蛋炒饭": "Tomato & Egg Fried Rice",
  "番茄丁、嫩炒鸡蛋与米饭同炒，撒少许葱花，单人份。": "Rice stir-fried with diced tomatoes and soft scrambled eggs, topped with scallions. Serves one.",
  "小林": "Lin",
  "小周": "Zhou",
  "小陈": "Chen",
  "小李": "Li",
  "学生": "Student",
  "商家": "Merchant",
  "未取示例": "Missed pickup demo",
  "冷却示例": "Cooldown demo",
  "管理员": "Admin",
  "运营管理员": "Admin",
  "运营": "Operations",
  // Historical pickup reminders keep their original locations.
  "校园面包房": "Campus Bakery",
  "南门咖啡店": "South Gate Café",
  "学苑路 · 一食堂东侧": "Xueyuan Rd · East of Dining Hall 1",
  "南门广场 · 图书馆对面": "South Gate Plaza · Opposite the library",
  "晚间面包盲盒": "Bakery Surprise Box",
  "可颂、盐面包、软欧包中随机组合 2 至 3 件，当日烘焙。": "Two or three freshly baked items, chosen from croissants, salted rolls and soft European-style breads.",
  "照烧鸡腿便当": "Teriyaki Chicken Bento",
  "照烧鸡腿搭配米饭和两款时蔬，配菜随当天供应调整。": "Teriyaki chicken thigh with rice and two seasonal vegetables. Sides vary daily.",
  "咖啡与曲奇双享盒": "Coffee & Cookies",
  "一杯冰美式或拿铁，搭配两块手作曲奇。": "An iced Americano or a latte with two homemade cookies.",
  "草莓奶油切片": "Strawberry Cream Cake",
  "鲜奶油海绵蛋糕与当季草莓，口味随机。": "A slice of sponge cake with whipped cream and fresh strawberries. Flavors vary.",
  "时令鲜果拼盘": "Seasonal Fruit Platter",
  "三种当季水果的小份组合，具体品种请向门店确认。": "A small portion of three seasonal fruits. Ask the store about today's selection.",
  "田园轻食沙拉": "Garden Salad",
  "生菜、玉米、樱桃番茄与当日轻食搭配，酱汁分装。": "Lettuce, corn and cherry tomatoes with today's sides. Dressing comes separately.",
  "往期面包组合": "Past Bakery Box",
  "演示历史记录": "Sample order history"
};

const demoText = value => Object.hasOwn(demo, value) ? demo[value] : value;

const messages = {
  "请先登录": "Please sign in first.",
  "请重新登录": "Please sign in again.",
  "当前账号没有该操作权限": "This account does not have permission to do that.",
  "当前账号没有操作权限。": "This account does not have permission to do that.",
  "用户名或密码有误": "Incorrect username or password.",
  "该用户名已存在": "This username is taken.",
  "模拟充值仅在演示环境可用": "Simulated top-ups are only available in demo mode.",
  "仅限演示账号": "Only demo accounts can do that.",
  "仅限演示管理员": "Only the demo admin can do that.",
  "每次可推进 1 分钟至 7 天": "Advance the clock by 1 minute to 7 days at a time.",
  "演示功能已关闭": "Demo mode is off.",
  "会话已刷新，请重新加载页面": "Your session has changed. Reload the page.",
  "请检查必填项、长度、时间和数字格式": "Check required fields, text lengths, times and number formats.",
  "记录已存在，请刷新后确认": "This record already exists. Refresh to check it.",
  "服务未能完成操作，请刷新重试": "The request failed. Refresh and try again.",
  "预订价不能高于原价": "The booking price cannot exceed the original price.",
  "预订截止时间须晚于现在，推荐取餐时间不得早于预订截止时间，取餐截止时间须晚于推荐取餐时间": "Set a future booking cutoff. The suggested pickup time must be at or after the cutoff and before the pickup deadline.",
  "开始预订时间须早于预订截止时间": "Bookings must open before they close.",
  "单次充值金额为 ¥1 至 ¥500。": "Each top-up must be between ¥1 and ¥500.",
  "钱包余额最多为 ¥2000。": "Your wallet can hold up to ¥2,000.",
  "钱包余额不足，请先充值。": "Insufficient balance. Top up your wallet first.",
  "钱包充值": "Wallet top-up",
  "找不到该批次。": "Batch not found.",
  "该批次尚未开始预订。": "Bookings have not opened for this batch yet.",
  "你已参与过该批次，请查看我的预订。": "You already have a record for this batch. Check My bookings.",
  "还有可订份数，请直接预订。": "Portions are available. Book directly.",
  "本批次已售罄，可以选择加入候补。": "This batch is sold out. You can join the waitlist.",
  "已超过可取消时间，请按时领取。": "The cancellation deadline has passed. Please pick up on time.",
  "这条记录已结束，无法取消。": "This booking has ended and cannot be canceled.",
  "只能下架本店的批次。": "You can only withdraw batches from your own store.",
  "取餐时段已结束，无需下架。": "Pickup has ended. You do not need to withdraw this batch.",
  "只能删除本店的批次。": "You can only delete batches from your own store.",
  "该批次仍在进行中，请先下架。": "This batch is still active. Withdraw it first.",
  "只能编辑本店的批次。": "You can only edit batches from your own store.",
  "已有学生预订或候补，只能修改介绍或增加份数。请返回后重新编辑。": "Students have booked or joined the waitlist. You can only edit the description or add portions. Reopen the form to continue.",
  "只能重新上架本店的批次。": "You can only relist batches from your own store.",
  "该批次无法重新上架，请刷新列表。": "This batch cannot be relisted. Refresh the list.",
  "当前没有可确认的递补资格。": "There is no waitlist offer to confirm.",
  "请输入 8 位数字取餐码。": "Enter an 8-digit pickup code.",
  "取餐码不存在。": "Pickup code not found.",
  "只能核销本店的预订。": "You can only verify pickups for your own store.",
  "该订单已领取，不能重复核销。": "This order has already been picked up.",
  "取餐码已失效。": "This pickup code is no longer valid.",
  "当前不在取餐时段内。": "The pickup window is closed.",
  "该预订已无法核销。": "This booking is no longer valid for pickup.",
  "找不到该预订。": "Booking not found.",
  "只能操作本人的预订。": "You can only manage your own bookings.",
  "商家已下架该批次。": "The store has withdrawn this batch.",
  "已过预订截止时间。": "Bookings have closed.",
  "商家已下架": "Withdrawn by the store",
  "已退出候补": "Left the waitlist",
  "已放弃递补资格": "Waitlist offer declined",
  "已取消预订": "Booking canceled",
  "逾期未取": "Missed pickup",
  "取餐时段结束，未到店领取": "You missed the pickup window.",
  "未取餐冷却限制": "Booking paused after missed pickups",
  "预订已截止": "Bookings closed",
  "递补确认超时": "Offer deadline passed",
  "预订成功，请在取餐时段到店领取。": "Booking confirmed. Collect your order during the pickup window.",
  "递补已确认，请在取餐时段到店领取。": "Waitlist offer accepted. Collect your order during the pickup window.",
  "预订成功，现在即可凭码取餐。": "Booking confirmed. Show your code to collect now.",
  "递补已确认，现在即可凭码取餐。": "Offer accepted. Show your code to collect now.",
  "已到店领取，取餐码已核销。": "Pickup complete. The code has been used.",
  "商家已下架该餐品，你的预订或候补已取消，不计入未取餐次数。": "The store withdrew this item. Your booking or waitlist entry was canceled. This won't count as a missed pickup.",
  "已取消预订。取餐已开始，本次不退款，不计入未取餐次数。": "Booking canceled. Pickup had already started, so no refund is due. This won't count as a missed pickup.",
  "已取消预订。已到推荐取餐时间，本次不退款，不计入未取餐次数。": "Booking canceled at or after the suggested pickup time. No refund is due. This won't count as a missed pickup."
};

// Match complete server templates only. Keep the recorded Beijing times,
// currency amounts and merchant-provided names as plain text.
const templates = [
  [/^充值 (¥\d+[.,]\d{2}) 已到账，当前余额 (¥\d+[.,]\d{2})。$/, (amount, balance) => `Top-up of ${amount} received. Your balance is ${balance}.`],
  [/^退款 (¥\d+[.,]\d{2}) 已到账钱包。$/, amount => `Your refund of ${amount} is in your wallet.`],
  [/^已加入候补，排队序号为 (\d+)。$/, number => `You joined the waitlist with queue number ${number}.`],
  [/^(已退出候补|已放弃递补资格|已取消预订)。$/, reason => messages[reason] + "."],
  [/^候补资格已失效，原因是(未取餐冷却限制|预订已截止|递补确认超时)。$/, reason => `Waitlist entry expired. ${messages[reason]}.`],
  [/^已为你保留一份，请在 ([\d-]+ [\d:]+) 前确认。$/, time => `A portion is on hold for you. Confirm by ${time} (Beijing time).`],
  [/^取餐已开始，请在北京时间 ([\d-]+ [\d:]+) 前到(.+)出示取餐码领取。$/, (time, store) => `Pickup is open. Show your code at ${demoText(store)} by ${time} (Beijing time).`],
  [/^已到推荐取餐时间，请在北京时间 ([\d-]+ [\d:]+) 前到(.+)出示取餐码领取。$/, (time, store) => `It’s the suggested pickup time. Show your code at ${demoText(store)} before ${time} (Beijing time).`],
  [/^取餐时段已结束，未按时领取。本轮累计未取餐 (\d+) 次，无法到店时请提前取消。$/, count => `You've missed ${count} ${count==="1"?"pickup":"pickups"} this round. Please cancel in advance if you can't make it.`],
  [/^取餐时段已结束，未按时领取。本轮恢复申请时间为 ([\d-]+ [\d:]+)。$/, time => `You missed the pickup window. You can book again at ${time} (Beijing time).`],
  [/^多次未取餐，暂停新申请。恢复时间为 ([\d-]+ [\d:]+)。$/, time => `Bookings are paused after repeated missed pickups. You can book again at ${time} (Beijing time).`]
];

export function translate(value) {
  if (typeof value !== "string") return value;
  if (Object.hasOwn(demo, value)) return demo[value];
  const event = /^【(.+)】(.+)$/s.exec(value);
  const body = event ? event[2] : value;
  const title = event ? demoText(event[1]) + " · " : "";
  if (Object.hasOwn(messages, body)) return title + messages[body];
  for (const [pattern, format] of templates) {
    const match = pattern.exec(body);
    if (match) return title + format(...match.slice(1));
  }
  return value;
}
