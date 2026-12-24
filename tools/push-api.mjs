#!/usr/bin/env node
/**
 * push-api.mjs · 网络里 git 传输不通时，用 GitHub Git Data API 把当前分支 HEAD 推上去
 *
 * 适用场景：`git push` 报 `RPC failed` / `Connection was reset` / 连不上 443，
 * 但 https://api.github.com 能正常访问。
 *
 * 用法：
 *   GITHUB_TOKEN=xxx node tools/push-api.mjs                 # 推送当前分支 HEAD
 *   GITHUB_TOKEN=xxx node tools/push-api.mjs -m "docs: ..."  # 用新提交信息
 *   GITHUB_TOKEN=xxx node tools/push-api.mjs --dry-run       # 只看会推哪些文件
 *
 * 工作方式：
 *   1. 用 `git ls-tree -r -z HEAD` 读取已提交的文件路径、真实模式（100644/100755）与 blob 哈希；
 *   2. 与远端分支 tree 比对（若 truncated=true 则中止防误删），只上传内容或模式不同的 blob；
 *   3. 远端有、本地 HEAD 没有的文件按删除处理；
 *   4. 以远端 HEAD 为 parent 建提交并更新 ref。
 */
import { execFileSync } from 'node:child_process';

const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
if (!TOKEN) {
  console.error('缺少 GITHUB_TOKEN（或 GH_TOKEN）环境变量');
  process.exit(1);
}

const argv = process.argv.slice(2);
const DRY = argv.includes('--dry-run');
const msgIndex = argv.indexOf('-m');
let MESSAGE = null;
if (msgIndex >= 0) {
  const next = argv[msgIndex + 1];
  if (!next || next.startsWith('-')) {
    console.error('-m 缺少提交信息参数');
    process.exit(1);
  }
  MESSAGE = next;
}

const git = (args, opts = {}) =>
  execFileSync('git', args, { cwd: process.cwd(), maxBuffer: 64 * 1024 * 1024, ...opts });

const text = (args) => git(args, { encoding: 'utf8' }).trim();

/* ---------------- 仓库信息：从 origin 解析 owner/repo ---------------- */
const remoteUrl = text(['remote', 'get-url', 'origin']).replace(/\/+$/, '');
const match = remoteUrl.match(/github\.com[:/]+([^/]+)\/([^/]+?)(?:\.git)?$/i);
if (!match) {
  console.error('无法从 origin 解析 GitHub 仓库地址:', remoteUrl);
  process.exit(1);
}
const [, OWNER, REPO] = match;
const BRANCH = text(['rev-parse', '--abbrev-ref', 'HEAD']);
console.log(`仓库    : ${OWNER}/${REPO}`);
console.log(`分支    : ${BRANCH}`);

const dirty = text(['status', '--porcelain']);
if (dirty) {
  console.warn('注意：工作区存在未提交改动；本脚本仅推送 HEAD 已提交快照（不会上传未提交内容）');
}

const API = `https://api.github.com/repos/${OWNER}/${REPO}`;
const H = {
  Authorization: 'Bearer ' + TOKEN,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'Content-Type': 'application/json'
};

