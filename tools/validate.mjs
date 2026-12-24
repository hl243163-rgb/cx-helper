#!/usr/bin/env node
/**
 * CX Helper 清单自检：不依赖浏览器，校验 manifest 结构与所有引用文件是否存在。
 * 用法：node tools/validate.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const warns = [];
const ok = [];

const readJson = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const exists = (p) => fs.existsSync(path.join(ROOT, p));

const manifest = readJson('manifest.json');

/* 必填字段 */
['manifest_version', 'name', 'version', 'description'].forEach((k) => {
  if (!manifest[k]) errors.push('缺少字段 ' + k);
  else ok.push(k + ' = ' + String(manifest[k]).slice(0, 60));
});

if (manifest.manifest_version !== 3) errors.push('manifest_version 必须为 3');
if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) errors.push('version 不是 x.y.z 形式');

/* 权限 */
const perms = manifest.permissions || [];
if (perms.indexOf('storage') < 0) errors.push('permissions 缺少 storage');
ok.push('permissions: ' + perms.join(', '));
const hostPerms = manifest.host_permissions || [];
const optHostPerms = manifest.optional_host_permissions || [];
if (hostPerms.some((p) => /\.edu\.cn/i.test(p))) {
  errors.push('host_permissions 不应包含泛匹配的 *.edu.cn');
}
if (optHostPerms.some((p) => p === 'http://*/*')) {
  errors.push('optional_host_permissions 不应包含明文泛匹配 http://*/*');
}
ok.push('host_permissions: ' + hostPerms.join(', '));
ok.push('optional_host_permissions: ' + optHostPerms.join(', '));

/* 后台 */
const sw = manifest.background && manifest.background.service_worker;
if (!sw) errors.push('缺少 background.service_worker');
else if (!exists(sw)) errors.push('service_worker 文件不存在: ' + sw);
else ok.push('service_worker: ' + sw);

/* action / options */
const popup = manifest.action && manifest.action.default_popup;
if (popup && !exists(popup)) errors.push('default_popup 不存在: ' + popup);
if (popup) ok.push('default_popup: ' + popup);

const opts = manifest.options_ui && manifest.options_ui.page;
if (opts && !exists(opts)) errors.push('options_ui 页面不存在: ' + opts);

/* 图标 */
const iconSets = [manifest.icons || {}, (manifest.action && manifest.action.default_icon) || {}];
iconSets.forEach((set, i) => {
  Object.keys(set).forEach((size) => {
    if (!exists(set[size])) errors.push('图标缺失(' + i + '/' + size + '): ' + set[size]);
    else ok.push('icon' + size + ': ' + set[size]);
  });
});

/* content scripts */
const cs = (manifest.content_scripts || [])[0];
if (!cs) errors.push('缺少 content_scripts');
else {
  if (!cs.matches || !cs.matches.length) errors.push('content_scripts.matches 为空');
  if ((cs.matches || []).some((p) => /\.edu\.cn/i.test(p))) {
    errors.push('content_scripts.matches 不应包含泛匹配的 *.edu.cn');
  }
  if (cs.all_frames !== true) warns.push('建议 all_frames: true（学习通是多层 iframe）');
  if (cs.run_at !== 'document_idle') warns.push('建议 run_at: document_idle');

  (cs.js || []).forEach((f) => {
    if (!exists(f)) errors.push('content script 不存在: ' + f);
    else if (!fs.statSync(path.join(ROOT, f)).size) errors.push('content script 为空: ' + f);
  });
  (cs.css || []).forEach((f) => {
    if (!exists(f)) errors.push('content css 不存在: ' + f);
  });
  ok.push('content_scripts: ' + (cs.js || []).length + ' js / ' + (cs.css || []).length + ' css');

  /* 关键文件顺序：util → defaults → config → bank → solver */
  const js = cs.js || [];
  const order = ['core/util.js', 'shared/defaults.js', 'core/config.js', 'core/bank.js', 'core/solver.js'];
  let last = -1;
  order.forEach((needle) => {
    const idx = js.findIndex((f) => f.indexOf(needle) >= 0);
    if (idx < 0) errors.push('content scripts 缺少 ' + needle);
    else {
      if (idx < last) errors.push('脚本顺序错误：' + needle + ' 必须在其依赖之后');
      last = idx;
    }
  });
}

