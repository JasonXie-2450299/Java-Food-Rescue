# FoodRescue 1.1 本地验收记录

Windows 上使用 JDK 24.0.2，以 Java 17 为编译目标，运行 H2 和内嵌 ActiveMQ Artemis。Maven Surefire 报告共 21 个用例，失败、错误与跳过均为 0。下表根据本次报告生成。冷却策略的 29 个断言已包含在 policyEdges 用例中。

## 关键场景

| 场景 | 观察结果 |
| --- | --- |
| 20 名学生并发申请最后一份 | 仅 1 笔预订成立，只有 1 条预订成功事件 |
| 空闲扫描与新预订 | 准备 100 笔已取消的历史订单。空闲扫描加载 0 个订单实体和 0 个批次实体，预订新批次时仅加载目标批次，未加载历史订单实体 |
| 跨店冷却 | 同一学生触发限制时，返回对应的 3 个订单编号。确认、排队、预订均需重新校验。停机跨过整个冷却期后，旧候补不会复活 |
| 提醒投递 | 重复扫描和重复消费只有 1 条取餐提醒。错过整个领取时段、核销后送达或领取时间已经截止均无过时提醒 |
| 消息已读 | 指定当前列表中的编号，后到的消息及其他学生的通知仍未读 |

上述加载数量来自 Hibernate 的实体加载统计，无法据此推断数据库实际读取的行数或线上吞吐量。

## Maven 测试

| 测试类 | 方法 | 结果 |
| --- | --- | --- |
| BookingEngineTest | `cancelHandsOffInOrderAndALateConfirmationCannotStealTheNextOffer` | 通过 |
| BookingEngineTest | `thirdMissAcrossStoresRevokesPendingClaimsButKeepsConfirmedOrdersUntilRecovery` | 通过 |
| BookingEngineTest | `aDelayedSweepCannotReviveAQueueAfterAnEntireCooldown` | 通过 |
| BookingEngineTest | `offerDeadlineIsCappedAtCloseAndPendingEntriesExpireOnlyOnce` | 通过 |
| BookingEngineTest | `anUncollectedOrderExpiresAtPickupEndEvenWithoutTheScheduledSweep` | 通过 |
| BookingEngineTest | `twentyConcurrentStudentsCompeteForOneBox` | 通过 |
| BookingEngineTest | `cancellationReassignmentAndTheirOutboxRowsRollBackTogether` | 通过 |
| BookingEngineTest | `onlyTheIssuingStoreCanRedeemAnActiveCodeOnceWithinTheWindow` | 通过 |
| BookingEngineTest | `sweepAndReserveDoNotHydrateUnrelatedHistory` | 通过 |
| ApiIntegrationTest | `noShowAcrossStoresAndRecovery` | 通过 |
| ApiIntegrationTest | `sessionAndRoles` | 通过 |
| ApiIntegrationTest | `readingASnapshotLeavesLaterAndOtherStudentsMessagesUnread` | 通过 |
| ApiIntegrationTest | `jmsNotificationDeliveredAndDeduplicated` | 通过 |
| ApiIntegrationTest | `rankIsPerBatchAndExcludesPromotedAndWithdrawnStudents` | 通过 |
| ApiIntegrationTest | `traderPublicationAndOwnership` | 通过 |
| ApiIntegrationTest | `guestSeesOpenBatchesAndStudentsKeepOnlyTheirOwnHistory` | 通过 |
| ApiIntegrationTest | `policyEdges` | 通过 |
| PickupRemindersTest | `redemptionSuppressesAnUndeliveredReminder` | 通过 |
| PickupRemindersTest | `lateDeliveryIsSuppressedEvenBeforeTheExpiryJobRuns` | 通过 |
| PickupRemindersTest | `jumpingAcrossTheWholeWindowDoesNotInviteALatePickup` | 通过 |
| PickupRemindersTest | `repeatedScansAndJmsRedeliveryCreateOnlyOnePersonalReminder` | 通过 |

## 成品验证

- **Chrome 多会话**　使用 scripts/browser-test.py 启动独立内存库，验证游客可见批次、学生注册、预订、候补、取消、递补、提醒、核销、重复核销拦截、消息已读、发布与管理统计。手机视口为 390 × 844，桌面视口为 1440 × 950。
- **连接中断与账号变化**　核销成功后拦截一次状态刷新，页面仍保留正确的店内收款金额和餐品。手机端保持取餐凭证弹窗打开，另一会话推进到取餐结束后，弹窗隐藏失效凭证并能转到对应历史订单。切换同一浏览器会话的身份后，原商家草稿退出页面。
- **文件库重启**　scripts/restart-check.py 在临时目录内两次启动打包好的应用。确认同一笔预订、取餐码和两条通知的编号保持一致，第二次启动后可继续推进时钟，未生成重复提醒。受限沙箱内第二次写入曾报 H2 只读，使用普通 Windows 权限在独立目录复测通过。
- **运行范围**　未在 Docker 与 MySQL 组合上执行测试。未接入真实支付或学校统一认证。未做外部负载压测。

## 页面截图

[首页](screenshots/market.png) · [递补待办](screenshots/agenda-offer.png) · [候补确认](screenshots/offered.png) · [取餐待办](screenshots/agenda.png) · [取餐倒计时](screenshots/ready.png) · [消息直达订单](screenshots/messages.png)

[首次未取餐](screenshots/mobile-miss.png) · [冷却提示](screenshots/cooldown.png) · [触发记录](screenshots/evidence.png) · [商家工作台](screenshots/merchant.png) · [商家发布](screenshots/publish.png) · [核销回执](screenshots/redeemed.png) · [管理员看板](screenshots/admin.png)
