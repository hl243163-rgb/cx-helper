#!/usr/bin/env node
/**
 * release.mjs · 打标签 + 建 Release + 上传 userscript（全部走 API，不依赖 git 传输）
 *
 * 用法：
 *   GITHUB_TOKEN=xxx node tools/release.mjs
 *   GITHUB_TOKEN=xxx node tools/release.mjs --tag v1.5.4   # 指定标签名（默认取 manifest 版本）
 *   GITHUB_TOKEN=xxx node tools/release.mjs --no-asset     # 只打标签和 Release
 *
 * 标签指向**远端 main 当前提交**，因此可以和 tools/push-api.mjs 配合使用。
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
if (!TOKEN) {
  console.error('缺少 GITHUB_TOKEN（或 GH_TOKEN）环境变量');
  process.exit(1);
}

const argv = process.argv.slice(2);
const tagArg = argv.indexOf('--tag');
const NO_ASSET = argv.includes('--no-asset');

const text = (args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const remoteUrl = text(['remote', 'get-url', 'origin']).replace(/\/+$/, '');
const match = remoteUrl.match(/github\.com[:/]+([^/]+)\/([^/]+?)(?:\.git)?$/i);
if (!match) {
  console.error('无法从 origin 解析 GitHub 仓库:', remoteUrl);
  process.exit(1);
}
const [, OWNER, REPO] = match;
const BRANCH = text(['rev-parse', '--abbrev-ref', 'HEAD']);

const version = JSON.parse(fs.readFileSync('manifest.json', 'utf8')).version;
let TAG = 'v' + version;
if (tagArg >= 0) {
  const next = argv[tagArg + 1];
  if (!next || next.startsWith('-')) {
    console.error('--tag 缺少版本号参数（示例：--tag v' + version + '）');
    process.exit(1);
  }
  if (!/^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(next)) {
    console.error('非法标签格式（需为 vX.Y.Z）:', next);
    process.exit(1);
  }
  TAG = next;
}

const ASSET = 'dist/cx-helper.user.js';

const API = `https://api.github.com/repos/${OWNER}/${REPO}`;
const H = {
  Authorization: 'Bearer ' + TOKEN,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'Content-Type': 'application/json'
};

const call = async (url, method = 'GET', body, allow = []) => {
  const res = await fetch(url, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  const raw = await res.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch (_) { data = { raw }; }
  if (allow.indexOf(res.status) >= 0) return { status: res.status, data };
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status} ${raw.slice(0, 260)}`);
  return { status: res.status, data };
};

const releaseBody = () => {
  if (!fs.existsSync('CHANGELOG.md')) return '见仓库 CHANGELOG.md';
  const src = fs.readFileSync('CHANGELOG.md', 'utf8').replace(/\r\n/g, '\n');
  const escaped = TAG.replace(/^v/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('^' + escaped + '(?:\\s|$)');
  const section = src.split(/\n## /).slice(1).find((s) => re.test(s));
  return section ? '## ' + section.trim() : '见仓库 CHANGELOG.md';
};

const verifyAssetFresh = () => {
  if (!fs.existsSync(ASSET)) {
    throw new Error(`缺少构建产物 ${ASSET}，请先运行 node tools/build-userscript.mjs`);
  }
  try {
    execFileSync(process.execPath, ['tools/build-userscript.mjs', '--check'], { stdio: 'pipe' });
  } catch (_) {
    throw new Error(`${ASSET} 已过期或与当前源码不同步，请先运行 node tools/build-userscript.mjs`);
  }
};

const main = async () => {
  if (!NO_ASSET) verifyAssetFresh();

  const ref = await call(`${API}/git/ref/heads/${encodeURIComponent(BRANCH)}`);
  const headSha = ref.data.object.sha;
  console.log(`仓库 ${OWNER}/${REPO} · ${BRANCH} = ${headSha.slice(0, 7)} · 标签 ${TAG}`);

  const tag = await call(`${API}/git/refs`, 'POST', { ref: 'refs/tags/' + TAG, sha: headSha }, [422]);
  console.log(tag.status === 422 ? '标签已存在，跳过' : '标签已创建');

  const found = await call(`${API}/releases/tags/${encodeURIComponent(TAG)}`, 'GET', undefined, [404]);
  let release = found.status === 200 ? found.data : null;

  if (release) {
    console.log('Release 已存在:', release.html_url);
  } else {
    const created = await call(`${API}/releases`, 'POST', {
      tag_name: TAG,
      name: TAG + ' · 学习通网课助手（xeit 出品）',
      body: releaseBody(),
      draft: false,
      prerelease: false
    });
    release = created.data;
    console.log('Release 已创建:', release.html_url);
  }

  if (NO_ASSET) {
    console.log('按参数跳过附件上传');
    return;
  }

  const name = ASSET.split('/').pop();
  if ((release.assets || []).some((a) => a.name === name)) {
    console.log('附件已存在，跳过上传');
    return;
  }

  const uploadUrl = String(release.upload_url).split('{')[0];
  const buf = fs.readFileSync(ASSET);
  const res = await fetch(`${uploadUrl}?name=${encodeURIComponent(name)}`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + TOKEN,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/javascript'
    },
    body: buf
  });
  const raw = await res.text();
  if (!res.ok) throw new Error('附件上传失败: ' + raw.slice(0, 200));
  const asset = JSON.parse(raw);
  console.log('附件已上传:', asset.name, asset.size, 'B');
  console.log('发布页:', release.html_url);
};

main().catch((e) => { console.error('失败:', e.message); process.exit(1); });
