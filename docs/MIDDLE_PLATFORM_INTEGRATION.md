# V3.7 家辉教学教研中台接入手册

学生交卷和老师批改由中台完成。中台在批改事务提交后推送一次包含逐题成绩的工单快照。老师打开保分报告按钮，应用通过该工单 ID 读取已同步的成绩，生成家长双面 A4、教师三页讲评和家长 H5。

## 准入和考试归属

| 字段 | 规则 |
|---|---|
| 产品线 | 字符串 `350848578677248000`；可以在 `productLineIds` 数组中提交同一 ID |
| 考试类型 | `STAGE` |
| 年级 | 字符串 `910000000000000002` |
| 批改、有效性 | `reviewStatus=COMPLETED` 且 `validity` 无 INVALID |
| 学科 | 语文、数学、英语、物理或化学 |
| 月份 | 默认 `2026-12`，由管理员修改。显式考试月份或考试时间优先，再看试卷名称、建卷时间。批改完成时间仅用于修订顺序 |

十一月建卷、十二月才批完且没有十二月考试证据的工单拦截。十一月底提前创建明确标明十二月的试卷时可放行。为所有雪花 ID 传字符串，以免 JavaScript 发送端提前舍入。试卷映射只用于受管的中台试卷，13 套官方卷不会被接入接口改写。同名未带唯一标识的学生按工单分开。

## 网关与三类请求

- **员工工作台**。中台员工同源挂载 `/baofen/`，网关验证登录并按工作区授权，覆盖 `X-JHSS-Staff-Key` 和 `X-JHSS-Staff-Role`。普通教师使用报告和录分，月份白名单变更需经管理员角色。浏览器代码里没有网关密钥。预发布先检查公开域名无法直通员工 API。
- **机器推送**。优先配置 `JHSS_MP_WEBHOOK_SECRET`。发送 `X-JHSS-Timestamp`（Unix 秒）、`X-JHSS-Signature`（用密钥签名时间戳、点号、UTF-8 HTTP 原始请求体，再编码为十六进制）。两端时间偏差最多 300 秒。如显式配置了 `JHSS_MP_API_TOKEN`，可使用 Bearer 方式并省略签名头。已提供签名头的请求必须通过 HMAC。凭据从公司密钥库注入。
- **家长 H5**。公开独立 `share.html`、它依赖的静态文件与 `GET /api/share-plan?id=…`。短链按单份报告授权，并带有效期。存储和返回都执行家长字段白名单。教师版逐题分数、回收系数、内部诊断、名单查询和创建分享接口仍走员工网关。

| 操作 | FastAPI | EdgeOne |
|---|---|---|
| 工单推送 | POST `/api/middle-platform/work-order-graded` | POST `/api/middle-platform-sync` |
| 批量工单 | POST `/api/middle-platform/work-orders/batch` | POST `/api/middle-platform-sync?op=batch` |
| 工单查询 | GET `/api/middle-platform/lookup?workOrderId=…` | GET `/api/middle-platform-sync?op=lookup&workOrderId=…` |
| 白名单与同步日志 | GET/PUT `/api/middle-platform/config` | GET/PUT `/api/middle-platform-sync?op=config` |

## 回调、争议改分与补偿

传完整 `questionScores[]` 和 `reviewedAt`。选用 ISO 8601 带时区，例如 `2026-12-15T09:30:00+08:00`。整份同修订重送不会增加记录。旧修订不覆盖新批改，同一修订的内容发生冲突应让上游重新发有新时间的完整快照。0 分要明确传 0，未知小分留待中台补齐。小题结构使用 `subQuestions`，父题合计无须教师再次录入。

TypeScript 和 Java 示例在 `middle_platform_kit/backend_sync/`。生产中应将 HTTP 失败交给中台现有队列处理，每次重试重新生成签名。补偿脚本需要显式 `MP_BASE_URL`、`MP_AUTH_HEADER`、`BAOFEN_BASE_URL` 及机器凭据。连接 EdgeOne 时再设置 `BAOFEN_WEBHOOK_ENDPOINT=/api/middle-platform-sync`。可先用 `DRY_RUN=1` 加合成数据核对中台详情结构。详情接口的字段映射由技术团队用预发布数据确认。

## 自有网站部署边界

`jhss-baofen.online` 的既有成绩保留在现有 EdgeOne Blob。新包沿用原状态键，通过受信员工网关读取；原站实际网关身份和家长域路由需在预发布接通。GitHub 提交只含实现、教学种子与合成测试。私有 SQLite、学生导入文件、分享快照和各环境密钥分别备份。提交仓库和部署网站是两次独立操作。

## 发布前验证

- 中台批改提交后，用测试教师点同一工单的保分报告，确认所选学生、卷和修订正确，并能下载两版 PDF。
- 两个同名学生、十一月晚批、提前建十二月卷、重复及乱序修订，均使用合成工单验证。
- 用公司预发布网关确认员工权限、管理员白名单、Webhook 密钥、家长域及实际 Blob 读写策略。家长链接在未登录的手机浏览器上读，过期链接拒绝访问。
