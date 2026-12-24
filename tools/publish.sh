#!/usr/bin/env bash
# CX Helper · 一键发布到 GitHub
#
# 用法：
#   GITHUB_TOKEN=ghp_xxx bash tools/publish.sh      # 仅通过环境变量读取 token（不落命令行参数/进程表）
#   bash tools/publish.sh --check                   # 只体检，不联网、不推送
#
# 做的事：
#   1) 校验 git 状态（分支 / 提交 / 工作区 / dist 同步）
#   2) 用 token 查 GitHub 身份；用户名不是 hl243163-rgb 就把仓库链接批量改过去（仅暂存改到的文件）
#   3) 仓库不存在就用 API 建一个 Public 仓库
#   4) 用临时 GIT_ASKPASS 脚本推送（token 不进命令行参数、不进 .git/config、不进 remote URL）
#   5) 打当前版本标签、建 Release、上传 dist/cx-helper.user.js
#   6) 设置 About 描述与 Topics
set -euo pipefail

REPO="cx-helper"
DEFAULT_OWNER="hl243163-rgb"
TAG="v$(node -p "require('./manifest.json').version" 2>/dev/null || echo 1.5.4)"
ASSET="dist/cx-helper.user.js"
API="https://api.github.com"

say() { printf '%s\n' "$*"; }
die() { printf '✗ %s\n' "$*" >&2; exit 1; }

CHECK=0
if [ "$#" -gt 1 ]; then
  die "参数过多：请勿在命令行传入 token，改用 GITHUB_TOKEN=xxx bash tools/publish.sh"
elif [ "$#" -eq 1 ]; then
  if [ "$1" = "--check" ]; then
    CHECK=1
  else
    die "不支持的参数（请勿把 token 放在命令行参数中，请改用 GITHUB_TOKEN 环境变量）"
  fi
fi

TOKEN="${GITHUB_TOKEN:-}"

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
  node tools/build-userscript.mjs --check || die "userscript 产物未同步"
  say "体检完成（--check 不联网、不推送）"
  exit 0
fi

[ -n "$TOKEN" ] || die "缺少 GITHUB_TOKEN 环境变量：GITHUB_TOKEN=xxx bash tools/publish.sh"
printf '%s' "$TOKEN" | grep -Eq '^[A-Za-z0-9_.-]+$' || die "GITHUB_TOKEN 包含非法字符"

# ---------- 2. 安全 curl 封装（通过 stdin --config 传递 Authorization，不暴露在进程命令行） ----------
api() {
  curl -sS --config - "$@" <<EOF
header = "Authorization: Bearer ${TOKEN}"
header = "Accept: application/vnd.github+json"
header = "X-GitHub-Api-Version: 2022-11-28"
EOF
}

api_status() {
  curl -s -o /dev/null -w '%{http_code}' --config - "$@" <<EOF
header = "Authorization: Bearer ${TOKEN}"
header = "Accept: application/vnd.github+json"
header = "X-GitHub-Api-Version: 2022-11-28"
EOF
}

json() {
  node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const o=JSON.parse(s);const k=process.argv[1].split(".");let v=o;k.forEach(x=>v=v==null?null:v[x]);console.log(v==null?"":v)}catch(e){console.log("")}})' "$1"
}

say "== GitHub 身份 =="
ME="$(api "$API/user" | json login)"
[ -n "$ME" ] || die "token 无效，或缺少读取用户信息的权限（classic 需 repo，fine-grained 需 Contents+Administration）"
say "登录账号  : $ME"
OWNER="$ME"
say ""

# ---------- 3. 用户名不是默认属主时改链接（仅暂存明确修改的文件） ----------
if [ "$ME" != "$DEFAULT_OWNER" ]; then
  say "== 用户名不是 $DEFAULT_OWNER，替换仓库链接 =="
  MODIFIED=()
  while IFS= read -r f; do
    [ -n "$f" ] || continue
    node -e '
      const fs = require("node:fs");
      const [file, from, to] = process.argv.slice(1);
      const src = fs.readFileSync(file, "utf8");
      const next = src.split(from).join(to);
      if (next !== src) fs.writeFileSync(file, next, "utf8");
    ' "$f" "github.com/$DEFAULT_OWNER" "github.com/$ME"
    MODIFIED+=("$f")
    say "  · $f"
  done < <(grep -rl "github.com/$DEFAULT_OWNER" --include='*.json' --include='*.md' --include='*.mjs' --include='*.sh' . 2>/dev/null | grep -v '/\.git/' || true)

  if [ "${#MODIFIED[@]}" -gt 0 ]; then
    node tools/build-userscript.mjs
    MODIFIED+=("$ASSET")
    git add -- "${MODIFIED[@]}"
    git commit -q -m "chore: 仓库链接指向 $ME" && say "  已提交链接修改"
  else
    say "  无需修改"
  fi
  say ""
fi

# ---------- 4. 确保仓库存在 ----------
say "== 仓库 =="
code="$(api_status "$API/repos/$OWNER/$REPO")"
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

# ---------- 5. 推送（GIT_ASKPASS，不进命令行参数，兼容 macOS/Linux） ----------
say "== 推送 =="
git remote remove origin 2>/dev/null || true
git remote add origin "https://github.com/$OWNER/$REPO.git"

ASKPASS_SCRIPT="$(mktemp)"
cleanup() { rm -f "${ASKPASS_SCRIPT:-}"; }
trap cleanup EXIT
chmod 700 "$ASKPASS_SCRIPT"
cat >"$ASKPASS_SCRIPT" <<'EOF'
#!/usr/bin/env sh
case "$1" in
  *Username*) printf '%s\n' 'x-access-token' ;;
  *Password*) printf '%s\n' "${GITHUB_TOKEN:-}" ;;
esac
EOF

# git 传输在一些网络下会 RPC failed / Connection reset，此时降级到 Git Data API
if GIT_TERMINAL_PROMPT=0 GIT_ASKPASS="$ASKPASS_SCRIPT" GITHUB_TOKEN="$TOKEN" git push -u origin "$BRANCH" --quiet; then
  say "分支 $BRANCH 已用 git 推送"
else
  say "git 传输失败，改用 Git Data API 推送…"
  GITHUB_TOKEN="$TOKEN" node tools/push-api.mjs || die "git 与 API 两条路径都推送失败"
fi
say ""

# ---------- 6. 标签 + Release + 附件（全部走 API）----------
say "== Release =="
GITHUB_TOKEN="$TOKEN" node tools/release.mjs --tag "$TAG" || die "创建标签/Release 失败"
say ""

# ---------- 7. About / Topics ----------
say "== 仓库信息 =="
api -X PATCH "$API/repos/$OWNER/$REPO" \
  -d '{"description":"xeit 出品 · 学习通刷课/答题/攒题库一体化浏览器扩展（MV3 + Tampermonkey）","homepage":"https://github.com/'"$OWNER"'/'"$REPO"'"}' >/dev/null \
  && say "描述已更新"
api -X PUT "$API/repos/$OWNER/$REPO/topics" \
  -d '{"names":["chaoxing","xuexitong","browser-extension","manifest-v3","userscript","automation","study-tools"]}' >/dev/null \
  && say "Topics 已设置"
say ""

say "✅ 发布完成"
say "仓库   : https://github.com/$OWNER/$REPO"
say "Release: https://github.com/$OWNER/$REPO/releases/tag/$TAG"
say ""
say "提示：token 通过环境变量与临时 GIT_ASKPASS 使用，未写入 .git/config 或进程命令行。"
