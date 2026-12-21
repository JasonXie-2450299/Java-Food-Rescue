# V1 本地验收记录

验证使用 JDK 24.0.2、Java 17 编译目标、H2 和进程内 ActiveMQ Artemis。下列用例名从本次 Maven Surefire 报告提取，共 12 项，无失败、错误或跳过。策略用例内含 23 个独立断言。

| 测试类 | 方法 | 结果 |
| --- | --- | --- |
| BookingEngineTest | `cancelHandsOffInOrderAndALateConfirmationCannotStealTheNextOffer` | 通过 |
| BookingEngineTest | `thirdMissAcrossStoresRevokesPendingClaimsButKeepsConfirmedOrdersUntilRecovery` | 通过 |
| BookingEngineTest | `offerDeadlineIsCappedAtCloseAndPendingEntriesExpireOnlyOnce` | 通过 |
| BookingEngineTest | `anUncollectedOrderExpiresAtPickupEndEvenWithoutTheScheduledSweep` | 通过 |
| BookingEngineTest | `twentyConcurrentStudentsCompeteForOneBox` | 通过 |
| BookingEngineTest | `cancellationReassignmentAndTheirOutboxRowsRollBackTogether` | 通过 |
| BookingEngineTest | `onlyTheIssuingStoreCanRedeemAnActiveCodeOnceWithinTheWindow` | 通过 |
| ApiIntegrationTest | `noShowAcrossStoresAndRecovery` | 通过 |
| ApiIntegrationTest | `sessionAndRoles` | 通过 |
| ApiIntegrationTest | `jmsNotificationDeliveredAndDeduplicated` | 通过 |
| ApiIntegrationTest | `traderPublicationAndOwnership` | 通过 |
| ApiIntegrationTest | `policyEdges` | 通过 |

## 另外两项运行检查

1. 使用隔离的内存数据库和多份独立浏览器会话，在 Chrome 中完成学生注册、预订、加入候补、取消、确认、核销、重复核销被拒、消息已读、商家发布、管理员统计和移动端冷却提示检查。
2. 在独立的 H2 文件目录中启动打包好的应用，保存预订并等到 JMS 站内通知后停止再启动。订单编号、有效取餐凭证、通知和库存均保持一致，示例数据未重复生成。

在 Windows 本地运行了真正的应用和消息代理。容器编排文件已检查 YAML 结构，本机没有 Docker 运行环境，MySQL 和容器组合有待实测。没有运行真实支付、JTA 或外部负载压测。

## 操作截图

[首页](screenshots/market.png)　[商家工作台](screenshots/merchant.png)　[候补确认](screenshots/offered.png)　[过期冷却](screenshots/cooldown.png)　[商家发布](screenshots/publish.png)　[核销结果](screenshots/redeemed.png)　[消息](screenshots/messages.png)　[管理员](screenshots/admin.png)
