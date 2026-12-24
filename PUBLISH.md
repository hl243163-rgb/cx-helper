# 发布到 GitHub

仓库已经在本机准备好：分支 `main`、`origin` 已指向 `https://github.com/hl243163-rgb/cx-helper.git`。
只差一步**账号认证**——这步由你本人完成，三种做法任选其一。

> 安全提示：切勿把 Personal Access Token（PAT）直接拼接到 `https://<user>:<token>@github.com/...` URL 或命令行位置参数中，否则会暴露在 shell 历史、进程表或 `.git/config` 中。请始终通过 Git Credential Manager、`gh auth login` 或 `GITHUB_TOKEN` 环境变量进行认证。

```bash
cd cx-helper
git log --oneline -1        # 确认当前 HEAD 提交（v1.5.4）
git remote -v               # origin 已配置
```

---

## 方式 A：网页建仓 + Git Credential Manager 推送（推荐，无需装额外工具）

1. 打开 <https://github.com/new>
2. Repository name 填 `cx-helper`，选 **Public**，**不要**勾 "Add a README / .gitignore / license"（本地已有）。
3. 建完回到终端执行：

```bash
cd cx-helper
git push -u origin main
```

第一次推送会由 Git Credential Manager 弹出 GitHub 登录窗口（浏览器授权或安全凭证存储），token 不会进入命令行历史。

> 如果 `git push` 提示 `could not read Username`，说明本机未安装 Git Credential Manager，建议改用方式 B（`gh auth login`）或方式 C（`GITHUB_TOKEN` 环境变量配合 `tools/publish.sh`）。

## 方式 B：使用 GitHub CLI（后续发版更省事）

```powershell
winget install --id GitHub.cli -e
gh auth login                      # 选 GitHub.com → HTTPS → 浏览器登录
cd cx-helper
gh repo create hl243163-rgb/cx-helper --public --source=. --remote=origin --push
```

之后每次发版（仅暂存明确修改的文件）：

```bash
git add manifest.json package.json src/ dist/cx-helper.user.js CHANGELOG.md README.md
git commit -m "chore: release v1.5.4"
git push
gh release create v1.5.4 dist/cx-helper.user.js --title "v1.5.4" --notes-file CHANGELOG.md
```

## 方式 C：使用 `GITHUB_TOKEN` 环境变量一键脚本发布

先确保环境变量已注入（不要把 token 写成命令行位置参数）：

```bash
cd cx-helper
bash tools/publish.sh --check              # 先本地体检与 dist 同步校验
GITHUB_TOKEN=xxx bash tools/publish.sh     # 通过临时 GIT_ASKPASS 与 stdin curl 配置安全发布
```

如遇到代理/校园网导致 `git push` 断开连接，也可直接走 GitHub Git Data API 推送 HEAD：

```bash
GITHUB_TOKEN=xxx node tools/push-api.mjs --dry-run
GITHUB_TOKEN=xxx node tools/push-api.mjs
GITHUB_TOKEN=xxx node tools/release.mjs --tag v1.5.4
```

---

## 如果你的 GitHub 用户名不是 `hl243163-rgb`

仓库会落到 `https://github.com/<你的用户名>/cx-helper`，可手动替换对应链接，或直接运行 `GITHUB_TOKEN=xxx bash tools/publish.sh` 自动检测并只暂存改动文件提交。

涉及文件：`manifest.json`（`homepage_url`）、`package.json`（`repository` / `homepage`）、
`README.md`（徽章与 License 链接）、`tools/build-userscript.mjs`（`@namespace` / `@homepageURL` / `@supportURL`）、`tools/publish.sh`（`DEFAULT_OWNER`）、`LICENSE`、`dist/cx-helper.user.js`。

---

## 建仓后建议做的三件事

1. **About 区**：Description 填
   `xeit 出品 · 学习通刷课/答题/攒题库一体化浏览器扩展（MV3 + Tampermonkey）`，
   Topics 填 `chaoxing` `xuexitong` `browser-extension` `manifest-v3` `userscript` `automation`。
2. **Releases**：打 `v1.5.4` 标签，附件上传 `dist/cx-helper.user.js`（Tampermonkey 用户直接装）。
3. **Actions**：首次 push 后仓库 Settings → Actions → General 选 "Allow all actions"，CI 会自动运行 `validate + selftest + dist 同步校验`。

---

## 附：本地校验命令（发布前自检）

```bash
node tools/build-userscript.mjs
node tools/build-userscript.mjs --check  # 校验 dist 与源码字节同步
node tools/validate.mjs                  # manifest 与安全/引用文件 0 error
node tools/selftest.mjs                  # 12/12 模块，183/183 断言
node tools/browser-status.mjs            # 浏览器安装状态监控（只读）
```
