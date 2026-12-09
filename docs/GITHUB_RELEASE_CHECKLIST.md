# V3.7 GitHub 推送确认清单

1. 解压最新 GitHub 源码包进入 `jhss-baofen-report/`。选择公司允许的目标仓库和可见性。
2. 验证本地快照。源码目录内无需真实学生文件、运行库、家长报告或公司秘钥。若已有 Git 历史，先用公司密钥扫描检查整个历史，再决定推送哪个仓库。
3. 依次执行下面命令。审核暂存文件后再提交。最后一条命令会访问 GitHub。

```sh
git init -b main
git add .
git diff --cached --check
git diff --cached --name-only
git status --short
git commit -m "Prepare V3.7 middle-platform integration"
printf '填入公司确认的空 GitHub 仓库远程地址：'
IFS= read -r repo_url
test -n "$repo_url" && git remote add origin "$repo_url"
git push -u origin main
```

正式网站部署由公司技术团队在预发布验证员工网关、Blob 和家长域后单独执行。自有网站既有成绩通过原私有存储保留。