const call = async (url, method = 'GET', body, allow404 = false) => {
  const res = await fetch(url, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  const raw = await res.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch (_) { data = { raw }; }
  if (res.status === 404 && allow404) return null;
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status} ${raw.slice(0, 300)}`);
  return data;
};

/* ---------------- 本地 HEAD tree → { sha, mode }（安全处理未暂存改动与文件模式） ---------------- */
const treeRaw = git(['ls-tree', '-r', '-z', 'HEAD'], { encoding: 'utf8' });
const local = new Map();
for (const record of treeRaw.split('\0')) {
  if (!record) continue;
  const tab = record.indexOf('\t');
  if (tab < 0) continue;
  const meta = record.slice(0, tab).split(' ');
  const filePath = record.slice(tab + 1);
  if (meta.length < 3 || !filePath || filePath.startsWith('.git/')) continue;
  const [mode, type, sha] = meta;
  if (type !== 'blob') continue;
  local.set(filePath, { sha, mode });
}
console.log('本地文件:', local.size);

/* ---------------- 远端 tree ---------------- */
const remoteRef = await call(`${API}/git/ref/heads/${encodeURIComponent(BRANCH)}`, 'GET', undefined, true);
let remoteSha = null;
let baseTree = null;
const remoteFiles = new Map();

if (remoteRef && remoteRef.object) {
  remoteSha = remoteRef.object.sha;
  const remoteCommit = await call(`${API}/git/commits/${remoteSha}`);
  baseTree = remoteCommit.tree.sha;
  const tree = await call(`${API}/git/trees/${baseTree}?recursive=1`);
  if (tree && tree.truncated) {
    throw new Error('远端 Git Tree 过大被截断（truncated=true），为防误删文件已中止推送');
  }
  (tree.tree || []).forEach((entry) => {
    if (entry.type === 'blob') remoteFiles.set(entry.path, { sha: entry.sha, mode: entry.mode || '100644' });
  });
  console.log('远端 HEAD:', remoteSha.slice(0, 7), '| 文件', remoteFiles.size);
} else {
  console.log('远端分支还不存在，将创建初始提交');
}

/* ---------------- 差异 ---------------- */
const uploads = [];
const deletes = [];
for (const [p, info] of local) {
  const remote = remoteFiles.get(p);
  if (!remote || remote.sha !== info.sha || remote.mode !== info.mode) {
    uploads.push({ path: p, ...info });
  }
}
for (const [p, remote] of remoteFiles) {
  if (!local.has(p)) deletes.push({ path: p, mode: remote.mode || '100644' });
}

console.log('新增/修改:', uploads.length, '| 删除:', deletes.length);
uploads.forEach((u) => console.log('  M', u.mode, u.path));
deletes.forEach((d) => console.log('  D', d.path));

if (!uploads.length && !deletes.length) {
  console.log('\n远端内容已与本地一致，无需推送');
  process.exit(0);
}
if (DRY) {
  console.log('\n--dry-run：未做任何改动');
  process.exit(0);
}

/* ---------------- 建 blob / tree / commit ---------------- */
const tree = [];
for (const item of uploads) {
  const buf = git(['cat-file', 'blob', item.sha]);
  const blob = await call(`${API}/git/blobs`, 'POST', {
    content: buf.toString('base64'),
    encoding: 'base64'
  });
  tree.push({ path: item.path, mode: item.mode, type: 'blob', sha: blob.sha });
  console.log('  blob', item.mode, item.path, buf.length + 'B', blob.sha.slice(0, 7));
}
deletes.forEach((d) => tree.push({ path: d.path, mode: d.mode, type: 'blob', sha: null }));

const newTree = await call(`${API}/git/trees`, 'POST', baseTree
  ? { base_tree: baseTree, tree }
  : { tree });

const message = MESSAGE || text(['log', '-1', '--pretty=%B']);
const authorName = text(['log', '-1', '--pretty=%an']);
const authorEmail = text(['log', '-1', '--pretty=%ae']);
const authorDate = text(['log', '-1', '--pretty=%aI']);

const commit = await call(`${API}/git/commits`, 'POST', {
  message,
  tree: newTree.sha,
  parents: remoteSha ? [remoteSha] : [],
  author: { name: authorName, email: authorEmail, date: authorDate },
  committer: { name: authorName, email: authorEmail, date: authorDate }
});

if (remoteSha) {
  await call(`${API}/git/refs/heads/${encodeURIComponent(BRANCH)}`, 'PATCH', { sha: commit.sha, force: false });
} else {
  await call(`${API}/git/refs`, 'POST', { ref: 'refs/heads/' + BRANCH, sha: commit.sha });
}

console.log('\n推送完成:', commit.sha);
console.log(`https://github.com/${OWNER}/${REPO}/commit/${commit.sha}`);
