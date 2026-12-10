# 发布到 GitHub

仓库已经在本机准备好：分支 `main`、首次提交完成、`origin` 已指向 `https://github.com/hl243163-rgb/cx-helper.git`。
只差一步**账号认证**——这步由你本人完成，三种做法任选其一。

```bash
cd cx-helper
git log --oneline -1        # 054fa1f feat: CX Helper v1.4.0 …
git remote -v               # origin 已配置
```

---

## 方式 A：网页建仓 + 命令行推送（最简单，无需装工具）

1. 打开 <https://github.com/new>
2. Repository name 填 `cx-helper`，选 **Public**，**不要**勾 "Add a README / .gitignore / license"（本地已有）。
3. 建完回到终端执行：

```bash
cd cx-helper
git push -u origin main
```

第一次推送会弹 GitHub 登录窗口（浏览器授权或粘贴 Personal Access Token），登录后自动完成。

> 如果 `git push` 提示 `could not read Username`，说明本机没有装 Git Credential Manager。
> 改用方式 B，或在 GitHub → Settings → Developer settings → Personal access tokens 生成一个 `repo` 权限的 token，
> 然后执行 `git push https://<你的用户名>:<TOKEN>@github.com/hl243163-rgb/cx-helper.git main`。

## 方式 B：装 GitHub CLI（后续发版更省事）

```powershell
winget install --id GitHub.cli -e
gh auth login                      # 选 GitHub.com → HTTPS → 浏览器登录
cd cx-helper
gh repo create xeit/cx-helper --public --source=. --remote=origin --push
```

之后每次发版：

```bash
git add -A && git commit -m "feat: ..." && git push
gh release create v1.4.0 dist/cx-helper.user.js --title "v1.4.0" --notes-file CHANGELOG.md
```

## 方式 C：已有 token，一条命令推

```bash
cd cx-helper
git push https://<用户名>:<TOKEN>@github.com/hl243163-rgb/cx-helper.git main
git remote set-url origin https://github.com/hl243163-rgb/cx-helper.git   # 推完把 token 从 URL 里去掉
```

---

## 如果你的 GitHub 用户名不是 xeit

仓库会落到 `https://github.com/<你的用户名>/cx-helper`，把这几处链接一起换掉：

```bash
cd cx-helper
# 把 xeit 换成你的用户名（例：zhangsan）
grep -rl "github.com/hl243163-rgb" --include="*.json" --include="*.md" --include="*.mjs" . \
  | xargs sed -i 's#github.com/hl243163-rgb#github.com/zhangsan#g'
git commit -am "chore: 更新仓库链接"
```

涉及文件：`manifest.json`（`homepage_url`）、`package.json`（`repository` / `homepage`）、
`README.md`（徽章与 License 链接）、`tools/build-userscript.mjs`（`@namespace` / `@homepageURL` / `@supportURL`）、`LICENSE`。

---

## 建仓后建议做的三件事

1. **About 区**：Description 填
   `xeit 出品 · 学习通刷课/答题/攒题库一体化浏览器扩展（MV3 + Tampermonkey）`，
   Topics 填 `chaoxing` `xuexitong` `browser-extension` `manifest-v3` `userscript` `automation`。
2. **Releases**：打 `v1.4.0` 标签，附件上传 `dist/cx-helper.user.js`（Tampermonkey 用户直接装）。
3. **Actions**：首次 push 后仓库 Settings → Actions → General 选 "Allow all actions"，CI 才会跑 `validate + selftest`。

---

## 附：本地校验命令（发布前自检）

```bash
node tools/validate.mjs      # manifest 与引用文件 0 error
node tools/selftest.mjs      # 12/12 模块，49/49 断言
node tools/build-userscript.mjs
node tools/browser-status.mjs
```
