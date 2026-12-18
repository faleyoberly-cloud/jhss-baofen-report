# 家辉高中私塾 · 高三保分报告系统 V3.23.1

家辉教研中台批改测评工单后推送逐题分数。保分系统自动校验、匹配和汇总。老师从工单点「保分报告」，直接进入同一份成绩的双面 A4 家长报告、三页教师讲评版及家长手机分享。

**接入教研中台**　请先看[中台接入手册](docs/MIDDLE_PLATFORM_INTEGRATION.md)。将保分报告嵌入工单时，使用仓库里的 FastAPI 服务、同源网关和 [React 组件](middle_platform_kit/frontend_react/)。此路径不需要旧版部署包。若只向现有独立站推送工单，请使用手册中的 EdgeOne 配置。两套服务各自存储成绩。

## 本机验收

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r middle_platform_kit/deploy/requirements.txt
JHSS_LOCAL_DEMO=1 python3 server.py
```

打开浏览器访问本机端口 8765。macOS 也可双击「启动网站.command」。该开关只供开发机回环地址使用。机器同步仍要求凭据。新部署的种子有 13 套试卷、五科规则、标签及寒春大纲，学生成绩由工单自动同步或有权限的教研人员私下导入。

```sh
python3 -m pip install -r tests/requirements.txt
python3 -B -m unittest discover -s tests
node --test tests/*.test.cjs
npm ci
npm run check:types
python3 build_standalone_html.py
```

单文件默认为空学生种子。仅需制作私下使用的离线副本时，可显式传入 `--private-students /path/to/private-students.json`，该副本含原始成绩，应走内部受控交付。

## Python 独立服务与网关接入

1. 复制 `middle_platform_kit/deploy/.env.example` 为 `.env`，通过公司密钥库设置网关凭据和 Webhook 签名密钥，再运行 `docker compose up -d --build`。服务端口绑定宿主机回环，容器使用独立持久卷。先查 `/healthz`。
2. 在已登录的员工网关挂载 `/baofen/`。网关完成中台登录和 RBAC 后覆盖 `X-JHSS-Staff-Key` 和 `X-JHSS-Staff-Role`。挂载与上游验证模板见 `middle_platform_kit/deploy/nginx.conf.example`，其中鉴权适配路径需由公司实现。工作人员需获准访问所属教学工作区。
3. 中台提交批改或争议改分事务后，从队列推送完整工单快照。使用精确字符串 ID 和单调更新的 `reviewedAt`。传老师已经批完的小题实得分，显式零分传 `0`。工单按钮和独立后台页位于 `middle_platform_kit/frontend_react/`，默认 API 和资源跟随中台挂载前缀。
4. 家长入口使用受限域名，在 `JHSS_SHARE_BASE_URL` 配置家长壳页面的完整地址，公开家长页及带随机编号的报告读取接口。由测试环境先验收微信访问、过期行为和手机排版。

详细字段与运维步骤见 [中台接入手册](docs/MIDDLE_PLATFORM_INTEGRATION.md) 和 [OpenAPI 契约](middle_platform_kit/schemas/openapi_middle_platform.yaml)。

## EdgeOne Makers 生产站 V3.23

本节只用于 baofen.jhss.vip。EdgeOne 使用七天签名 Cookie 和两级权限。上文独立 Python 网关的鉴权及发布流程不用于此 ZIP。开发资料、静态目录、旧发布脚本和离线单文件均不得整目录部署。

1. 在私密终端执行 `python3 security/keys.py`。将输出四项写入生产环境并把中台签名密钥同步给中台服务。禁止将输出加入源码或日志。
2. 修改共用边缘代码后执行 `python3 security/sync.py`。共享鉴权逻辑位于 security/edge-common.js，限流与会话分别位于 limits.js 和 auth.js。同步脚本将它们内联到对应函数。
3. 执行 `python3 build_production_v323.py`。它只接受相邻国内托管上传包目录中的指定 V3.22 哈希，去掉私有资料，校验原试卷、大纲、SDK 与增量同步逻辑，生成同目录 V3.23 包。原包包含个人隐私，请勿提交或公开。
4. 在已安装测试依赖、PyMuPDF、Playwright 和 Chrome 的环境下执行 `sh tests/verify323.sh`。可设置 PLAYWRIGHT_MODULE 与 CHROME_PATH。所有测试使用临时数据和隔离浏览器。V3.23 不会自动初始化工作区，须使用已有生产存储。旧分享须重新生成。

中台回调仅接受 JHSS_MP_HMAC_SECRET 认证。使用时间戳原文、英文句点、原始正文逐字节拼接后计算 HMAC-SHA256。请求体上限 1,000,000 字节，签名与时间戳分别使用 X-JHSS-Signature 和 X-JHSS-Timestamp。无签名和旧 Bearer 凭证均不支持。
