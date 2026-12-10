#!/usr/bin/env bash
# CX Helper · 一键发布到 GitHub
#
# 用法：
#   GH_TOKEN=ghp_xxx bash tools/publish.sh          # 用环境变量（推荐，不落命令行历史）
#   bash tools/publish.sh ghp_xxx                   # 或直接跟 token
#   bash tools/publish.sh --check                   # 只体检，不联网、不推送
#
# 做的事：
#   1) 校验 git 状态（分支 / 提交 / 工作区）
#   2) 用 token 查 GitHub 身份；用户名不是 xeit 就把仓库链接批量改过去
#   3) 仓库不存在就用 API 建一个 Public 仓库
#   4) 用 http.extraheader 推送（token 不写进 .git/config，也不进 remote URL）
#   5) 打 v1.4.0 标签、建 Release、上传 dist/cx-helper.user.js
#   6) 设置 About 描述与 Topics
set -uo pipefail

REPO="cx-helper"
DEFAULT_OWNER="xeit"
TAG="v$(node -p "require('./manifest.json').version" 2>/dev/null || echo 1.4.0)"
ASSET="dist/cx-helper.user.js"
API="https://api.github.com"

arg1="${1:-}"
TOKEN="${GH_TOKEN:-}"
CHECK=0
if [ "$arg1" = "--check" ]; then CHECK=1; elif [ -n "$arg1" ] && [ -z "$TOKEN" ]; then TOKEN="$arg1"; fi

say() { printf '%s\n' "$*"; }
die() { printf '✗ %s\n' "$*" >&2; exit 1; }

# ---------- 1. 本地体检 ----------
say "== 本地仓库 =="
[ -d .git ] || die "当前目录不是 git 仓库（请在 cx-helper 下执行）"
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
say "分支      : $BRANCH"
say "最新提交  : $(git log --oneline -1)"
DIRTY="$(git status --porcelain | wc -l | tr -d ' ')"
say "工作区    : $([ "$DIRTY" = "0" ] && echo 干净 || echo "$DIRTY 个未提交改动")"
[ -f "$ASSET" ] && say "产物      : $ASSET ($(wc -c <"$ASSET" | tr -d ' ') 字节)" || say "产物      : 缺失（先跑 node tools/build-userscript.mjs）"
say ""

if [ "$CHECK" = "1" ]; then
  say "体检完成（--check 不联网、不推送）"
  exit 0
fi

[ -n "$TOKEN" ] || die "缺少 token：GH_TOKEN=xxx bash tools/publish.sh"

# ---------- 2. 身份 ----------
api() { curl -sS -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" -H "X-GitHub-Api-Version: 2022-11-28" "$@"; }
json() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const o=JSON.parse(s);const k=process.argv[1].split(".");let v=o;k.forEach(x=>v=v==null?null:v[x]);console.log(v==null?"":v)}catch(e){console.log("")}})' "$1"; }

say "== GitHub 身份 =="
ME="$(api "$API/user" | json login)"
[ -n "$ME" ] || die "token 无效，或缺少读取用户信息的权限（classic 需 repo，fine-grained 需 Contents+Administration）"
say "登录账号  : $ME"
OWNER="$ME"
say ""

# ---------- 3. 用户名不是 xeit 时改链接 ----------
if [ "$ME" != "$DEFAULT_OWNER" ]; then
  say "== 用户名不是 $DEFAULT_OWNER，替换仓库链接 =="
  FILES="$(grep -rl "github.com/$DEFAULT_OWNER" --include='*.json' --include='*.md' --include='*.mjs' . 2>/dev/null | grep -v '/.git/' || true)"
  if [ -n "$FILES" ]; then
    printf '%s\n' "$FILES" | while read -r f; do sed -i "s#github.com/$DEFAULT_OWNER#github.com/$ME#g" "$f"; say "  · $f"; done
    git add -A && git commit -q -m "chore: 仓库链接指向 $ME" && say "  已提交链接修改"
  else
    say "  无需修改"
  fi
  say ""
fi