/* web_accessible_resources */
(manifest.web_accessible_resources || []).forEach((w) => {
  (w.resources || []).forEach((r) => {
    if (/^src\/(?:popup|content\/ui)\b/i.test(r)) {
      errors.push('web_accessible_resources 不应暴露敏感界面资源: ' + r);
    }
    const clean = r.replace(/\*$/, '');
    if (clean && !exists(clean)) warns.push('web_accessible_resources 路径不存在: ' + r);
  });
});

/* 入口文件里的关键字符串（防止构建时丢模块） */
const bootSrc = fs.readFileSync(path.join(ROOT, 'src/content/boot.js'), 'utf8');
['loadCfg', 'bank.load', 'video.tick', 'quiz.tick', 'panel.mount'].forEach((needle) => {
  if (bootSrc.indexOf(needle) < 0) errors.push('boot.js 缺少 ' + needle);
});

const bgSrc = fs.readFileSync(path.join(ROOT, sw || 'src/background.js'), 'utf8');
['cx_ai_answer', 'cx_tiku_query', 'response_format', 'AbortController'].forEach((needle) => {
  if (bgSrc.indexOf(needle) < 0) errors.push('background.js 缺少 ' + needle);
});

/* 种子题库 */
try {
  const seed = readJson('data/bank.seed.json');
  if (!Array.isArray(seed.items) || seed.items.length < 50) errors.push('种子题库条数不足');
  else ok.push('seed bank: ' + seed.items.length + ' 条');
} catch (e) {
  errors.push('种子题库无法解析: ' + e.message);
}

/* 版本一致性校验 */
try {
  const pkg = readJson('package.json');
  if (pkg.version !== manifest.version) errors.push(`package.json version(${pkg.version}) 与 manifest(${manifest.version}) 不一致`);
  const utilSrc = fs.readFileSync(path.join(ROOT, 'src/content/core/util.js'), 'utf8');
  const mVer = utilSrc.match(/CXP\.VERSION\s*=\s*['"]([^'"]+)['"]/);
  if (!mVer || mVer[1] !== manifest.version) {
    errors.push(`util.js CXP.VERSION(${mVer ? mVer[1] : '缺失'}) 与 manifest(${manifest.version}) 不一致`);
  }
  if (exists('dist/cx-helper.user.js')) {
    const usHead = fs.readFileSync(path.join(ROOT, 'dist/cx-helper.user.js'), 'utf8').slice(0, 1400);
    const uVer = usHead.match(/\/\/\s*@version\s+(\S+)/);
    if (!uVer || uVer[1] !== manifest.version) {
      errors.push(`dist/cx-helper.user.js @version(${uVer ? uVer[1] : '缺失'}) 与 manifest(${manifest.version}) 不一致，请运行 npm run build`);
    }
    if (/\/\/\s*@grant\s+none\b/.test(usHead)) {
      errors.push('dist/cx-helper.user.js 不应使用 @grant none，应改用 GM_getValue / GM_setValue 沙箱存储');
    }
    if (!/\/\/\s*@grant\s+GM_getValue\b/.test(usHead) || !/\/\/\s*@grant\s+GM_setValue\b/.test(usHead)) {
      errors.push('dist/cx-helper.user.js 缺少 @grant GM_getValue / GM_setValue 声明');
    }
  }
} catch (e) {
  warns.push('版本一致性检查异常: ' + e.message);
}

/* 汇总 */
console.log('通过项：');
ok.forEach((s) => console.log('  ✓ ' + s));
if (warns.length) {
  console.log('\n提醒：');
  warns.forEach((s) => console.log('  ! ' + s));
}
if (errors.length) {
  console.log('\n错误：');
  errors.forEach((s) => console.log('  ✗ ' + s));
  process.exit(1);
}
console.log('\nmanifest 校验通过：0 error / ' + warns.length + ' warn');
