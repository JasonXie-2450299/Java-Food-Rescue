# FoodRescue V1 的实现与课堂演示

## 运行边界

V1 使用 Spring Boot 3.5.7 装配 Java 17 Web 应用。一个可执行 JAR 包含静态页面、Spring MVC 控制器、服务层、Hibernate、H2 驱动及 ActiveMQ Artemis。浏览器调用服务端接口，价格、身份、剩余量和资格均由服务端决定。界面通过定时读取状态和操作后的立即刷新同步。

```mermaid
flowchart TD
  UI[浏览器] -->|Session 与 JSON| API[Spring MVC]
  API --> Guard[角色切面与请求校验]
  Guard --> Core[预订服务 BookingEngine]
  Timer[到期扫描器] --> Core
  Core -->|同一数据库事务| DB[(批次、预订与事件)]
  DB -->|读取待发事件| Relay[Outbox]
  Relay -->|JMS 事件编号| Queue[Artemis 队列]
  Queue -->|异步监听| Notice[去重并写站内消息]
  Notice --> DB
  API --> Dashboard[按角色投影的查询服务]
  Dashboard --> DB
```

## 关键业务规则

- 每个学生每批次最多一条记录。直接预订生成八位取餐码。取消、过期、核销后该码失效，数据库保留唯一性，页面只向当前预订者提供有效码。
- 可申请数量等于发布量减去待确认、已预订和已领取的合计。截止时可申请数量归零。候补排位不占用名额，待确认资格占用一个名额。
- 取消与授予候补资格在一个事务中完成。先按批次内递增的排队编号选择队首，按较早的“当前时间加 5 分钟”和“预订截止时间”设置期限。用户等待期间没有连接或事务一直占用。
- 到达截止时刻即拒绝确认。取餐区间含开始、不含结束。扫描器约每 5 秒执行一次，写入前再次按服务器时钟处理逾期。冷却期间仍可使用其他已确认订单的取餐码。
- 小陈和小李是专门的跨店历史示例。运营看板包括初始化的 5 笔未取订单，累计发布分母含正在进行的批次。候补领取必须同时满足来源为候补且已核销。

## 事务与通知

`BookingEngine` 以 READ_COMMITTED 隔离级别运行，通过 `Gate` 表的单行写锁串行化分配操作。锁在事务提交或回滚时释放。这一选择便于单校区演示跨店冷却、递补和核销的一致性。它会限制吞吐量，每次分配仍会扫描历史数据。扩容时可按学生及批次建立有序锁定和索引查询，配合冷却状态快照。

学生的无效请求可能正好撞上超时。服务先结算已经生效的时间变化，再检查请求。业务拒绝保留合法的过期结算，数据库或其他系统异常则回滚整个事务。核销还检查带状态条件的 UPDATE 影响行数。

预订状态和事件在同一数据库事务提交。`Outbox` 轮询未确认的事件，将编号交给 JMS，超过 15 秒未确认的事件会重新投递。监听器锁住事件，通过投递标志和通知表唯一约束防止重复写入，并忽略已经失效的邀请。内嵌消息代理本身不持久化，数据库事件提供补发依据。消息代理短暂离线时预订仍可生效，通知稍后补送。

早期设计稿列出的 WildFly、XA 两阶段提交与 Topic 是可选演进方向。V1 使用 Tomcat、数据库本地事务、持久化事件表和 JMS Queue。能演示的是数据库内的共同回滚和消息重试，不应宣称已实现 JTA 跨资源提交。没有接入真实支付或学校统一认证。

## 如何验证

| 操作 | 可复核内容 |
| --- | --- |
| `mvn test` | 7 个预订服务集成用例与 5 个 API、消息和策略用例。策略用例内含 23 项边界断言 |
| `mvn package` | 执行测试后生成 `target/foodrescue.jar` |
| `python scripts/restart-check.py` | 用临时文件数据库启动两次，核对同一条预订、取餐凭证和异步通知 |
| `GET /openapi.json` | 可直接下载或导入支持 OpenAPI 3 的工具，查看请求、会话和响应结构 |

### 浏览器自动化

需要 Node.js、Playwright 和 Chrome，测试脚本只接受本机非默认端口和空白测试数据。以下命令仅用于全新的临时内存库。切勿把测试脚本指向正在使用的实例。

第一个 PowerShell 窗口启动隔离实例。

```powershell
java -jar target/foodrescue.jar --server.port=18081 "--spring.datasource.url=jdbc:h2:mem:browser;DB_CLOSE_DELAY=-1" --foodrescue.demo=true
```

第二个窗口在仓库根目录执行。若已有可用的 Playwright，省略安装步骤。

```powershell
npm install --prefix work/browser-tools --no-save playwright
$env:NODE_PATH = (Resolve-Path work/browser-tools/node_modules).Path
$env:BASE_URL = 'http://127.0.0.1:18081'
$env:FOODRESCUE_E2E = 'isolated'
node scripts/browser-check.cjs
```

脚本运行后检查 `work/ui-*.png`，第一个窗口按 Ctrl+C 停止实例。重新执行测试前需要停止再启动，以创建全新的测试库。
