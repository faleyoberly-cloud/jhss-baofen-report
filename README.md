# 家辉高中私塾 · 高三保分报告系统 V3.7

家辉教研中台批改测评工单后推送逐题分数。保分系统自动校验、匹配和汇总。老师从工单点「保分报告」，直接进入同一份成绩的双面 A4 家长报告、三页教师讲评版及家长手机分享。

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

## 中台接入

1. 复制 `middle_platform_kit/deploy/.env.example` 为 `.env`，通过公司密钥库设置网关凭据和 Webhook 签名密钥，再运行 `docker compose up -d --build`。服务端口绑定宿主机回环，容器使用独立持久卷。先查 `/healthz`。
2. 在已登录的员工网关挂载 `/baofen/`。网关完成中台登录和 RBAC 后覆盖 `X-JHSS-Staff-Key` 和 `X-JHSS-Staff-Role`。挂载与上游验证模板见 `middle_platform_kit/deploy/nginx.conf.example`，其中鉴权适配路径需由公司实现。工作人员需获准访问所属教学工作区。
3. 中台提交批改或争议改分事务后，从队列推送完整工单快照。使用精确字符串 ID 和单调更新的 `reviewedAt`。传老师已经批完的小题实得分，显式零分传 `0`。工单按钮和独立后台页位于 `middle_platform_kit/frontend_react/`，默认 API 和资源跟随中台挂载前缀。
4. 家长入口使用受限域名，在 `JHSS_SHARE_BASE_URL` 配置家长壳页面的完整地址，公开家长页及带随机编号的报告读取接口。由测试环境先验收微信访问、过期行为和手机排版。

详细字段与运维步骤见 [中台接入手册](docs/MIDDLE_PLATFORM_INTEGRATION.md) 和 [OpenAPI 契约](middle_platform_kit/schemas/openapi_middle_platform.yaml)。

## 自有 EdgeOne 站点和 GitHub

自有站点沿用原 Blob 存储、检查点和日志键，升级前由网站管理员按公司流程私下备份。用于 GitHub 的源码包无原始学生成绩、报告快照、SQLite、凭据或本机路径。公开单文件也不内嵌名单，老师在受信网关授权后读取现有私有成绩。部署包中的员工网关、家长读取和中台 Webhook 需在公司预发布环境用实际配置联调。

使用 `python3 release_v37.py --out /path/to/output` 生成两份包。推送 GitHub 前的检查与命令见 [推送确认清单](docs/GITHUB_RELEASE_CHECKLIST.md)。
