# V3.23.1 家辉教学教研中台接入手册

学生交卷和老师批改由中台完成。中台在批改事务提交后推送一次包含逐题成绩的工单快照。老师打开保分报告按钮，应用通过该工单 ID 读取已同步的成绩，生成家长双面 A4、教师三页讲评和家长 H5。

## 先选接入方式

| 目标 | 对接入口 | 成绩存储 |
|---|---|---|
| 在中台工单里打开报告 | FastAPI 服务，通过员工网关同源挂载 `/baofen/` | 自建服务的持久卷 |
| 将工单推到现有独立站 | 服务端向 `https://baofen.jhss.vip/api/middle-platform-sync` 发送签名请求 | 已初始化的 EdgeOne Blob |

两套服务不自动互通。工单推送和报告查询要指向同一套服务。独立站只允许同源页面嵌入，不要把它的公网地址直接填到跨域 iframe 中。

### 在中台嵌入报告

1. 从仓库根目录启动服务。按 [README](../README.md) 配置 [部署环境变量](../middle_platform_kit/deploy/.env.example)，执行 `docker compose up -d --build`，检查 `http://127.0.0.1:8765/healthz`。中台部署无需 V3.22 私有 ZIP，也无需运行 EdgeOne 打包脚本。
2. 用[网关模板](../middle_platform_kit/deploy/nginx.conf.example)对接公司的员工鉴权服务。替换模板中的鉴权地址和密钥占位符。员工工作台走同源网关，后端工单推送使用保分服务的内网接口，避免把员工登录页当作回调地址。
3. 先用[合成工单](../middle_platform_kit/samples/test_payloads.json)中的 `case_1_december_math_admitted` 在预发布验收。只发送该字段对应的对象，按 [OpenAPI](../middle_platform_kit/schemas/openapi_middle_platform.yaml) 签名。检查首次导入、同修订重送、更新修订及按原工单 ID 查询。
4. 在工单行接入 [GuaranteeReportButton](../middle_platform_kit/frontend_react/GuaranteeReportButton.tsx)，独立后台页使用 [EvaluationGuaranteePage](../middle_platform_kit/frontend_react/EvaluationGuaranteePage.tsx)。`VITE_BAOFEN_BASE_URL` 默认是 `/baofen`。用测试教师打开工单，核对学生、卷次和小分，再检查两版 PDF 和家长手机页。

在本地安装 Python 依赖、Node.js、Playwright 和 Chromium 后，可执行 `node tests/work-order-browser.cjs`。该测试使用临时 SQLite 数据库和合成工单，可通过 `CHROME_PATH` 指定 Chrome。公司的真实登录、网关和消息队列需在预发布另行验收。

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

## FastAPI 网关与三类请求

- **员工工作台**。中台员工同源挂载 `/baofen/`，网关验证登录并按工作区授权，覆盖 `X-JHSS-Staff-Key` 和 `X-JHSS-Staff-Role`。普通教师使用报告和录分，月份白名单变更需经管理员角色。浏览器代码里没有网关密钥。预发布先检查公开域名无法直通员工 API。
- **机器推送**。优先配置 `JHSS_MP_WEBHOOK_SECRET`。发送 `X-JHSS-Timestamp`（Unix 秒）、`X-JHSS-Signature`（用密钥签名时间戳、点号、UTF-8 HTTP 原始请求体，再编码为十六进制）。两端时间偏差最多 300 秒。如显式配置了 `JHSS_MP_API_TOKEN`，可使用 Bearer 方式并省略签名头。已提供签名头的请求必须通过 HMAC。凭据从公司密钥库注入。
- **家长 H5**。公开独立 `share.html`、它依赖的静态文件与 `GET /api/share-plan?id=…`。短链按单份报告授权，并带有效期。存储和返回都执行家长字段白名单。教师版逐题分数、回收系数、内部诊断、名单查询和创建分享接口仍走员工网关。

## 两套服务的接口对照

下表列出服务端原始路径。中台浏览器访问 FastAPI 时，在路径前加网关挂载前缀 `/baofen`。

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

现有独立站使用七天签名 Cookie 区分教师和组长。查询工单和读取配置需要员工登录，修改配置需要组长会话。机器签名仅用于 POST 推送。

- EdgeOne 接收端使用 `JHSS_MP_HMAC_SECRET`，长度至少 32 个字符，仅接受 HMAC-SHA256。发送端用同一密钥，将时间戳原文、英文句点、UTF-8 原始请求体按顺序拼接后签名，十六进制结果放入 `X-JHSS-Signature`，Unix 秒放入 `X-JHSS-Timestamp`。时钟偏差不超过 300 秒。此接口不接受 Bearer。
- [补偿脚本](../middle_platform_kit/backend_sync/middle_platform_pull_sync.py)在发送端读取 `JHSS_MP_WEBHOOK_SECRET`。对接独立站时，配置为与上述接收端相同的密钥值。设置 `BAOFEN_WEBHOOK_ENDPOINT=/api/middle-platform-sync`。密钥由双方通过内部密钥库配置。
- 独立站单次请求体上限为 1,000,000 字节，批次限 1 至 200 条。检查返回的 `summary` 和每项 `results`，分别处理跳过、重复及错误记录。请勿向正式站发送演示工单。
- GitHub 只提供源码、教学种子和合成测试。学生成绩、分享快照、环境密钥和旧的私有发布包均单独保管。

## 发布前验证

- 中台批改提交后，用测试教师点同一工单的保分报告，确认所选学生、卷和修订正确，并能下载两版 PDF。
- 两个同名学生、十一月晚批、提前建十二月卷、重复及乱序修订，均使用合成工单验证。
- 用公司预发布网关确认员工权限、管理员白名单、Webhook 密钥、家长域及实际 Blob 读写策略。家长链接在未登录的手机浏览器上读，过期链接拒绝访问。