# ---------- 4. 确保仓库存在 ----------
say "== 仓库 =="
code="$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" "$API/repos/$OWNER/$REPO")"
if [ "$code" = "404" ]; then
  say "不存在，创建 Public 仓库 $OWNER/$REPO …"
  RESP="$(api -X POST "$API/user/repos" -d "{\"name\":\"$REPO\",\"private\":false,\"description\":\"xeit 出品 · 学习通刷课/答题/攒题库一体化浏览器扩展（MV3 + Tampermonkey）\",\"has_issues\":true,\"has_wiki\":false}")"
  NEWID="$(printf '%s' "$RESP" | json full_name)"
  [ -n "$NEWID" ] || die "创建失败：$(printf '%s' "$RESP" | head -c 300)"
  say "已创建：https://github.com/$NEWID"
elif [ "$code" = "200" ]; then
  say "已存在：https://github.com/$OWNER/$REPO"
else
  die "查询仓库返回 HTTP $code（token 权限不足或网络问题）"
fi
say ""

# ---------- 5. 推送 ----------
say "== 推送 =="
git remote remove origin 2>/dev/null || true
git remote add origin "https://github.com/$OWNER/$REPO.git"
HDR="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$TOKEN" | base64 -w0)"
git -c http.extraheader="$HDR" push -u origin "$BRANCH" --quiet || die "推送失败（凭据无效或无写权限）"
say "分支 $BRANCH 已推送"

if ! git rev-parse "$TAG" >/dev/null 2>&1; then
  git tag -a "$TAG" -m "$TAG · xeit 出品" && say "已打标签 $TAG"
fi
git -c http.extraheader="$HDR" push origin "$TAG" --quiet && say "标签 $TAG 已推送"
say ""

# ---------- 6. Release + 附件 ----------
say "== Release =="
BODY="$(node -e '
const fs=require("fs");
const t=fs.existsSync("CHANGELOG.md")?fs.readFileSync("CHANGELOG.md","utf8"):"";
const cut=t.split(/\n## /).slice(1,2)[0]||"首个公开发行版";
console.log(JSON.stringify("## " + cut.slice(0, 3000)));
' 2>/dev/null || echo '"首个公开发行版"')"
REL="$(api -X POST "$API/repos/$OWNER/$REPO/releases" -d "{\"tag_name\":\"$TAG\",\"name\":\"$TAG · 学习通网课助手（xeit 出品）\",\"body\":$BODY,\"draft\":false,\"prerelease\":false}")"
UPLOAD="$(printf '%s' "$REL" | json upload_url)"
if [ -n "$UPLOAD" ] && [ -f "$ASSET" ]; then
  UP="${UPLOAD%%\{*}"
  curl -sS -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/javascript" \
    --data-binary "@$ASSET" "$UP?name=$(basename "$ASSET")" >/dev/null && say "已上传附件 $(basename "$ASSET")"
else
  say "Release 创建返回异常或产物缺失，可稍后在网页手动上传"
fi
say ""

# ---------- 7. About / Topics ----------
say "== 仓库信息 =="
api -X PATCH "$API/repos/$OWNER/$REPO" \
  -d '{"description":"xeit 出品 · 学习通刷课/答题/攒题库一体化浏览器扩展（MV3 + Tampermonkey）","homepage":"https://github.com/'"$OWNER"'/'"$REPO"'"}' >/dev/null \
  && say "描述已更新"
api -X PUT "$API/repos/$OWNER/$REPO/topics" -H "Accept: application/vnd.github.mercy-preview+json" \
  -d '{"names":["chaoxing","xuexitong","browser-extension","manifest-v3","userscript","automation","study-tools"]}' >/dev/null \
  && say "Topics 已设置"
say ""

say "✅ 发布完成"
say "仓库   : https://github.com/$OWNER/$REPO"
say "Release: https://github.com/$OWNER/$REPO/releases/tag/$TAG"
say ""
say "提示：token 只用于本次请求头，没有写入 .git/config。"
say "     如要保留推送便利，可在 GitHub 生成一个只含该仓库 Contents:write 的 fine-grained token 自行配置凭据。"
