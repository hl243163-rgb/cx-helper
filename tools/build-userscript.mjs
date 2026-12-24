#!/usr/bin/env node
/**
 * CX Helper 构建脚本
 * 把 manifest 里声明的 content scripts 合并成单文件 userscript（Tampermonkey / Violentmonkey）。
 * 用法：node tools/build-userscript.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHECK_ONLY = process.argv.includes('--check');

const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const manifest = JSON.parse(read('manifest.json'));
const cs = manifest.content_scripts[0];

const header = `// ==UserScript==
// @name         CX Helper · 学习通网课助手（xeit 出品）
// @namespace    https://github.com/hl243163-rgb/cx-helper
// @homepageURL  https://github.com/hl243163-rgb/cx-helper
// @supportURL   https://github.com/hl243163-rgb/cx-helper/issues
// @author       xeit
// @license      MIT
// @version      ${manifest.version}
// @description  ${manifest.description}
${cs.matches.map((pattern) => '// @match        ' + pattern).join('\n')}
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// ==/UserScript==

(function () {
  'use strict';
  if (window.__cxHelperUserscript) return;
  window.__cxHelperUserscript = true;

  /* 注入面板样式 */
  var __css = ${JSON.stringify(read(cs.css[0]))};
  var __style = document.createElement('style');
  __style.id = 'cxp-style';
  __style.textContent = __css;
  (document.head || document.documentElement).appendChild(__style);
})();
`;

const parts = cs.js.map((file) => `\n/* ===================== ${file} ===================== */\n${read(file)}`);

const footer = `
/* ===================== userscript tail ===================== */
/* 题库与配置存储在油猴沙箱 GM_getValue / GM_setValue（与宿主页面 localStorage 隔离）。 */
`;

const out = (header + parts.join('\n') + footer).replace(/\r\n/g, '\n');

const dist = path.join(ROOT, 'dist');
const target = path.join(dist, 'cx-helper.user.js');

if (CHECK_ONLY) {
  if (!fs.existsSync(target)) {
    console.error('✗ dist/cx-helper.user.js 缺失，请先运行 node tools/build-userscript.mjs');
    process.exit(1);
  }
  const existing = fs.readFileSync(target, 'utf8');
  if (existing !== out) {
    console.error('✗ dist/cx-helper.user.js 与当前源码不一致，请运行 node tools/build-userscript.mjs 并提交更新');
    process.exit(1);
  }
  console.log('✓ dist/cx-helper.user.js 与当前源码完全一致 (' + (Buffer.byteLength(out, 'utf8') / 1024).toFixed(1) + ' KB)');
  process.exit(0);
}

fs.mkdirSync(dist, { recursive: true });
fs.writeFileSync(target, out, 'utf8');

const kb = (Buffer.byteLength(out, 'utf8') / 1024).toFixed(1);
console.log('built: dist/cx-helper.user.js (' + kb + ' KB)');
console.log('modules: ' + cs.js.length + ' 个');
cs.js.forEach((f) => console.log('  - ' + f));
