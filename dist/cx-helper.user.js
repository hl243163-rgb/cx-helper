// ==UserScript==
// @name         CX Helper · 学习通网课助手（xeit 出品）
// @namespace    https://github.com/hl243163-rgb/cx-helper
// @homepageURL  https://github.com/hl243163-rgb/cx-helper
// @supportURL   https://github.com/hl243163-rgb/cx-helper/issues
// @author       xeit
// @license      MIT
// @version      1.5.5
// @description  xeit 出品的学习通网页助手：视频自动播放/静音/倍速/续播、弹窗题与章节测验三通道作答（本地题库 / 外部题库接口 / DeepSeek）、回看页答案采集与整门课批量遍历、考试页人工复核守卫。
// @match        *://*.chaoxing.com/*
// @match        *://*.fanya.chaoxing.com/*
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// ==/UserScript==

(function () {
  'use strict';
  if (window.__cxHelperUserscript) return;
  window.__cxHelperUserscript = true;

  /* 注入面板样式 */
  var __css = "/* CX Helper · 悬浮控制面板样式 */\n#cxp-panel {\n  position: fixed;\n  right: 18px;\n  bottom: 18px;\n  z-index: 2147483000;\n  width: 306px;\n  min-width: 240px;\n  min-height: 40px;\n  font: 12px/1.5 -apple-system, \"Segoe UI\", \"Microsoft YaHei\", sans-serif;\n  color: #e8eef7;\n  background: rgba(18, 22, 30, 0.94);\n  border: 1px solid rgba(96, 168, 255, 0.28);\n  border-radius: 12px;\n  box-shadow: 0 18px 46px rgba(0, 0, 0, 0.42);\n  backdrop-filter: blur(10px);\n  overflow: hidden;\n  user-select: none;\n}\n\n#cxp-panel.min .cxp-body { display: none; }\n#cxp-panel.min { height: auto !important; }\n\n#cxp-panel .cxp-head {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  padding: 8px 10px;\n  cursor: move;\n  background: linear-gradient(90deg, rgba(56, 122, 255, 0.26), rgba(56, 122, 255, 0.04));\n}\n\n#cxp-panel .cxp-dot {\n  width: 7px; height: 7px; border-radius: 50%;\n  background: #46d17f; box-shadow: 0 0 8px #46d17f;\n}\n\n#cxp-panel .cxp-title { font-weight: 600; letter-spacing: .3px; }\n\n#cxp-panel .cxp-kind {\n  padding: 1px 6px;\n  border-radius: 6px;\n  background: rgba(86, 156, 255, 0.18);\n  color: #8fc0ff;\n  font-size: 11px;\n}\n\n#cxp-panel .cxp-spacer { flex: 1; }\n\n#cxp-panel button {\n  font: inherit;\n  color: #cfe0f7;\n  background: rgba(255, 255, 255, 0.06);\n  border: 1px solid rgba(255, 255, 255, 0.1);\n  border-radius: 7px;\n  padding: 3px 8px;\n  cursor: pointer;\n  transition: background .15s, border-color .15s;\n}\n\n#cxp-panel button:hover {\n  background: rgba(86, 156, 255, 0.24);\n  border-color: rgba(86, 156, 255, 0.5);\n}\n\n#cxp-panel .cxp-body { padding: 8px 10px 10px; }\n\n#cxp-panel .cxp-status {\n  font-size: 11.5px;\n  line-height: 1.45;\n  color: #a9bcd4;\n  margin-bottom: 7px;\n  min-height: 17px;\n  display: -webkit-box;\n  -webkit-line-clamp: 2;\n  -webkit-box-orient: vertical;\n  overflow: hidden;\n  word-break: break-all;\n}\n\n#cxp-panel .cxp-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 8px; }\n\n#cxp-panel .cxp-chip {\n  padding: 2px 8px;\n  border-radius: 20px;\n  font-size: 11px;\n  background: rgba(255, 255, 255, 0.06);\n  border: 1px solid rgba(255, 255, 255, 0.1);\n  color: #9fb3cc;\n  cursor: pointer;\n}\n\n#cxp-panel .cxp-chip.on {\n  background: rgba(70, 209, 127, 0.16);\n  border-color: rgba(70, 209, 127, 0.5);\n  color: #7ee6a8;\n}\n\n#cxp-panel .cxp-speed { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }\n#cxp-panel .cxp-speed input[type=\"range\"] { flex: 1; accent-color: #4f9dff; }\n#cxp-panel .cxp-speed b { color: #8fc0ff; min-width: 36px; text-align: right; }\n\n#cxp-panel .cxp-log {\n  height: 108px;\n  overflow-y: auto;\n  scrollbar-gutter: stable;\n  padding: 6px 7px 4px;\n  font-size: 11px;\n  line-height: 1.55;\n  color: #9db2cc;\n  background: rgba(0, 0, 0, 0.34);\n  border-radius: 8px;\n  border: 1px solid rgba(255, 255, 255, 0.06);\n  user-select: text;\n}\n\n#cxp-panel .cxp-log div { white-space: pre-wrap; word-break: break-all; }\n#cxp-panel .cxp-log .warn { color: #ffcf6b; }\n#cxp-panel .cxp-log .error { color: #ff8a8a; }\n#cxp-panel .cxp-log .time { color: #5b7191; margin-right: 4px; }\n\n#cxp-panel .cxp-foot {\n  display: grid;\n  grid-template-columns: 1fr 1fr;\n  gap: 6px;\n  margin-top: 8px;\n}\n\n#cxp-panel .cxp-foot button { padding: 4px 4px; font-size: 11px; }\n#cxp-panel .cxp-foot button.danger {\n  background: rgba(255, 90, 90, 0.18);\n  border-color: rgba(255, 90, 90, 0.45);\n  color: #ffb3b3;\n}\n\n/* 考试复核清单 */\n#cxp-panel .cxp-review {\n  margin-bottom: 8px;\n  padding: 6px 8px;\n  max-height: 112px;\n  overflow-y: auto;\n  font-size: 11px;\n  line-height: 1.5;\n  color: #ffc9c9;\n  background: rgba(255, 90, 90, 0.09);\n  border: 1px solid rgba(255, 90, 90, 0.3);\n  border-radius: 8px;\n}\n\n#cxp-panel .cxp-review-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 6px;\n  font-weight: 600;\n  color: #ff9a9a;\n  margin-bottom: 4px;\n}\n\n#cxp-panel .cxp-review-title {\n  flex: 1;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n#cxp-panel .cxp-review-tools { display: flex; gap: 4px; flex: 0 0 auto; }\n\n#cxp-panel .cxp-review-tools .mini {\n  font: inherit;\n  font-size: 10.5px;\n  line-height: 1;\n  padding: 3px 6px;\n  color: #ffd7d7;\n  background: rgba(255, 255, 255, 0.08);\n  border: 1px solid rgba(255, 255, 255, 0.16);\n  border-radius: 6px;\n  cursor: pointer;\n}\n\n#cxp-panel .cxp-review-tools .mini:hover { background: rgba(255, 255, 255, 0.16); }\n#cxp-panel .cxp-review-tools .mini.on {\n  background: rgba(255, 159, 67, 0.22);\n  border-color: rgba(255, 159, 67, 0.5);\n  color: #ffd8a8;\n}\n\n#cxp-panel .cxp-review-item {\n  padding: 2px 0;\n  cursor: pointer;\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n#cxp-panel .cxp-review-item:hover { color: #fff; text-decoration: underline; }\n\n#cxp-panel .cxp-review-more { color: #d99b9b; padding-top: 2px; }\n\n/* 品牌标记 */\n#cxp-panel .cxp-by {\n  font-size: 10px;\n  letter-spacing: .4px;\n  color: #6f88a8;\n  padding: 1px 5px;\n  border-radius: 5px;\n  background: rgba(255, 255, 255, 0.06);\n  border: 1px solid rgba(255, 255, 255, 0.08);\n}\n\n/* 扩展上下文失效横幅 */\n#cxp-panel .cxp-stale {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  margin-bottom: 8px;\n  padding: 6px 8px;\n  font-size: 11px;\n  line-height: 1.4;\n  color: #ffd0d0;\n  background: rgba(255, 90, 90, 0.14);\n  border: 1px solid rgba(255, 90, 90, 0.45);\n  border-radius: 8px;\n}\n\n#cxp-panel .cxp-stale-text { flex: 1; min-width: 0; word-break: break-all; }\n\n#cxp-panel .cxp-stale-btn {\n  flex: 0 0 auto;\n  font: inherit;\n  font-size: 10.5px;\n  padding: 3px 8px;\n  color: #fff;\n  background: rgba(255, 90, 90, 0.35);\n  border: 1px solid rgba(255, 90, 90, 0.6);\n  border-radius: 6px;\n  cursor: pointer;\n}\n\n#cxp-panel .cxp-stale-btn:hover { background: rgba(255, 90, 90, 0.55); }\n\n/* 版本号：一眼确认浏览器里跑的是哪一版 */\n#cxp-panel .cxp-ver {\n  font-size: 10px;\n  color: #7f9ec2;\n  padding: 1px 5px;\n  border-radius: 5px;\n  background: rgba(79, 157, 255, 0.12);\n  border: 1px solid rgba(79, 157, 255, 0.22);\n  letter-spacing: .2px;\n}\n\n/* ---------------- 拖拽改大小：八向手柄 ---------------- */\n#cxp-panel .cxp-rs {\n  position: absolute;\n  z-index: 4;\n  touch-action: none;\n}\n\n#cxp-panel .cxp-rs-n  { top: 0; left: 12px; right: 12px; height: 5px; cursor: ns-resize; }\n#cxp-panel .cxp-rs-s  { bottom: 0; left: 12px; right: 12px; height: 6px; cursor: ns-resize; }\n#cxp-panel .cxp-rs-e  { top: 12px; bottom: 12px; right: 0; width: 6px; cursor: ew-resize; }\n#cxp-panel .cxp-rs-w  { top: 12px; bottom: 12px; left: 0; width: 6px; cursor: ew-resize; }\n#cxp-panel .cxp-rs-ne { top: 0; right: 0; width: 12px; height: 12px; cursor: nesw-resize; }\n#cxp-panel .cxp-rs-nw { top: 0; left: 0; width: 12px; height: 12px; cursor: nwse-resize; }\n#cxp-panel .cxp-rs-se { bottom: 0; right: 0; width: 15px; height: 15px; cursor: nwse-resize; }\n#cxp-panel .cxp-rs-sw { bottom: 0; left: 0; width: 12px; height: 12px; cursor: nesw-resize; }\n\n/* 右下角抓手：一眼看出「这里能拖」 */\n#cxp-panel .cxp-rs-se::after {\n  content: '';\n  position: absolute;\n  right: 2px;\n  bottom: 2px;\n  width: 0;\n  height: 0;\n  border-style: solid;\n  border-width: 0 0 9px 9px;\n  border-color: transparent transparent rgba(143, 192, 255, 0.42) transparent;\n  border-bottom-right-radius: 3px;\n  transition: border-color .15s;\n}\n\n#cxp-panel .cxp-rs-se:hover::after { border-bottom-color: rgba(143, 192, 255, 0.85); }\n\n/* 手动指定高度后：日志区跟着长高，超出则整体滚动 */\n#cxp-panel.cxp-sized:not(.min) { display: flex; flex-direction: column; }\n#cxp-panel.cxp-sized:not(.min) .cxp-head { flex: 0 0 auto; }\n#cxp-panel.cxp-sized:not(.min) .cxp-body {\n  flex: 1 1 auto;\n  min-height: 0;\n  display: flex;\n  flex-direction: column;\n  overflow-y: auto;\n}\n#cxp-panel.cxp-sized:not(.min) .cxp-log {\n  flex: 1 1 auto;\n  height: auto;\n  min-height: 64px;\n}\n\n/* 暂停键：一键停掉全部自动化 */\n#cxp-panel .cxp-pause {\n  font-size: 13px;\n  line-height: 1;\n  padding: 2px 7px;\n  color: #ffd28a;\n  background: rgba(255, 170, 60, 0.14);\n  border-color: rgba(255, 170, 60, 0.35);\n}\n\n#cxp-panel .cxp-pause:hover {\n  background: rgba(255, 170, 60, 0.26);\n  border-color: rgba(255, 170, 60, 0.6);\n}\n\n#cxp-panel .cxp-pause.on {\n  color: #fff;\n  background: rgba(255, 110, 110, 0.36);\n  border-color: rgba(255, 110, 110, 0.7);\n}\n\n/* 暂停态：标题栏与状态点转成警示色 */\n#cxp-panel.cxp-paused .cxp-head {\n  background: linear-gradient(90deg, rgba(255, 96, 96, 0.3), rgba(255, 96, 96, 0.05));\n}\n\n#cxp-panel.cxp-paused .cxp-dot {\n  background: #ff8a8a;\n  box-shadow: 0 0 8px #ff8a8a;\n}\n\n/* 拖拽过程中别让文字被选中 */\n#cxp-panel.cxp-resizing,\n#cxp-panel.cxp-resizing .cxp-log { user-select: none; }\n\n/* 拖动 / 缩放中的降级渲染：关掉毛玻璃与大阴影，避免每帧重算背后模糊 */\n#cxp-panel.cxp-dragging {\n  -webkit-backdrop-filter: none !important;\n  backdrop-filter: none !important;\n  background: rgba(18, 22, 30, 0.985) !important;\n  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.34) !important;\n  transition: none !important;\n  will-change: transform;\n}\n\n/* 交互中禁用子元素过渡与选中高亮，拖动时不会出现闪动 */\n#cxp-panel.cxp-dragging *,\n#cxp-panel.cxp-dragging *::after { transition: none !important; }\n#cxp-panel.cxp-dragging .cxp-log { user-select: none; }\n";
  var __style = document.createElement('style');
  __style.id = 'cxp-style';
  __style.textContent = __css;
  (document.head || document.documentElement).appendChild(__style);
})();

/* ===================== src/content/core/util.js ===================== */
/* CX Helper · 基础工具层：DOM / 文本归一化 / 相似度 / 存储 / 跨 frame 通信 */
(() => {
  const CXP = (window.CXP = window.CXP || {});
  if (CXP.__utilReady) return;
  CXP.__utilReady = true;

  CXP.VERSION = '1.5.5';
  CXP.logs = [];
  CXP.listeners = [];
  CXP.status = CXP.status || {};

  const TRUSTED_HOST_RE = /(?:^|\.)chaoxing\.com$/i;
  const ALLOWED_STATUS_KEYS = new Set(['video', 'exam', 'batch']);
  CXP.ALLOWED_STATUS_KEYS = ['video', 'exam', 'batch'];

  CXP.isHttpUrl = (href) => {
    try {
      const u = new URL(String(href || '').trim());
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch (_) {
      return false;
    }
  };

  CXP.isChaoxingUrl = (href) => {
    try {
      const u = new URL(String(href || '').trim());
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
      return TRUSTED_HOST_RE.test(u.hostname);
    } catch (_) {
      return false;
    }
  };

  CXP.isTrustedOrigin = (origin) => {
    if (!origin || origin === 'null') return false;
    try {
      const u = new URL(String(origin));
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
      return TRUSTED_HOST_RE.test(u.hostname);
    } catch (_) {
      return false;
    }
  };

  CXP.isDescendantWindow = (rootWin, targetWin, depth) => {
    const d = depth || 0;
    if (!rootWin || !targetWin || d > 8) return false;
    let len = 0;
    try { len = rootWin.frames.length; } catch (_) { return false; }
    for (let i = 0; i < len; i++) {
      let child = null;
      try { child = rootWin.frames[i]; } catch (_) { continue; }
      if (!child) continue;
      if (child === targetWin) return true;
      if (CXP.isDescendantWindow(child, targetWin, d + 1)) return true;
    }
    return false;
  };

  /* 扩展身份在脚本加载时就记住：之后即使扩展被 reload 导致上下文失效，
     extId 仍然可用，用来拼 chrome-extension:// 地址开设置页。 */
  CXP.hasExt = (() => {
    try { return !!(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id); } catch (_) { return false; }
  })();
  CXP.extId = CXP.hasExt ? (() => { try { return chrome.runtime.id; } catch (_) { return ''; } })() : '';

  /* ---------------- 日志 ---------------- */
  const isTop = () => {
    try { return window.top === window; } catch (_) { return false; }
  };

  const resolveTopOrigin = () => {
    try {
      const o = window.top && window.top.location && window.top.location.origin;
      if (o && o !== 'null' && (CXP.isTrustedOrigin(o) || o === location.origin)) return o;
    } catch (_) {}
    try {
      if (typeof document !== 'undefined' && document.referrer) {
        const o = new URL(document.referrer).origin;
        if (CXP.isTrustedOrigin(o)) return o;
      }
    } catch (_) {}
    return '';
  };

  CXP.toTop = (msg) => {
    try {
      if (!msg || typeof msg !== 'object') return;
      if (isTop()) {
        if (msg.type === 'status') {
          if (!ALLOWED_STATUS_KEYS.has(msg.key)) return;
          CXP.status[msg.key] = msg.value;
          if (CXP.panel && CXP.panel.setStatus) CXP.panel.setStatus(msg.key, msg.value);
        }
        return;
      }
      if (msg.type === 'status' && !ALLOWED_STATUS_KEYS.has(msg.key)) return;
      if (CXP.hasExt) {
        void CXP.send({ type: 'cx_frame_to_top', payload: msg });
        return;
      }
      const targetOrigin = resolveTopOrigin();
      if (!targetOrigin) return;
      window.top.postMessage(Object.assign({ __cxp: 1 }, msg), targetOrigin);
    } catch (_) {}
  };

  /* 扩展模式下把日志批量送到后台日志中枢（设置页看板），避免每条一次消息 */
  const LOG_QUEUE_MAX = 20;
  const LOG_FLUSH_MS = 600;
  CXP._logQueue = [];
  let logFlushTimer = null;
  const flushLogQueue = () => {
    if (logFlushTimer) { clearTimeout(logFlushTimer); logFlushTimer = null; }
    const batch = CXP._logQueue.splice(0, LOG_QUEUE_MAX);
    if (!batch.length) return;
    void CXP.send({ type: 'cx_log_push', payload: { lines: batch } });
  };
  const enqueueLog = (line) => {
    if (!CXP.hasExt || (CXP.health && CXP.health.stale)) return;
    CXP._logQueue.push(Object.assign({ src: 'content' }, line));
    if (CXP._logQueue.length >= LOG_QUEUE_MAX) flushLogQueue();
    else if (!logFlushTimer) logFlushTimer = setTimeout(flushLogQueue, LOG_FLUSH_MS);
  };

  CXP.log = (msg, level = 'info') => {
    const line = { t: Date.now(), level, msg: String(msg), from: location.pathname.split('/').pop() || 'frame' };
    CXP.logs.push(line);
    if (CXP.logs.length > 400) CXP.logs.shift();
    CXP.listeners.forEach((fn) => { try { fn(line); } catch (_) {} });
    enqueueLog(line);
    if (!isTop()) CXP.toTop({ type: 'log', line });
    const tag = '[CX Helper]';
    if (level === 'error') console.warn(tag, msg);
    else if (level === 'warn') console.info(tag, msg);
    else console.log(tag, msg);
  };

  CXP.onLog = (fn) => {
    CXP.listeners.push(fn);
    return () => { CXP.listeners = CXP.listeners.filter((f) => f !== fn); };
  };

  /* ---------------- 基础 ---------------- */
  CXP.sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  CXP.fmt = (sec) => {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    return m + ':' + String(s % 60).padStart(2, '0');
  };

  CXP.q = (sel, root) => {
    try { return (root || document).querySelector(sel); } catch (_) { return null; }
  };

  CXP.qa = (sel, root) => {
    try { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); } catch (_) { return []; }
  };

  CXP.isVisible = (el) => {
    if (!el || !el.isConnected) return false;
    if (!el.getClientRects().length) return false;
    const st = getComputedStyle(el);
    if (st.visibility === 'hidden' || st.display === 'none') return false;
    return Number(st.opacity || 1) > 0.05;
  };

  CXP.pick = (sels, root) => {
    for (let i = 0; i < sels.length; i++) {
      const el = CXP.q(sels[i], root);
      if (el) return el;
    }
    return null;
  };

  CXP.pickVisible = (sels, root) => {
    for (let i = 0; i < sels.length; i++) {
      const list = CXP.qa(sels[i], root);
      for (let j = 0; j < list.length; j++) if (CXP.isVisible(list[j])) return list[j];
    }
    return null;
  };

  CXP.pickAllVisible = (sels, root) => {
    for (let i = 0; i < sels.length; i++) {
      const list = CXP.qa(sels[i], root).filter(CXP.isVisible);
      if (list.length) return list;
    }
    return [];
  };

  CXP.text = (el) => {
    const s = el ? String(el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim() : '';
    const map = CXP._fontMap;
    if (!map || !s) return s;
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      out += map[ch] || ch;
    }
    return out;
  };

  CXP.btnText = (el) => {
    if (!el) return '';
    if (String(el.tagName || '').toUpperCase() === 'INPUT') return String(el.value || '').replace(/\s+/g, ' ').trim();
    return CXP.text(el);
  };

  CXP.inPanel = (el) => !!(el && el.closest && el.closest('#cxp-panel'));

  CXP.attr = (el, name) => (el && el.getAttribute ? el.getAttribute(name) || '' : '');

  /* ---------------- 文本归一化 ---------------- */
  const FULLWIDTH = /[\uFF01-\uFF5E]/g;
  const TYPE_TAG_BRACKET = /[【\[][^】\]]{0,16}?(?:单选|多选|判断|填空|简答|论述|名词解释|不定项|计算|材料|阅读理解)[^】\]]{0,12}[】\]]/g;
  const TYPE_TAG_PAREN = /[（(]\s*(?:(?:单选|多选|判断|填空|简答|论述|名词解释|不定项|计算|材料|阅读理解)题?(?:\s*[,，、/]\s*\d+(?:\.\d+)?\s*分?)?|\d+(?:\.\d+)?\s*分)\s*[）)]/g;

  CXP.norm = (input) => String(input == null ? '' : input)
    .replace(FULLWIDTH, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, ' ')
    .replace(/^\s*(?:第\s*)?\d+\s*(?:题)?\s*[、.．)）]\s*/, '')
    .replace(TYPE_TAG_PAREN, '')
    .replace(/[（(]\s*[)）]/g, '')
    .replace(/[\s\u00a0]+/g, '')
    .replace(/[“”"'‘’`·]/g, '')
    .replace(/[，。；：、！？,.;:!?~—\-_/\\|\[\]{}<>《》]/g, '')
    .toLowerCase();

  /** 去掉题号与【单选题】/(单选题, 5.0分) 这类题型分值标签，保留纯题干 */
  CXP.cleanTitle = (raw) => String(raw || '')
    .replace(/^\s*\d+\s*[、.．)）]\s*/, '')
    .replace(TYPE_TAG_BRACKET, '')
    .replace(TYPE_TAG_PAREN, '')
    .replace(/\s+/g, ' ')
    .trim();

  const bigrams = (s) => {
    const out = new Map();
    for (let i = 0; i < s.length - 1; i++) {
      const g = s.slice(i, i + 2);
      out.set(g, (out.get(g) || 0) + 1);
    }
    return out;
  };

  /** Dice 系数，按字符二元组，0~1 */
  CXP.similar = (a, b) => {
    if (!a || !b) return 0;
    if (a === b) return 1;
    if (a.length < 2 || b.length < 2) return 0;
    const A = bigrams(a);
    const B = bigrams(b);
    let inter = 0;
    let total = 0;
    A.forEach((n, g) => { total += n; if (B.has(g)) inter += Math.min(n, B.get(g)); });
    B.forEach((n) => { total += n; });
    return (2 * inter) / total;
  };

  /* ---------------- 冷却器 ---------------- */
  const cool = new Map();
  CXP.cooldown = (key, ms) => {
    const now = Date.now();
    const last = cool.get(key) || 0;
    if (now - last < ms) return false;
    cool.set(key, now);
    return true;
  };

  CXP.waitFor = async (fn, opt) => {
    const o = Object.assign({ timeout: 20000, interval: 400 }, opt || {});
    const end = Date.now() + o.timeout;
    while (Date.now() < end) {
      try { const v = fn(); if (v) return v; } catch (_) {}
      await CXP.sleep(o.interval);
    }
    return null;
  };

  /* ---------------- 存储（扩展 / GM_* 油猴沙箱 / 本地降级） ---------------- */
  const hasExtStorage = () => {
    try { return typeof chrome !== 'undefined' && !!(chrome.storage && chrome.storage.local); } catch (_) { return false; }
  };

  const hasGmStorage = () => {
    try { return typeof GM_getValue === 'function' && typeof GM_setValue === 'function'; } catch (_) { return false; }
  };

  CXP.store = {
    async get(key) {
      const values = await this.getMany([key]);
      return values[key] ?? null;
    },
    getMany(keys) {
      return new Promise((resolve) => {
        if (CXP.hasExt || hasExtStorage()) {
          try {
            chrome.storage.local.get(keys, (res) => {
              const err = chrome.runtime && chrome.runtime.lastError;
              if (err) {
                const msg = String(err.message || err);
                if (/invalidated/i.test(msg)) CXP.markStale(msg);
                resolve({});
                return;
              }
              resolve(res || {});
            });
            return;
          } catch (e) {
            const msg = String((e && e.message) || e);
            if (/invalidated/i.test(msg) || CXP.ensureFresh().stale) CXP.markStale(msg);
            resolve({});
            return;
          }
        }
        if (hasGmStorage()) {
          resolve(Object.fromEntries(keys.map((key) => {
            try {
              const raw = GM_getValue(key, null);
              if (raw == null) return [key, null];
              return [key, typeof raw === 'string' ? JSON.parse(raw) : raw];
            } catch (_) {
              return [key, null];
            }
          })));
          return;
        }
        resolve(Object.fromEntries(keys.map((key) => {
          try { return [key, JSON.parse(localStorage.getItem(key) || 'null')]; }
          catch (_) { return [key, null]; }
        })));
      });
    },
    set(key, value) {
      return new Promise((resolve) => {
        if (CXP.hasExt || hasExtStorage()) {
          try {
            chrome.storage.local.set({ [key]: value }, () => {
              const err = chrome.runtime && chrome.runtime.lastError;
              if (err) {
                const msg = String(err.message || err);
                if (/invalidated/i.test(msg)) CXP.markStale(msg);
                else CXP.log('存储写入失败（' + key + '）：' + msg, 'error');
                resolve(false);
                return;
              }
              resolve(true);
            });
            return;
          } catch (e) {
            const msg = String((e && e.message) || e);
            CXP.markStale(msg);
            resolve(false);
            return;
          }
        }
        if (hasGmStorage()) {
          try {
            GM_setValue(key, JSON.stringify(value));
            resolve(true);
          } catch (_) {
            resolve(false);
          }
          return;
        }
        try {
          localStorage.setItem(key, JSON.stringify(value));
          resolve(true);
        } catch (_) {
          resolve(false);
        }
      });
    }
  };

  CXP.send = (msg) => new Promise((resolve) => {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage(msg, (res) => {
          const err = chrome.runtime.lastError;
          if (err) {
            const errMsg = String(err.message || err);
            if (/invalidated/i.test(errMsg) || CXP.ensureFresh().stale) {
              CXP.markStale(errMsg);
            }
            resolve({ error: errMsg });
            return;
          }
          resolve(res || null);
        });
        return;
      }
    } catch (e) {
      // 扩展被 reload/更新后，本页的 chrome.* 会抛 "Extension context invalidated"
      const errMsg = String((e && e.message) || e);
      if (/invalidated/i.test(errMsg) || CXP.ensureFresh().stale) {
        CXP.markStale(errMsg);
      }
      resolve({ error: errMsg });
      return;
    }
    resolve(null);
  });

  /* ---------------- 扩展上下文健康度 ---------------- */
  CXP.health = { stale: false, reason: '' };

  CXP.markStale = (reason) => {
    if (CXP.health.stale) return;
    CXP.health = { stale: true, reason: reason || '扩展上下文已失效' };
    CXP.log('扩展上下文失效：' + CXP.health.reason + '。请按 F5 刷新本页', 'error');
  };

  /**
   * 检查本页的扩展上下文是否还有效。
   * 失效（插件被 reload/更新）时返回 stale=true，界面据此提示刷新。
   */
  CXP.ensureFresh = () => {
    if (!CXP.hasExt) return { stale: false, reason: '' };
    try {
      const manifest = chrome.runtime.getManifest();
      if (manifest && manifest.version && manifest.version !== CXP.VERSION) {
        return {
          stale: true,
          reason: '插件已升级到 v' + manifest.version + '，本页仍运行 v' + CXP.VERSION
        };
      }
      return { stale: false, reason: '' };
    } catch (e) {
      return { stale: true, reason: '扩展上下文已失效（插件被重新加载或更新）' };
    }
  };

  /** 设置页地址：优先 chrome.runtime.getURL，失效后退到加载时记住的 extId */
  CXP.settingsUrl = () => {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
        return chrome.runtime.getURL('src/popup/popup.html');
      }
    } catch (_) {}
    return CXP.extId ? 'chrome-extension://' + CXP.extId + '/src/popup/popup.html' : '';
  };

  /* ---------------- 跨 frame 广播 ---------------- */
  CXP.broadcast = (msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (CXP.hasExt) {
      void CXP.send({ type: 'cx_frame_broadcast', payload: msg });
      return;
    }
    if (msg.type === 'cmd' && typeof CXP._dispatchCmd === 'function') {
      try { CXP._dispatchCmd(msg); } catch (_) {}
    }
    const payload = Object.assign({ __cxp: 1 }, msg);
    const seen = new Set();
    const walkDoc = (doc, depth) => {
      if (!doc || depth > 8) return;
      const frames = CXP.qa('iframe', doc);
      for (let i = 0; i < frames.length; i++) {
        const frame = frames[i];
        let win = null;
        try { win = frame.contentWindow; } catch (_) { continue; }
        if (!win || win === window || seen.has(win)) continue;
        seen.add(win);

        let targetOrigin = '';
        let childDoc = null;
        try {
          const o = win.location && win.location.origin;
          if (o && o !== 'null' && (CXP.isTrustedOrigin(o) || o === location.origin)) {
            targetOrigin = o;
            childDoc = frame.contentDocument || null;
          }
        } catch (_) {}

        if (!targetOrigin && frame.src) {
          try {
            const o = new URL(frame.src, location.href).origin;
            if (o && o !== 'null' && (CXP.isTrustedOrigin(o) || o === location.origin)) targetOrigin = o;
          } catch (_) {}
        }

        if (targetOrigin) {
          try { win.postMessage(payload, targetOrigin); } catch (_) {}
        }
        if (childDoc && childDoc !== doc) walkDoc(childDoc, depth + 1);
      }
    };
    try { walkDoc(document, 0); } catch (_) {}
  };

  const GENERIC_COURSE_TITLE = /^(?:做作业|测验|作业|考试|视频|视频播放|学习通|超星|超星学习通|章节测试|章节测验|查看作业|查看考试|任务点|任务点学习|学生学习|课程学习|Untitled)$/i;

  const extractCourseFromDoc = (doc) => {
    if (!doc) return '';
    const sels = ['#courseName', '.courseName', '.course-name', '[class*="courseName"]', '.course_title', '#course_title', '.courseTitle'];
    const el = CXP.pickVisible(sels, doc) || CXP.pick(sels, doc);
    const name = el ? CXP.text(el) : '';
    if (name && name.length <= 40 && !GENERIC_COURSE_TITLE.test(name)) return name;
    const t = String(doc.title || '').replace(/\s+/g, ' ').trim();
    const seg = t.split(/[-_—|·]/)[0].trim();
    return seg && seg.length <= 40 && !GENERIC_COURSE_TITLE.test(seg) ? seg : '';
  };

  /** 当前课程名：优先页面上的课程标题，其次文档标题首段；子 frame 同源时自动回溯顶层文档 */
  CXP.courseName = () => {
    const local = extractCourseFromDoc(document);
    if (local) return local;
    if (!isTop()) {
      try {
        const topDoc = window.top && window.top.document;
        if (topDoc && topDoc !== document) return extractCourseFromDoc(topDoc);
      } catch (_) {}
    }
    return '';
  };

  /* ---------------- 页面类型 ---------------- */
  CXP.pageKind = () => {
    const href = location.href;
    if (/\/work\/doHomeWork|dowork|work\/doWork|homework/i.test(href)) return 'homework';
    if (/\/exam\/test|\/mooc2\/exam/i.test(href)) return 'exam';
    if (/ananas\/modules\/video|videoplay/i.test(href)) return 'video';
    if (/studentstudy|knowledge\/cards/i.test(href)) return 'study';
    return 'other';
  };

  CXP.kindName = (k) => ({
    study: '章节学习页',
    homework: '测验/作业页',
    exam: '考试页',
    video: '视频播放器',
    other: '其他页面'
  }[k] || '未知');

  /* ---------------- 弹窗确认（作业提交确认框等） ---------------- */
  /* 兼容 layui / Element UI(.el-message-box) / Ant Design(.ant-modal) /
     Bootstrap(.modal) / iView(.ivu-modal) 等皮肤；按钮文案允许「确 定」这类空格写法。 */
  const CONFIRM_MODAL = [
    '[class*="layer"]', '[class*="pop"]', '[class*="dialog"]', '[class*="mask"]',
    '[class*="confirm"]', '[class*="modal"]', '[class*="message-box"]', '[class*="msgbox"]',
    '[role="dialog"]', '[role="alertdialog"]',
    '[id*="pop"]', '[id*="confirm"]', '[id*="dialog"]', '[id*="modal"]'
  ].join(',');
  const CONFIRM_DENY_TEXT = /(取消|返回|再想想|否|关闭|放弃|暂存|保存草稿|暂时保存|继续答题|不提交)/;
  const CONFIRM_DEFAULT_TEXT = /^(确定|确认|是|继续|好|好的|我知道了|确认提交|确定提交|确认交卷|确定交卷|提交|交卷|立即提交|立即交卷|确认要提交|确定要提交|确认继续|确定继续|ok|yes|confirm)$/i;
  const CONFIRM_STRONG_TEXT = /^(确定|确认|确认提交|确定提交|确认交卷|确定交卷|提交|交卷|ok|yes|confirm)$/i;

  CXP.clickConfirm = async (wordRe) => {
    const re = wordRe || CONFIRM_DEFAULT_TEXT;
    const cands = CXP.qa('a, button, span, div, input[type=button], input[type=submit]').filter((el) => {
      if (CXP.inPanel(el)) return false;
      if (!CXP.isVisible(el)) return false;
      const txt = CXP.btnText(el).replace(/\s+/g, '');
      if (!txt || CONFIRM_DENY_TEXT.test(txt)) return false;
      if (!re.test(txt)) return false;
      if (el.closest('.questionLi, .Zy_TItle, .answerList, .ans-videoquiz')) return false;
      return !!el.closest(CONFIRM_MODAL);
    });
    if (!cands.length) return false;
    const strong = cands.filter((el) => CONFIRM_STRONG_TEXT.test(CXP.btnText(el).replace(/\s+/g, '')));
    const pick = (strong.length ? strong : cands).slice(-1)[0];
    pick.click();
    await CXP.sleep(500);
    return true;
  };
})();


/* ===================== src/content/core/font-table.js ===================== */
/* CX Helper · 学习通字体反爬参考表
 * 生成方式：GB2312 全部 6763 个汉字，以思源黑体 CN Normal 渲染，
 * 裁剪包围盒 → 等比补方 → 16x16 二值化（行优先，每 8 bit 一字节，共 32 字节/字），
 * 拼接后 zlib 压缩并 base64 编码。运行时由 font-decode.js 解压并做汉明距离比对。 */
window.CXP_FONT_TABLE = {
  chars: "啊阿埃挨哎唉哀皑癌蔼矮艾碍爱隘鞍氨安俺按暗岸胺案肮昂盎凹敖熬翱袄傲奥懊澳芭捌扒叭吧笆八疤巴拔跋靶把耙坝霸罢爸白柏百摆佰败拜稗斑班搬扳般颁板版扮拌伴瓣半办绊邦帮梆榜膀绑棒磅蚌镑傍谤苞胞包褒剥薄雹保堡饱宝抱报暴豹鲍爆杯碑悲卑北辈背贝钡倍狈备惫焙被奔苯本笨崩绷甭泵蹦迸逼鼻比鄙笔彼碧蓖蔽毕毙毖币庇痹闭敝弊必辟壁臂避陛鞭边编贬扁便变卞辨辩辫遍标彪膘表鳖憋别瘪彬斌濒滨宾摈兵冰柄丙秉饼炳病并玻菠播拨钵波博勃搏铂箔伯帛舶脖膊渤泊驳捕卜哺补埠不布步簿部怖擦猜裁材才财睬踩采彩菜蔡餐参蚕残惭惨灿苍舱仓沧藏操糙槽曹草厕策侧册测层蹭插叉茬茶查碴搽察岔差诧拆柴豺搀掺蝉馋谗缠铲产阐颤昌猖场尝常长偿肠厂敞畅唱倡超抄钞朝嘲潮巢吵炒车扯撤掣彻澈郴臣辰尘晨忱沉陈趁衬撑称城橙成呈乘程惩澄诚承逞骋秤吃痴持匙池迟弛驰耻齿侈尺赤翅斥炽充冲虫崇宠抽酬畴踌稠愁筹仇绸瞅丑臭初出橱厨躇锄雏滁除楚础储矗搐触处揣川穿椽传船喘串疮窗幢床闯创吹炊捶锤垂春椿醇唇淳纯蠢戳绰疵茨磁雌辞慈瓷词此刺赐次聪葱囱匆从丛凑粗醋簇促蹿篡窜摧崔催脆瘁粹淬翠村存寸磋撮搓措挫错搭达答瘩打大呆歹傣戴带殆代贷袋待逮怠耽担丹单郸掸胆旦氮但惮淡诞弹蛋当挡党荡档刀捣蹈倒岛祷导到稻悼道盗德得的蹬灯登等瞪凳邓堤低滴迪敌笛狄涤翟嫡抵底地蒂第帝弟递缔颠掂滇碘点典靛垫电佃甸店惦奠淀殿碉叼雕凋刁掉吊钓调跌爹碟蝶迭谍叠丁盯叮钉顶鼎锭定订丢东冬董懂动栋侗恫冻洞兜抖斗陡豆逗痘都督毒犊独读堵睹赌杜镀肚度渡妒端短锻段断缎堆兑队对墩吨蹲敦顿囤钝盾遁掇哆多夺垛躲朵跺舵剁惰堕蛾峨鹅俄额讹娥恶厄扼遏鄂饿恩而儿耳尔饵洱二贰发罚筏伐乏阀法珐藩帆番翻樊矾钒繁凡烦反返范贩犯饭泛坊芳方肪房防妨仿访纺放菲非啡飞肥匪诽吠肺废沸费芬酚吩氛分纷坟焚汾粉奋份忿愤粪丰封枫蜂峰锋风疯烽逢冯缝讽奉凤佛否夫敷肤孵扶拂辐幅氟符伏俘服浮涪福袱弗甫抚辅俯釜斧脯腑府腐赴副覆赋复傅付阜父腹负富讣附妇缚咐噶嘎该改概钙盖溉干甘杆柑竿肝赶感秆敢赣冈刚钢缸肛纲岗港杠篙皋高膏羔糕搞镐稿告哥歌搁戈鸽胳疙割革葛格蛤阁隔铬个各给根跟耕更庚羹埂耿梗工攻功恭龚供躬公宫弓巩汞拱贡共钩勾沟苟狗垢构购够辜菇咕箍估沽孤姑鼓古蛊骨谷股故顾固雇刮瓜剐寡挂褂乖拐怪棺关官冠观管馆罐惯灌贯光广逛瑰规圭硅归龟闺轨鬼诡癸桂柜跪贵刽辊滚棍锅郭国果裹过哈骸孩海氦亥害骇酣憨邯韩含涵寒函喊罕翰撼捍旱憾悍焊汗汉夯杭航壕嚎豪毫郝好耗号浩呵喝荷菏核禾和何合盒貉阂河涸赫褐鹤贺嘿黑痕很狠恨哼亨横衡恒轰哄烘虹鸿洪宏弘红喉侯猴吼厚候后呼乎忽瑚壶葫胡蝴狐糊湖弧虎唬护互沪户花哗华猾滑画划化话槐徊怀淮坏欢环桓还缓换患唤痪豢焕涣宦幻荒慌黄磺蝗簧皇凰惶煌晃幌恍谎灰挥辉徽恢蛔回毁悔慧卉惠晦贿秽会烩汇讳诲绘荤昏婚魂浑混豁活伙火获或惑霍货祸击圾基机畸稽积箕肌饥迹激讥鸡姬绩缉吉极棘辑籍集及急疾汲即嫉级挤几脊己蓟技冀季伎祭剂悸济寄寂计记既忌际妓继纪嘉枷夹佳家加荚颊贾甲钾假稼价架驾嫁歼监坚尖笺间煎兼肩艰奸缄茧检柬碱硷拣捡简俭剪减荐槛鉴践贱见键箭件健舰剑饯渐溅涧建僵姜将浆江疆蒋桨奖讲匠酱降蕉椒礁焦胶交郊浇骄娇嚼搅铰矫侥脚狡角饺缴绞剿教酵轿较叫窖揭接皆秸街阶截劫节桔杰捷睫竭洁结解姐戒藉芥界借介疥诫届巾筋斤金今津襟紧锦仅谨进靳晋禁近烬浸尽劲荆兢茎睛晶鲸京惊精粳经井警景颈静境敬镜径痉靖竟竞净炯窘揪究纠玖韭久灸九酒厩救旧臼舅咎就疚鞠拘狙疽居驹菊局咀矩举沮聚拒据巨具距踞锯俱句惧炬剧捐鹃娟倦眷卷绢撅攫抉掘倔爵觉决诀绝均菌钧军君峻俊竣浚郡骏喀咖卡咯开揩楷凯慨刊堪勘坎砍看康慷糠扛抗亢炕考拷烤靠坷苛柯棵磕颗科壳咳可渴克刻客课肯啃垦恳坑吭空恐孔控抠口扣寇枯哭窟苦酷库裤夸垮挎跨胯块筷侩快宽款匡筐狂框矿眶旷况亏盔岿窥葵奎魁傀馈愧溃坤昆捆困括扩廓阔垃拉喇蜡腊辣啦莱来赖蓝婪栏拦篮阑兰澜谰揽览懒缆烂滥琅榔狼廊郎朗浪捞劳牢老佬姥酪烙涝勒乐雷镭蕾磊累儡垒擂肋类泪棱楞冷厘梨犁黎篱狸离漓理李里鲤礼莉荔吏栗丽厉励砾历利傈例俐痢立粒沥隶力璃哩俩联莲连镰廉怜涟帘敛脸链恋炼练粮凉梁粱良两辆量晾亮谅撩聊僚疗燎寥辽潦了撂镣廖料列裂烈劣猎琳林磷霖临邻鳞淋凛赁吝拎玲菱零龄铃伶羚凌灵陵岭领另令溜琉榴硫馏留刘瘤流柳六龙聋咙笼窿隆垄拢陇楼娄搂篓漏陋芦卢颅庐炉掳卤虏鲁麓碌露路赂鹿潞禄录陆戮驴吕铝侣旅履屡缕虑氯律率滤绿峦挛孪滦卵乱掠略抡轮伦仑沦纶论萝螺罗逻锣箩骡裸落洛骆络妈麻玛码蚂马骂嘛吗埋买麦卖迈脉瞒馒蛮满蔓曼慢漫谩芒茫盲氓忙莽猫茅锚毛矛铆卯茂冒帽貌贸么玫枚梅酶霉煤没眉媒镁每美昧寐妹媚门闷们萌蒙檬盟锰猛梦孟眯醚靡糜迷谜弥米秘觅泌蜜密幂棉眠绵冕免勉娩缅面苗描瞄藐秒渺庙妙蔑灭民抿皿敏悯闽明螟鸣铭名命谬摸摹蘑模膜磨摩魔抹末莫墨默沫漠寞陌谋牟某拇牡亩姆母墓暮幕募慕木目睦牧穆拿哪呐钠那娜纳氖乃奶耐奈南男难囊挠脑恼闹淖呢馁内嫩能妮霓倪泥尼拟你匿腻逆溺蔫拈年碾撵捻念娘酿鸟尿捏聂孽啮镊镍涅您柠狞凝宁拧泞牛扭钮纽脓浓农弄奴努怒女暖虐疟挪懦糯诺哦欧鸥殴藕呕偶沤啪趴爬帕怕琶拍排牌徘湃派攀潘盘磐盼畔判叛乓庞旁耪胖抛咆刨炮袍跑泡呸胚培裴赔陪配佩沛喷盆砰抨烹澎彭蓬棚硼篷膨朋鹏捧碰坯砒霹批披劈琵毗啤脾疲皮匹痞僻屁譬篇偏片骗飘漂瓢票撇瞥拼频贫品聘乒坪苹萍平凭瓶评屏坡泼颇婆破魄迫粕剖扑铺仆莆葡菩蒲埔朴圃普浦谱曝瀑期欺栖戚妻七凄漆柒沏其棋奇歧畦崎脐齐旗祈祁骑起岂乞企启契砌器气迄弃汽泣讫掐恰洽牵扦钎铅千迁签仟谦乾黔钱钳前潜遣浅谴堑嵌欠歉枪呛腔羌墙蔷强抢橇锹敲悄桥瞧乔侨巧鞘撬翘峭俏窍切茄且怯窃钦侵亲秦琴勤芹擒禽寝沁青轻氢倾卿清擎晴氰情顷请庆琼穷秋丘邱球求囚酋泅趋区蛆曲躯屈驱渠取娶龋趣去圈颧权醛泉全痊拳犬券劝缺炔瘸却鹊榷确雀裙群然燃冉染瓤壤攘嚷让饶扰绕惹热壬仁人忍韧任认刃妊纫扔仍日戎茸蓉荣融熔溶容绒冗揉柔肉茹蠕儒孺如辱乳汝入褥软阮蕊瑞锐闰润若弱撒洒萨腮鳃塞赛三叁伞散桑嗓丧搔骚扫嫂瑟色涩森僧莎砂杀刹沙纱傻啥煞筛晒珊苫杉山删煽衫闪陕擅赡膳善汕扇缮墒伤商赏晌上尚裳梢捎稍烧芍勺韶少哨邵绍奢赊蛇舌舍赦摄射慑涉社设砷申呻伸身深娠绅神沈审婶甚肾慎渗声生甥牲升绳省盛剩胜圣师失狮施湿诗尸虱十石拾时什食蚀实识史矢使屎驶始式示士世柿事拭誓逝势是嗜噬适仕侍释饰氏市恃室视试收手首守寿授售受瘦兽蔬枢梳殊抒输叔舒淑疏书赎孰熟薯暑曙署蜀黍鼠属术述树束戍竖墅庶数漱恕刷耍摔衰甩帅栓拴霜双爽谁水睡税吮瞬顺舜说硕朔烁斯撕嘶思私司丝死肆寺嗣四伺似饲巳松耸怂颂送宋讼诵搜艘擞嗽苏酥俗素速粟僳塑溯宿诉肃酸蒜算虽隋随绥髓碎岁穗遂隧祟孙损笋蓑梭唆缩琐索锁所塌他它她塔獭挞蹋踏胎苔抬台泰酞太态汰坍摊贪瘫滩坛檀痰潭谭谈坦毯袒碳探叹炭汤塘搪堂棠膛唐糖倘躺淌趟烫掏涛滔绦萄桃逃淘陶讨套特藤腾疼誊梯剔踢锑提题蹄啼体替嚏惕涕剃屉天添填田甜恬舔腆挑条迢眺跳贴铁帖厅听烃汀廷停亭庭挺艇通桐酮瞳同铜彤童桶捅筒统痛偷投头透凸秃突图徒途涂屠土吐兔湍团推颓腿蜕褪退吞屯臀拖托脱鸵陀驮驼椭妥拓唾挖哇蛙洼娃瓦袜歪外豌弯湾玩顽丸烷完碗挽晚皖惋宛婉万腕汪王亡枉网往旺望忘妄威巍微危韦违桅围唯惟为潍维苇萎委伟伪尾纬未蔚味畏胃喂魏位渭谓尉慰卫瘟温蚊文闻纹吻稳紊问嗡翁瓮挝蜗涡窝我斡卧握沃巫呜钨乌污诬屋无芜梧吾吴毋武五捂午舞伍侮坞戊雾晤物勿务悟误昔熙析西硒矽晰嘻吸锡牺稀息希悉膝夕惜熄烯溪汐犀檄袭席习媳喜铣洗系隙戏细瞎虾匣霞辖暇峡侠狭下厦夏吓掀锨先仙鲜纤咸贤衔舷闲涎弦嫌显险现献县腺馅羡宪陷限线相厢镶香箱襄湘乡翔祥详想响享项巷橡像向象萧硝霄削哮嚣销消宵淆晓小孝校肖啸笑效楔些歇蝎鞋协挟携邪斜胁谐写械卸蟹懈泄泻谢屑薪芯锌欣辛新忻心信衅星腥猩惺兴刑型形邢行醒幸杏性姓兄凶胸匈汹雄熊休修羞朽嗅锈秀袖绣墟戌需虚嘘须徐许蓄酗叙旭序畜恤絮婿绪续轩喧宣悬旋玄选癣眩绚靴薛学穴雪血勋熏循旬询寻驯巡殉汛训讯逊迅压押鸦鸭呀丫芽牙蚜崖衙涯雅哑亚讶焉咽阉烟淹盐严研蜒岩延言颜阎炎沿奄掩眼衍演艳堰燕厌砚雁唁彦焰宴谚验殃央鸯秧杨扬佯疡羊洋阳氧仰痒养样漾邀腰妖瑶摇尧遥窑谣姚咬舀药要耀椰噎耶爷野冶也页掖业叶曳腋夜液一壹医揖铱依伊衣颐夷遗移仪胰疑沂宜姨彝椅蚁倚已乙矣以艺抑易邑屹亿役臆逸肄疫亦裔意毅忆义益溢诣议谊译异翼翌绎茵荫因殷音阴姻吟银淫寅饮尹引隐印英樱婴鹰应缨莹萤营荧蝇迎赢盈影颖硬映哟拥佣臃痈庸雍踊蛹咏泳涌永恿勇用幽优悠忧尤由邮铀犹油游酉有友右佑釉诱又幼迂淤于盂榆虞愚舆余俞逾鱼愉渝渔隅予娱雨与屿禹宇语羽玉域芋郁吁遇喻峪御愈欲狱育誉浴寓裕预豫驭鸳渊冤元垣袁原援辕园员圆猿源缘远苑愿怨院曰约越跃钥岳粤月悦阅耘云郧匀陨允运蕴酝晕韵孕匝砸杂栽哉灾宰载再在咱攒暂赞赃脏葬遭糟凿藻枣早澡蚤躁噪造皂灶燥责择则泽贼怎增憎曾赠扎喳渣札轧铡闸眨栅榨咋乍炸诈摘斋宅窄债寨瞻毡詹粘沾盏斩辗崭展蘸栈占战站湛绽樟章彰漳张掌涨杖丈帐账仗胀瘴障招昭找沼赵照罩兆肇召遮折哲蛰辙者锗蔗这浙珍斟真甄砧臻贞针侦枕疹诊震振镇阵蒸挣睁征狰争怔整拯正政帧症郑证芝枝支吱蜘知肢脂汁之织职直植殖执值侄址指止趾只旨纸志挚掷至致置帜峙制智秩稚质炙痔滞治窒中盅忠钟衷终种肿重仲众舟周州洲诌粥轴肘帚咒皱宙昼骤珠株蛛朱猪诸诛逐竹烛煮拄瞩嘱主著柱助蛀贮铸筑住注祝驻抓爪拽专砖转撰赚篆桩庄装妆撞壮状椎锥追赘坠缀谆准捉拙卓桌琢茁酌啄着灼浊兹咨资姿滋淄孜紫仔籽滓子自渍字鬃棕踪宗综总纵邹走奏揍租足卒族祖诅阻组钻纂嘴醉最罪尊遵昨左佐柞做作坐座亍丌兀丐廿卅丕亘丞鬲孬噩丨禺丿匕乇夭爻卮氐囟胤馗毓睾鼗丶亟鼐乜乩亓芈孛啬嘏仄厍厝厣厥厮靥赝匚叵匦匮匾赜卦卣刂刈刎刭刳刿剀剌剞剡剜蒯剽劂劁劐劓冂罔亻仃仉仂仨仡仫仞伛仳伢佤仵伥伧伉伫佞佧攸佚佝佟佗伲伽佶佴侑侉侃侏佾佻侪佼侬侔俦俨俪俅俚俣俜俑俟俸倩偌俳倬倏倮倭俾倜倌倥倨偾偃偕偈偎偬偻傥傧傩傺僖儆僭僬僦僮儇儋仝氽佘佥俎龠汆籴兮巽黉馘冁夔勹匍訇匐凫夙兕亠兖亳衮袤亵脔裒禀嬴蠃羸冫冱冽冼凇冖冢冥讠讦讧讪讴讵讷诂诃诋诏诎诒诓诔诖诘诙诜诟诠诤诨诩诮诰诳诶诹诼诿谀谂谄谇谌谏谑谒谔谕谖谙谛谘谝谟谠谡谥谧谪谫谮谯谲谳谵谶卩卺阝阢阡阱阪阽阼陂陉陔陟陧陬陲陴隈隍隗隰邗邛邝邙邬邡邴邳邶邺邸邰郏郅邾郐郄郇郓郦郢郜郗郛郫郯郾鄄鄢鄞鄣鄱鄯鄹酃酆刍奂劢劬劭劾哿勐勖勰叟燮矍廴凵凼鬯厶弁畚巯坌垩垡塾墼壅壑圩圬圪圳圹圮圯坜圻坂坩垅坫垆坼坻坨坭坶坳垭垤垌垲埏垧垴垓垠埕埘埚埙埒垸埴埯埸埤埝堋堍埽埭堀堞堙塄堠塥塬墁墉墚墀馨鼙懿艹艽艿芏芊芨芄芎芑芗芙芫芸芾芰苈苊苣芘芷芮苋苌苁芩芴芡芪芟苄苎芤苡茉苷苤茏茇苜苴苒苘茌苻苓茑茚茆茔茕苠苕茜荑荛荜茈莒茼茴茱莛荞茯荏荇荃荟荀茗荠茭茺茳荦荥荨茛荩荬荪荭荮莰荸莳莴莠莪莓莜莅荼莶莩荽莸荻莘莞莨莺莼菁萁菥菘堇萘萋菝菽菖萜萸萑萆菔菟萏萃菸菹菪菅菀萦菰菡葜葑葚葙葳蒇蒈葺蒉葸萼葆葩葶蒌蒎萱葭蓁蓍蓐蓦蒽蓓蓊蒿蒺蓠蒡蒹蒴蒗蓥蓣蔌甍蔸蓰蔹蔟蔺蕖蔻蓿蓼蕙蕈蕨蕤蕞蕺瞢蕃蕲蕻薤薨薇薏蕹薮薜薅薹薷薰藓藁藜藿蘧蘅蘩蘖蘼廾弈夼奁耷奕奚奘匏尢尥尬尴扌扪抟抻拊拚拗拮挢拶挹捋捃掭揶捱捺掎掴捭掬掊捩掮掼揲揸揠揿揄揞揎摒揆掾摅摁搋搛搠搌搦搡摞撄摭撖摺撷撸撙撺擀擐擗擤擢攉攥攮弋忒甙弑卟叱叽叩叨叻吒吖吆呋呒呓呔呖呃吡呗呙吣吲咂咔呷呱呤咚咛咄呶呦咝哐咭哂咴哒咧咦哓哔呲咣哕咻咿哌哙哚哜咩咪咤哝哏哞唛哧唠哽唔哳唢唣唏唑唧唪啧喏喵啉啭啁啕唿啐唼唷啖啵啶啷唳唰啜喋嗒喃喱喹喈喁喟啾嗖喑啻嗟喽喾喔喙嗪嗷嗉嘟嗑嗫嗬嗔嗦嗝嗄嗯嗥嗲嗳嗌嗍嗨嗵嗤辔嘞嘈嘌嘁嘤嘣嗾嘀嘧嘭噘嘹噗嘬噍噢噙噜噌噔嚆噤噱噫噻噼嚅嚓嚯囔囗囝囡囵囫囹囿圄圊圉圜帏帙帔帑帱帻帼帷幄幔幛幞幡岌屺岍岐岖岈岘岙岑岚岜岵岢岽岬岫岱岣峁岷峄峒峤峋峥崂崃崧崦崮崤崞崆崛嵘崾崴崽嵬嵛嵯嵝嵫嵋嵊嵩嵴嶂嶙嶝豳嶷巅彳彷徂徇徉後徕徙徜徨徭徵徼衢彡犭犰犴犷犸狃狁狎狍狒狨狯狩狲狴狷猁狳猃狺狻猗猓猡猊猞猝猕猢猹猥猬猸猱獐獍獗獠獬獯獾舛夥飧夤夂饣饧饨饩饪饫饬饴饷饽馀馄馇馊馍馐馑馓馔馕庀庑庋庖庥庠庹庵庾庳赓廒廑廛廨廪膺忄忉忖忏怃忮怄忡忤忾怅怆忪忭忸怙怵怦怛怏怍怩怫怊怿怡恸恹恻恺恂恪恽悖悚悭悝悃悒悌悛惬悻悱惝惘惆惚悴愠愦愕愣惴愀愎愫慊慵憬憔憧憷懔懵忝隳闩闫闱闳闵闶闼闾阃阄阆阈阊阋阌阍阏阒阕阖阗阙阚丬爿戕氵汔汜汊沣沅沐沔沌汨汩汴汶沆沩泐泔沭泷泸泱泗沲泠泖泺泫泮沱泓泯泾洹洧洌浃浈洇洄洙洎洫浍洮洵洚浏浒浔洳涑浯涞涠浞涓涔浜浠浼浣渚淇淅淞渎涿淠渑淦淝淙渖涫渌涮渫湮湎湫溲湟溆湓湔渲渥湄滟溱溘滠漭滢溥溧溽溻溷滗溴滏溏滂溟潢潆潇漤漕滹漯漶潋潴漪漉漩澉澍澌潸潲潼潺濑濉澧澹澶濂濡濮濞濠濯瀚瀣瀛瀹瀵灏灞宀宄宕宓宥宸甯骞搴寤寮褰寰蹇謇辶迓迕迥迮迤迩迦迳迨逅逄逋逦逑逍逖逡逵逶逭逯遄遑遒遐遨遘遢遛暹遴遽邂邈邃邋彐彗彖彘尻咫屐屙孱屣屦羼弪弩弭艴弼鬻屮妁妃妍妩妪妣妗姊妫妞妤姒妲妯姗妾娅娆姝娈姣姘姹娌娉娲娴娑娣娓婀婧婊婕娼婢婵胬媪媛婷婺媾嫫媲嫒嫔媸嫠嫣嫱嫖嫦嫘嫜嬉嬗嬖嬲嬷孀尕尜孚孥孳孑孓孢驵驷驸驺驿驽骀骁骅骈骊骐骒骓骖骘骛骜骝骟骠骢骣骥骧纟纡纣纥纨纩纭纰纾绀绁绂绉绋绌绐绔绗绛绠绡绨绫绮绯绱绲缍绶绺绻绾缁缂缃缇缈缋缌缏缑缒缗缙缜缛缟缡缢缣缤缥缦缧缪缫缬缭缯缰缱缲缳缵幺畿巛甾邕玎玑玮玢玟珏珂珑玷玳珀珉珈珥珙顼琊珩珧珞玺珲琏琪瑛琦琥琨琰琮琬琛琚瑁瑜瑗瑕瑙瑷瑭瑾璜璎璀璁璇璋璞璨璩璐璧瓒璺韪韫韬杌杓杞杈杩枥枇杪杳枘枧杵枨枞枭枋杷杼柰栉柘栊柩枰栌柙枵柚枳柝栀柃枸柢栎柁柽栲栳桠桡桎桢桄桤梃栝桕桦桁桧桀栾桊桉栩梵梏桴桷梓桫棂楮棼椟椠棹椤棰椋椁楗棣椐楱椹楠楂楝榄楫榀榘楸椴槌榇榈槎榉楦楣楹榛榧榻榫榭槔榱槁槊槟榕槠榍槿樯槭樗樘橥槲橄樾檠橐橛樵檎橹樽樨橘橼檑檐檩檗檫猷獒殁殂殇殄殒殓殍殚殛殡殪轫轭轱轲轳轵轶轸轷轹轺轼轾辁辂辄辇辋辍辎辏辘辚軎戋戗戛戟戢戡戥戤戬臧瓯瓴瓿甏甑甓攴旮旯旰昊昙杲昃昕昀炅曷昝昴昱昶昵耆晟晔晁晏晖晡晗晷暄暌暧暝暾曛曜曦曩贲贳贶贻贽赀赅赆赈赉赇赍赕赙觇觊觋觌觎觏觐觑牮犟牝牦牯牾牿犄犋犍犏犒挈挲掰搿擘耄毪毳毽毵毹氅氇氆氍氕氘氙氚氡氩氤氪氲攵敕敫牍牒牖爰虢刖肟肜肓肼朊肽肱肫肭肴肷胧胨胩胪胛胂胄胙胍胗朐胝胫胱胴胭脍脎胲胼朕脒豚脶脞脬脘脲腈腌腓腴腙腚腱腠腩腼腽腭腧塍媵膈膂膑滕膣膪臌朦臊膻臁膦欤欷欹歃歆歙飑飒飓飕飙飚殳彀毂觳斐齑斓於旆旄旃旌旎旒旖炀炜炖炝炻烀炷炫炱烨烊焐焓焖焯焱煳煜煨煅煲煊煸煺熘熳熵熨熠燠燔燧燹爝爨灬焘煦熹戾戽扃扈扉礻祀祆祉祛祜祓祚祢祗祠祯祧祺禅禊禚禧禳忑忐怼恝恚恧恁恙恣悫愆愍慝憩憝懋懑戆肀聿沓泶淼矶矸砀砉砗砘砑斫砭砜砝砹砺砻砟砼砥砬砣砩硎硭硖硗砦硐硇硌硪碛碓碚碇碜碡碣碲碹碥磔磙磉磬磲礅磴礓礤礞礴龛黹黻黼盱眄眍盹眇眈眚眢眙眭眦眵眸睐睑睇睃睚睨睢睥睿瞍睽瞀瞌瞑瞟瞠瞰瞵瞽町畀畎畋畈畛畲畹疃罘罡罟詈罨罴罱罹羁罾盍盥蠲钅钆钇钋钊钌钍钏钐钔钗钕钚钛钜钣钤钫钪钭钬钯钰钲钴钶钷钸钹钺钼钽钿铄铈铉铊铋铌铍铎铐铑铒铕铖铗铙铘铛铞铟铠铢铤铥铧铨铪铩铫铮铯铳铴铵铷铹铼铽铿锃锂锆锇锉锊锍锎锏锒锓锔锕锖锘锛锝锞锟锢锪锫锩锬锱锲锴锶锷锸锼锾锿镂锵镄镅镆镉镌镎镏镒镓镔镖镗镘镙镛镞镟镝镡镢镤镥镦镧镨镩镪镫镬镯镱镲镳锺矧矬雉秕秭秣秫稆嵇稃稂稞稔稹稷穑黏馥穰皈皎皓皙皤瓞瓠甬鸠鸢鸨鸩鸪鸫鸬鸲鸱鸶鸸鸷鸹鸺鸾鹁鹂鹄鹆鹇鹈鹉鹋鹌鹎鹑鹕鹗鹚鹛鹜鹞鹣鹦鹧鹨鹩鹪鹫鹬鹱鹭鹳疒疔疖疠疝疬疣疳疴疸痄疱疰痃痂痖痍痣痨痦痤痫痧瘃痱痼痿瘐瘀瘅瘌瘗瘊瘥瘘瘕瘙瘛瘼瘢瘠癀瘭瘰瘿瘵癃瘾瘳癍癞癔癜癖癫癯翊竦穸穹窀窆窈窕窦窠窬窨窭窳衤衩衲衽衿袂袢裆袷袼裉裢裎裣裥裱褚裼裨裾裰褡褙褓褛褊褴褫褶襁襦襻疋胥皲皴矜耒耔耖耜耠耢耥耦耧耩耨耱耋耵聃聆聍聒聩聱覃顸颀颃颉颌颍颏颔颚颛颞颟颡颢颥颦虍虔虬虮虿虺虼虻蚨蚍蚋蚬蚝蚧蚣蚪蚓蚩蚶蛄蚵蛎蚰蚺蚱蚯蛉蛏蚴蛩蛱蛲蛭蛳蛐蜓蛞蛴蛟蛘蛑蜃蜇蛸蜈蜊蜍蜉蜣蜻蜞蜥蜮蜚蜾蝈蜴蜱蜩蜷蜿螂蜢蝽蝾蝻蝠蝰蝌蝮螋蝓蝣蝼蝤蝙蝥螓螯螨蟒蟆螈螅螭螗螃螫蟥螬螵螳蟋蟓螽蟑蟀蟊蟛蟪蟠蟮蠖蠓蟾蠊蠛蠡蠹蠼缶罂罄罅舐竺竽笈笃笄笕笊笫笏筇笸笪笙笮笱笠笥笤笳笾笞筘筚筅筵筌筝筠筮筻筢筲筱箐箦箧箸箬箝箨箅箪箜箢箫箴篑篁篌篝篚篥篦篪簌篾篼簏簖簋簟簪簦簸籁籀臾舁舂舄臬衄舡舢舣舭舯舨舫舸舻舳舴舾艄艉艋艏艚艟艨衾袅袈裘裟襞羝羟羧羯羰羲籼敉粑粝粜粞粢粲粼粽糁糇糌糍糈糅糗糨艮暨羿翎翕翥翡翦翩翮翳糸絷綦綮繇纛麸麴赳趄趔趑趱赧赭豇豉酊酐酎酏酤酢酡酰酩酯酽酾酲酴酹醌醅醐醍醑醢醣醪醭醮醯醵醴醺豕鹾趸跫踅蹙蹩趵趿趼趺跄跖跗跚跞跎跏跛跆跬跷跸跣跹跻跤踉跽踔踝踟踬踮踣踯踺蹀踹踵踽踱蹉蹁蹂蹑蹒蹊蹰蹶蹼蹯蹴躅躏躔躐躜躞豸貂貊貅貘貔斛觖觞觚觜觥觫觯訾謦靓雩雳雯霆霁霈霏霎霪霭霰霾龀龃龅龆龇龈龉龊龌黾鼋鼍隹隼隽雎雒瞿雠銎銮鋈錾鍪鏊鎏鐾鑫鱿鲂鲅鲆鲇鲈稣鲋鲎鲐鲑鲒鲔鲕鲚鲛鲞鲟鲠鲡鲢鲣鲥鲦鲧鲨鲩鲫鲭鲮鲰鲱鲲鲳鲴鲵鲶鲷鲺鲻鲼鲽鳄鳅鳆鳇鳊鳋鳌鳍鳎鳏鳐鳓鳔鳕鳗鳘鳙鳜鳝鳟鳢靼鞅鞑鞒鞔鞯鞫鞣鞲鞴骱骰骷鹘骶骺骼髁髀髅髂髋髌髑魅魃魇魉魈魍魑飨餍餮饕饔髟髡髦髯髫髻髭髹鬈鬏鬓鬟鬣麽麾縻麂麇麈麋麒鏖麝麟黛黜黝黠黟黢黩黧黥黪黯鼢鼬鼯鼹鼷鼽鼾齄",
  b64: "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"
};


/* ===================== src/content/core/font-decode.js ===================== */
/* CX Helper · 学习通字体反爬解码
 * 答题页在 #cxSecretStyle 内联 base64 TTF，把常用汉字替换成生僻载体字，
 * 靠自定义 cmap 把载体字渲染成真字字形。码位每次随机重排，但字形来自
 * 思源黑体 CN Normal，因此按渲染位图指纹查表即可离线精确还原。 */
(() => {
  const CXP = window.CXP;
  if (!CXP) return;

  const GRID = 16;
  const BITS = GRID * GRID / 8; // 32 字节
  const CANVAS_SIZE = 128;
  const FONT_PX = 96;
  const MAX_DIST = 50; // 256 bit 中允许的最大汉明距离；实测真字 <= 32、次优 >= 39

  const POPCOUNT = new Uint8Array(256);
  for (let i = 1; i < 256; i++) POPCOUNT[i] = POPCOUNT[i >> 1] + (i & 1);

  let refPromise = null;
  let lastKey = '';
  let busy = false;

  const loadRef = () => {
    if (refPromise) return refPromise;
    refPromise = (async () => {
      const t = window.CXP_FONT_TABLE;
      if (!t || typeof DecompressionStream === 'undefined') return null;
      const bin = Uint8Array.from(atob(t.b64), (c) => c.charCodeAt(0));
      const stream = new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate'));
      const buf = await new Response(stream).arrayBuffer();
      const data = new Uint8Array(buf);
      const count = t.chars.length;
      if (data.length < count * BITS) return null;
      return { chars: t.chars, data, count };
    })();
    return refPromise;
  };

  /* ---------------- 内联混淆字体定位 ---------------- */
  const findSecretFont = () => {
    const styles = document.querySelectorAll('style');
    for (const st of styles) {
      const css = st.textContent || '';
      if (!/font-cxsecret|data:font\/ttf|data:application\/font-ttf/i.test(css)) continue;
      const mB64 = css.match(/base64,([A-Za-z0-9+/=]+)/);
      if (!mB64) continue;
      const mFamily = css.match(/font-family:\s*['"]?([^;'"}]+)/i);
      const b64 = mB64[1];
      if (b64.length < 500) continue;
      return { family: (mFamily ? mFamily[1] : 'font-cxsecret').trim(), b64 };
    }
    return null;
  };

  /* ---------------- TTF 表解析 ---------------- */
  const parseTables = (buf) => {
    const dv = new DataView(buf);
    const num = dv.getUint16(4);
    const tables = Object.create(null);
    for (let i = 0; i < num; i++) {
      const off = 12 + i * 16;
      const tag = String.fromCharCode(
        dv.getUint8(off), dv.getUint8(off + 1), dv.getUint8(off + 2), dv.getUint8(off + 3));
      tables[tag] = { off: dv.getUint32(off + 8), len: dv.getUint32(off + 12) };
    }
    return { dv, tables };
  };

  const parseCmap = (dv, t) => {
    const base = t.off;
    const num = dv.getUint16(base + 2);
    let best = null;
    for (let i = 0; i < num; i++) {
      const rec = base + 4 + i * 8;
      const pid = dv.getUint16(rec);
      const eid = dv.getUint16(rec + 2);
      const sub = base + dv.getUint32(rec + 4);
      const fmt = dv.getUint16(sub);
      if (fmt !== 4) continue;
      const score = (pid === 3 && eid === 1) ? 3 : (pid === 0 ? 2 : 1);
      if (!best || score > best.score) best = { sub, score };
    }
    if (!best) return Object.create(null);
    const sub = best.sub;
    const segCount = dv.getUint16(sub + 6) >> 1;
    const endOff = sub + 14;
    const startOff = endOff + segCount * 2 + 2;
    const deltaOff = startOff + segCount * 2;
    const rangeOff = deltaOff + segCount * 2;
    const map = Object.create(null);
    for (let i = 0; i < segCount; i++) {
      const end = dv.getUint16(endOff + i * 2);
      const start = dv.getUint16(startOff + i * 2);
      if (start === 0xFFFF) continue;
      const delta = dv.getInt16(deltaOff + i * 2);
      const ro = dv.getUint16(rangeOff + i * 2);
      for (let cp = start; cp <= end; cp++) {
        let gid = 0;
        if (ro === 0) {
          gid = (cp + delta) & 0xFFFF;
        } else {
          const p = rangeOff + i * 2 + ro + (cp - start) * 2;
          const g = dv.getUint16(p);
          if (g) gid = (g + delta) & 0xFFFF;
        }
        if (gid) map[cp] = gid;
      }
    }
    return map;
  };

  const readGlyphOutline = (dv, glyfOff, locaOff, locaShort, gid) => {
    const start = locaShort
      ? dv.getUint16(locaOff + gid * 2) * 2
      : dv.getUint32(locaOff + gid * 4);
    const end = locaShort
      ? dv.getUint16(locaOff + (gid + 1) * 2) * 2
      : dv.getUint32(locaOff + (gid + 1) * 4);
    if (end <= start + 10) return null;
    const p = glyfOff + start;
    const nContours = dv.getInt16(p);
    if (nContours < 1) return null; // 复合字形跳过
    let q = p + 10;
    const ends = [];
    for (let i = 0; i < nContours; i++) { ends.push(dv.getUint16(q)); q += 2; }
    const total = ends[ends.length - 1] + 1;
    q += 2 + dv.getUint16(q); // instructionLength + instructions
    const flags = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      const f = dv.getUint8(q++);
      flags[i] = f;
      if (f & 0x08) { const rep = dv.getUint8(q++); for (let r = 0; r < rep; r++) flags[++i] = f; }
    }
    const xs = new Int32Array(total);
    let x = 0;
    for (let i = 0; i < total; i++) {
      const f = flags[i];
      if (f & 0x02) {
        const d = dv.getUint8(q++);
        x += (f & 0x10) ? d : -d;
      } else if (!(f & 0x10)) {
        x += dv.getInt16(q); q += 2;
      }
      xs[i] = x;
    }
    const ys = new Int32Array(total);
    let y = 0;
    for (let i = 0; i < total; i++) {
      const f = flags[i];
      if (f & 0x04) {
        const d = dv.getUint8(q++);
        y += (f & 0x20) ? d : -d;
      } else if (!(f & 0x20)) {
        y += dv.getInt16(q); q += 2;
      }
      ys[i] = y;
    }
    return { ends, xs, ys, flags, total };
  };

  const drawOutline = (ctx, outline, upem) => {
    const scale = FONT_PX / (upem || 1000);
    const ox = (CANVAS_SIZE - FONT_PX) / 2;
    const oy = (CANVAS_SIZE + FONT_PX) / 2;
    const { ends, xs, ys, flags, total } = outline;
    ctx.beginPath();
    let from = 0;
    for (let c = 0; c < ends.length; c++) {
      const to = ends[c];
      let cx = 0, cy = 0, started = false;
      let sx = 0, sy = 0;
      for (let i = from; i <= to; i++) {
        const px = ox + xs[i] * scale;
        const py = oy - ys[i] * scale;
        if (flags[i] & 1) {
          if (!started) {
            ctx.moveTo(px, py);
            sx = px; sy = py; started = true;
          } else if (cx || cy) {
            ctx.quadraticCurveTo(cx, cy, px, py);
            cx = 0; cy = 0;
          } else {
            ctx.lineTo(px, py);
          }
        } else {
          if (cx || cy) {
            const mx = (cx + px) / 2, my = (cy + py) / 2;
            if (!started) { ctx.moveTo(mx, my); sx = mx; sy = my; started = true; }
            else ctx.quadraticCurveTo(cx, cy, mx, my);
          }
          cx = px; cy = py;
        }
      }
      if (cx || cy) {
        if (started) ctx.quadraticCurveTo(cx, cy, sx, sy);
        else { ctx.moveTo(sx, sy); }
      }
      if (started) ctx.closePath();
      from = to + 1;
    }
    ctx.fill();
  };

  /* ---------------- Canvas 位图归一化 ---------------- */
  const bitmapOf = (ctx, canvas) => {
    const img = ctx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE).data;
    let minX = CANVAS_SIZE, minY = CANVAS_SIZE, maxX = -1, maxY = -1;
    for (let y = 0; y < CANVAS_SIZE; y++) {
      for (let x = 0; x < CANVAS_SIZE; x++) {
        if (img[(y * CANVAS_SIZE + x) * 4] < 128) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    const out = new Uint8Array(BITS);
    if (maxX < 0) return out;
    const w = maxX - minX + 1, h = maxY - minY + 1;
    const side = Math.max(w, h);
    const tmp = document.createElement('canvas');
    tmp.width = GRID; tmp.height = GRID;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    tctx.fillStyle = '#fff';
    tctx.fillRect(0, 0, GRID, GRID);
    tctx.drawImage(canvas, minX, minY, w, h, (GRID - w * GRID / side) / 2, (GRID - h * GRID / side) / 2, w * GRID / side, h * GRID / side);
    const d = tctx.getImageData(0, 0, GRID, GRID).data;
    for (let i = 0; i < GRID * GRID; i++) {
      if (d[i * 4] < 128) out[i >> 3] |= 1 << (7 - (i & 7));
    }
    return out;
  };

  const matchBitmap = (bmp, ref) => {
    let best = 999, second = 999, idx = -1;
    for (let i = 0; i < ref.count; i++) {
      let d = 0;
      const o = i * BITS;
      for (let j = 0; j < BITS; j++) d += POPCOUNT[bmp[j] ^ ref.data[o + j]];
      if (d < best) { second = best; best = d; idx = i; }
      else if (d < second) second = d;
    }
    /* 形近字（如「果/杲」「第/苇」）分差可能只有 3~7 bit，甚至打平；
       只要 top1 在合理距离内即采用，避免残留乱码导致题干不可读。 */
    if (idx >= 0 && best <= MAX_DIST) {
      return { char: ref.chars[idx], dist: best, second };
    }
    return { char: '', dist: best, second };
  };

  /* ---------------- 主入口 ---------------- */
  CXP.fontDecode = async () => {
    if (busy) return CXP._fontMap || Object.create(null);
    const font = findSecretFont();
    if (!font) return CXP._fontMap || Object.create(null);
    const key = font.b64.length + ':' + font.b64.slice(0, 48) + ':' + font.b64.slice(-32);
    if (key === lastKey && CXP._fontMap) return CXP._fontMap;
    busy = true;
    try {
      const ref = await loadRef();
      if (!ref) {
        CXP.log('字体还原参考表不可用（浏览器不支持 DecompressionStream）', 'warn');
        return Object.create(null);
      }
      const raw = atob(font.b64);
      const buf = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i);
      const { dv, tables } = parseTables(buf.buffer);
      if (!tables.cmap || !tables.glyf || !tables.loca || !tables.head || !tables.maxp) {
        return Object.create(null);
      }
      const cmap = parseCmap(dv, tables.cmap);
      const upem = dv.getUint16(tables.head.off + 18);
      const locaShort = dv.getInt16(tables.head.off + 50) === 0;
      const locaOff = tables.loca.off;
      const glyfOff = tables.glyf.off;

      /* 用浏览器原生 FontFace 加载同一份内联 TTF 渲染，与离线参考表生成方式同构；
         若浏览器不支持 FontFace，则降级为解析 glyf 轮廓手工绘制。 */
      let customFamily = '';
      try {
        if (typeof FontFace !== 'undefined' && document.fonts) {
          customFamily = 'cxp-secret-' + key.slice(0, 10).replace(/[^a-zA-Z0-9]/g, '');
          const ff = new FontFace(customFamily, 'url(data:font/ttf;base64,' + font.b64 + ')');
          await ff.load();
          document.fonts.add(ff);
        }
      } catch (_) { customFamily = ''; }

      const canvas = document.createElement('canvas');
      canvas.width = CANVAS_SIZE; canvas.height = CANVAS_SIZE;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const map = Object.create(null);
      const seen = Object.create(null);
      const misses = [];
      for (const cpStr in cmap) {
        const cp = Number(cpStr);
        const ch = String.fromCharCode(cp);
        if (seen[ch]) continue;
        seen[ch] = 1;
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        ctx.fillStyle = '#000';
        if (customFamily) {
          ctx.font = FONT_PX + 'px "' + customFamily + '"';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(ch, CANVAS_SIZE / 2, CANVAS_SIZE / 2);
        } else {
          const outline = readGlyphOutline(dv, glyfOff, locaOff, locaShort, cmap[cp]);
          if (!outline) continue;
          drawOutline(ctx, outline, upem);
        }
        const hit = matchBitmap(bitmapOf(ctx, canvas), ref);
        if (hit.char && hit.char !== ch) map[ch] = hit.char;
        else misses.push(ch + '(' + hit.dist + '/' + hit.second + ')');
      }
      CXP._fontMap = map;
      CXP.fontStats = { carriers: Object.keys(seen).length, mapped: Object.keys(map).length, misses };
      lastKey = key;
      const count = Object.keys(map).length;
      if (count) CXP.log('字体还原就绪：识别 ' + count + '/' + Object.keys(seen).length + ' 个混淆字（字形比对）');
      if (misses.length) CXP.log('字体还原未命中：' + misses.join(' '), 'warn');
      return map;
    } catch (e) {
      CXP.log('字体还原失败：' + (e && e.message ? e.message : String(e)), 'warn');
      return CXP._fontMap || Object.create(null);
    } finally {
      busy = false;
    }
  };

  CXP.fontDecodeKey = () => {
    const f = findSecretFont();
    return f ? f.b64.length + ':' + f.b64.slice(0, 48) + ':' + f.b64.slice(-32) : '';
  };
})();


/* ===================== src/shared/defaults.js ===================== */
/* CX Helper · 默认配置（content script / popup / service worker 共用） */
(function (root) {
  const DEFAULT_CFG = {
    enabled: true,

    /* 暂停开关：true = 停掉一切自动化（视频播放/答题/提交/切章），手动按钮仍可用；
       状态写入配置，刷新页面与下次打开都保持暂停 */
    paused: false,

    video: {
      autoPlay: true,        // 自动播放 / 暂停续播
      muted: true,           // 自动静音
      speed: 1.5,            // 播放倍速
      resumeOnPause: true,   // 被误暂停后自动恢复
      quizAuto: true,        // 视频内弹窗题自动作答
      guessOnMiss: false,    // 题库未命中时盲猜
      skipIntroSec: 0,       // 跳过片头秒数（每个视频只跳一次）
      minTaskDurationSec: 10, // 短于这个时长的视频不触发"播完切下一节"
      onlyTaskPoint: true     // 只驱动任务点视频；页面上的课件/投屏播放器只静音不干预
    },

    nav: {
      autoNext: true,        // 视频结束自动下一节
      delayMs: 6000,         // 两次自动切换的最小间隔
      maxPerHour: 60,        // 最近一小时内最多切换多少次
      maxRetries: 4,         // 单次切换失败后的重试次数
      retryDelayMs: 5000     // 重试间隔
    },

    quiz: {
      autoAnswer: true,          // 章节测验/作业自动答题
      autoSubmit: true,          // 答完自动提交
      submitDelayMs: 1200,       // 提交前等待
      submitOnlyWhenSolved: true,// 有未答题目时不自动提交
      submitAnyway: false,       // 例外：即使有未答题目也提交（覆盖上一条）
      submitWaitSeconds: 20      // 还有未答题时最多等多少秒，等不到再决定提不提交
    },

    /* 考试页：默认只作答不提交，强制人工复核 */
    exam: {
      guard: true,        // 考试页拦截自动提交
      autoAnswer: true    // 考试页是否也自动作答（关掉则只提示不动手）
    },

    collector: {
      batchMaxPages: 60   // 批量采集一次最多遍历的回看页数
    },

    bank: {
      enabled: true,      // 关掉 = 本地题库完全不参与匹配，全部交给外部题库/AI
      preferNew: false    // 导入时答案冲突：true=用新答案覆盖，false=保留旧答案并记冲突
    },

    reader: {
      autoScroll: true,    // 文档/PPT 任务点：自动滚动 + 到底后点翻页
      scrollStep: 240      // 每次滚动像素（原 12 太慢，PPT 一页都翻不完）
    },

    /* AI 兜底：默认指向 DeepSeek，填 Key 即可用 */
    ai: {
      enabled: false,
      provider: 'deepseek',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: '',
      model: 'deepseek-chat',
      batchSize: 6,        // 单次请求合并的题目数（省 token）
      temperature: 0,
      timeoutMs: 30000,
      jsonMode: true       // 支持 response_format=json_object 的模型走 JSON 模式
    },

    /* 外部题库接口：TikuAdapter / 8060 一类适配器，POST 拿答案 */
    tiku: {
      enabled: false,
      url: 'http://127.0.0.1:8060/adapter-service/search',
      method: 'POST',
      headers: '{"Content-Type":"application/json"}',
      body: '{"question":"{{q}}","type":"{{type}}"}',
      timeoutMs: 6000
    },

    fuzzyThreshold: 0.82,   // 题库模糊匹配阈值
    /* 悬浮面板：width / height 为 0 表示用样式表默认尺寸（自动高度） */
    panel: { visible: true, width: 0, height: 0 }
  };

  /* OpenAI 兼容服务预设：选了就自动带出 baseUrl + model */
  const PROVIDERS = {
    deepseek: { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
    zhipu: { label: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
    moonshot: { label: 'Kimi 月之暗面', baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
    qwen: { label: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
    custom: { label: '自定义 / 中转', baseUrl: '', model: '' }
  };

  root.CX_DEFAULTS = DEFAULT_CFG;
  root.CX_PROVIDERS = PROVIDERS;
  if (root.CXP) {
    root.CXP.DEFAULTS = DEFAULT_CFG;
    root.CXP.PROVIDERS = PROVIDERS;
  }
})(typeof window !== 'undefined' ? window : self);


/* ===================== src/content/core/config.js ===================== */
/* CX Helper · 配置加载 / 深度合并 / 跨 frame 热同步 */
(() => {
  const CXP = window.CXP;
  if (CXP.__cfgReady) return;
  CXP.__cfgReady = true;

  const DEFAULTS = window.CX_DEFAULTS || CXP.DEFAULTS;
  if (!DEFAULTS) {
    console.error('[CX Helper] 默认配置未加载，请检查 manifest 中 shared/defaults.js 是否排在最前');
    return;
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));

  const merge = (base, patch) => {
    if (!patch || typeof patch !== 'object') return base;
    Object.keys(patch).forEach((k) => {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
      const v = patch[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        base[k] = merge(base[k] && typeof base[k] === 'object' ? base[k] : {}, v);
      } else {
        base[k] = v;
      }
    });
    return base;
  };

  const sanitizeForContent = (c) => {
    if (!c || typeof c !== 'object') return c;
    if (CXP.hasExt) {
      if (c.ai && typeof c.ai === 'object') {
        c.ai.hasKey = !!(c.ai.hasKey || String(c.ai.apiKey || '').trim());
        c.ai.apiKey = '';
      }
      if (c.tiku && typeof c.tiku === 'object') {
        c.tiku.headers = '';
      }
    }
    return c;
  };

  CXP.deepMerge = merge;
  CXP.cfg = sanitizeForContent(merge(clone(DEFAULTS), {}));
  CXP.cfgListeners = CXP.cfgListeners || [];
  CXP.onCfgChange = (fn) => {
    if (typeof fn !== 'function') return () => {};
    CXP.cfgListeners.push(fn);
    return () => { CXP.cfgListeners = CXP.cfgListeners.filter((f) => f !== fn); };
  };
  const notifyCfg = () => {
    CXP.cfgListeners.forEach((fn) => { try { fn(CXP.cfg); } catch (_) {} });
  };

  CXP.loadCfg = async () => {
    let saved = null;
    try { saved = await CXP.store.get('cx_cfg'); } catch (_) {}
    CXP.cfg = sanitizeForContent(merge(clone(DEFAULTS), saved || {}));
    return CXP.cfg;
  };

  CXP.saveCfg = async () => {
    try {
      const toSave = sanitizeForContent(clone(CXP.cfg));
      const ok = await CXP.store.set('cx_cfg', toSave);
      if (!ok) CXP.log('保存配置失败', 'warn');
    } catch (_) {
      CXP.log('保存配置失败', 'warn');
    }
  };

  /* 配置在任意页面/弹窗改动后，其余 frame 立即生效 */
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local' || !changes.cx_cfg) return;
        CXP.cfg = sanitizeForContent(merge(clone(DEFAULTS), changes.cx_cfg.newValue || {}));
        notifyCfg();
        CXP.log('收到配置更新，已热重载');
      });
    }
  } catch (_) {}
})();


/* ===================== src/content/core/bank.js ===================== */
/* CX Helper · 题库：按课程分库 / 版本冲突检测 / 精确+模糊匹配 / 导入导出 / 待补清单 */
(() => {
  const CXP = window.CXP;
  if (CXP.__bankReady) return;
  CXP.__bankReady = true;

  const KEY_BANK = 'cx_bank';
  const KEY_PENDING = 'cx_pending';
  const KEY_OFF = 'cx_bank_off';
  const KEY_CONFLICT = 'cx_conflicts';

  const keyOf = (it) => it._k || (it._k = CXP.norm(it.q));

  /** 答案归一：字母类去掉分隔符与大写化，判断/文本去空白 */
  const canon = (v) => String(v == null ? '' : v).toUpperCase().replace(/[\s,，、;；|｜]+/g, '');
  const sameAnswer = (a, b) => canon(a) === canon(b);

  const normalize = (it) => ({
    q: String(it.q || it.question || it.title || '').trim(),
    answer: String(it.answer == null ? '' : it.answer).trim(),
    type: String(it.type || '').trim(),
    course: String(it.course || '').trim(),
    source: it.source || 'import',
    t: it.t || Date.now()
  });

  /** 落盘/导出时剥离运行期缓存字段 _k，显著节省存储空间 */
  const serializeItem = (it) => ({
    q: it.q,
    answer: it.answer,
    type: it.type || '',
    course: it.course || '',
    source: it.source || 'import',
    t: it.t || 0
  });

  const bank = (CXP.bank = {
    items: [],
    pending: [],
    conflicts: [],
    disabled: [],
    ready: false,
    revision: 0,
    stats: { hit: 0, miss: 0, ai: 0 },

    applyStorageChanges(changes) {
      if (changes[KEY_BANK]) {
        const saved = changes[KEY_BANK].newValue;
        const raw = saved && Array.isArray(saved.items) ? saved.items : [];
        this.items = raw.filter((it) => it && typeof it === 'object').map(normalize).filter((it) => it.q);
        this.items.forEach(keyOf);
      }
      if (changes[KEY_PENDING]) {
        const pending = changes[KEY_PENDING].newValue;
        this.pending = Array.isArray(pending) ? pending : [];
      }
      if (changes[KEY_CONFLICT]) {
        const conflicts = changes[KEY_CONFLICT].newValue;
        this.conflicts = Array.isArray(conflicts) ? conflicts : [];
      }
      if (changes[KEY_OFF]) {
        const disabled = changes[KEY_OFF].newValue;
        this.disabled = Array.isArray(disabled) ? disabled.filter(Boolean) : [];
      }
      if (changes[KEY_BANK] || changes[KEY_OFF]) this.revision++;
      return !!(changes[KEY_BANK] || changes[KEY_OFF] || changes[KEY_PENDING] || changes[KEY_CONFLICT]);
    },

    async load() {
      const keys = [KEY_BANK, KEY_PENDING, KEY_OFF, KEY_CONFLICT];
      const values = await CXP.store.getMany(keys);
      this.applyStorageChanges(Object.fromEntries(keys.map((key) => [key, { newValue: values[key] }])));
      this.ready = true;

      CXP.log('题库就绪：' + this.items.length + ' 条 / ' + this.courses().length + ' 门课 · 冲突 ' + this.conflicts.length + ' · 待补 ' + this.pending.length);
      return this.items.length;
    },

    async persist() {
      this.revision++;
      const ok = await CXP.store.set(KEY_BANK, {
        version: 3,
        updated: Date.now(),
        items: this.items.map(serializeItem)
      });
      if (!ok) CXP.log('题库落盘失败（可能超出存储配额或扩展上下文失效）', 'error');
      return ok;
    },

    async persistPending() {
      const ok = await CXP.store.set(KEY_PENDING, this.pending.slice(-500));
      if (!ok) CXP.log('待补清单落盘失败', 'warn');
      return ok;
    },

    async persistDisabled() {
      this.revision++;
      const ok = await CXP.store.set(KEY_OFF, this.disabled);
      if (!ok) CXP.log('课程停用状态落盘失败', 'warn');
      return ok;
    },

    async persistConflicts() {
      const ok = await CXP.store.set(KEY_CONFLICT, this.conflicts.slice(-300));
      if (!ok) CXP.log('冲突清单落盘失败', 'warn');
      return ok;
    },

    /* ---------------- 课程维度 ---------------- */
    courses() {
      const map = new Map();
      this.items.forEach((it) => {
        const name = it.course || '';
        map.set(name, (map.get(name) || 0) + 1);
      });
      return Array.from(map.entries()).map(([name, count]) => ({
        name: name,
        label: name || '未分类',
        count: count,
        enabled: !(name && this.disabled.indexOf(name) >= 0)
      })).sort((a, b) => b.count - a.count);
    },

    async setCourseEnabled(name, on) {
      if (!name) return;
      this.disabled = this.disabled.filter((n) => n !== name);
      if (!on) this.disabled.push(name);
      await this.persistDisabled();
      CXP.log((on ? '启用' : '停用') + '课程题库：' + name);
    },

    activeCount() {
      let n = 0;
      for (let i = 0; i < this.items.length; i++) {
        const c = this.items[i].course;
        if (c && this.disabled.indexOf(c) >= 0) continue;
        n++;
      }
      return n;
    },

    async removeCourse(name) {
      const before = this.items.length;
      this.items = this.items.filter((it) => (it.course || '') !== name);
      await this.persist();
      this.disabled = this.disabled.filter((n) => n !== name);
      await this.persistDisabled();
      CXP.log('已删除课程题库「' + (name || '未分类') + '」' + (before - this.items.length) + ' 条');
    },

    /* ---------------- 匹配 ---------------- */
    /**
     * @param {string} question 题干
     * @param {string} [preferCourse] 当前课程名：先在本课程里找，再全局兜底
     */
    find(question, preferCourse) {
      const key = CXP.norm(question);
      if (!key || !this.items.length) return null;

      const offSet = this.disabled.length ? new Set(this.disabled) : null;
      const pc = String(preferCourse || '').trim();
      const threshold = Number(CXP.cfg.fuzzyThreshold) || 0.82;

      const scan = (onlyCourse) => {
        let best = null;
        let bestScore = 0;

        for (let i = 0; i < this.items.length; i++) {
          const it = this.items[i];
          if (offSet && it.course && offSet.has(it.course)) continue;
          if (onlyCourse && it.course !== onlyCourse) continue;

          const k = keyOf(it);
          if (!k) continue;

          if (k === key) return { answer: it.answer, type: it.type, score: 1, q: it.q, course: it.course };

          if (Math.abs(k.length - key.length) > Math.max(10, Math.floor(key.length * 0.45))) continue;

          const s = CXP.similar(key, k);
          if (s > bestScore) { bestScore = s; best = it; }
        }

        if (best && bestScore >= threshold) {
          return { answer: best.answer, type: best.type, score: bestScore, q: best.q, course: best.course };
        }
        return null;
      };

      const hit = (pc ? scan(pc) : null) || scan('');
      if (hit) this.stats.hit++;
      else this.stats.miss++;
      return hit;
    },

    /* ---------------- 冲突 ---------------- */
    async pushConflict(entry) {
      const q = String(entry.q || '').trim();
      if (!q) return;
      const dup = this.conflicts.some((c) => CXP.norm(c.q) === CXP.norm(q) && canon(c.newAnswer) === canon(entry.newAnswer));
      if (dup) return;
      this.conflicts.push({
        q: q,
        course: entry.course || '',
        oldAnswer: String(entry.oldAnswer == null ? '' : entry.oldAnswer),
        newAnswer: String(entry.newAnswer == null ? '' : entry.newAnswer),
        source: entry.source || '',
        t: Date.now()
      });
      if (this.conflicts.length > 300) this.conflicts = this.conflicts.slice(-300);
      await this.persistConflicts();
      CXP.log('题库冲突：' + q.slice(0, 24) + '… 旧「' + entry.oldAnswer + '」新「' + entry.newAnswer + '」', 'warn');
    },

    conflictKey(c) {
      if (!c) return '';
      return CXP.norm(c.q) + '\0' + canon(c.newAnswer);
    },

    async resolveConflict(target, useNew) {
      let index = -1;
      if (typeof target === 'number') {
        index = target;
      } else if (typeof target === 'string') {
        index = this.conflicts.findIndex((c) => this.conflictKey(c) === target);
      } else if (target && typeof target === 'object') {
        const want = this.conflictKey(target);
        index = this.conflicts.findIndex((c) => this.conflictKey(c) === want);
      }
      const c = this.conflicts[index];
      if (!c) return false;
      if (useNew) {
        const key = CXP.norm(c.q);
        const item = this.items.find((it) => keyOf(it) === key);
        if (item) {
          item.answer = c.newAnswer;
          await this.persist();
        }
      }
      this.conflicts.splice(index, 1);
      await this.persistConflicts();
      return true;
    },

    async resolveAllConflicts(useNew) {
      let n = 0;
      if (useNew) {
        const map = new Map();
        this.conflicts.forEach((c) => map.set(CXP.norm(c.q), c.newAnswer));
        this.items.forEach((it) => {
          const v = map.get(keyOf(it));
          if (v != null) it.answer = v;
        });
        await this.persist();
        n = this.conflicts.length;
      }
      this.conflicts = [];
      await this.persistConflicts();
      CXP.log(useNew ? '已把 ' + n + ' 条冲突改用新答案' : '已丢弃全部冲突，保留旧答案');
      return n;
    },

    exportConflicts() {
      return JSON.stringify({ version: 1, updated: Date.now(), conflicts: this.conflicts }, null, 2);
    },

    /* ---------------- 写入 ---------------- */
    /**
     * @param {{force?:boolean, source?:string}} [opts] force=true 直接覆盖（采集器/人工），否则答案不一致只记冲突
     * @returns {Promise<'added'|'updated'|'same'|'conflict'>}
     */
    async record(question, answer, type, course, opts) {
      const key = CXP.norm(question);
      if (!key) return 'same';
      const defer = !!(opts && opts.deferPersist);
      const exist = this.items.find((it) => keyOf(it) === key);

      if (exist) {
        if (type) exist.type = type;
        if (course && !exist.course) exist.course = course;

        if (sameAnswer(exist.answer, answer)) {
          exist.answer = String(answer);
          if (!defer) await this.persist();
          return 'same';
        }

        if (opts && opts.force) {
          exist.answer = String(answer);
          if (!defer) await this.persist();
          return 'updated';
        }

        await this.pushConflict({
          q: exist.q,
          course: exist.course || course || '',
          oldAnswer: exist.answer,
          newAnswer: answer,
          source: (opts && opts.source) || 'auto'
        });
        return 'conflict';
      }

      const item = normalize({ q: question, answer: answer, type: type || '', course: course || '', source: (opts && opts.source) || 'auto' });
      keyOf(item);
      this.items.push(item);
      if (!defer) await this.persist();
      return 'added';
    },

    async markPending(question, options, type) {
      const key = CXP.norm(question);
      if (!key) return;
      if (this.pending.some((p) => CXP.norm(p.q) === key)) return;
      this.pending.push({ q: String(question).trim(), type: type || '', options: options || [], t: Date.now() });
      await this.persistPending();
    },

    /* ---------------- 导入 / 导出 ---------------- */
    parsePlain(text) {
      const out = [];
      let cur = null;
      const flush = () => {
        if (cur && cur.q && cur.answer) out.push({ q: cur.q.trim(), answer: cur.answer.trim(), type: cur.type || '' });
        cur = null;
      };
      String(text).split(/\r?\n/).forEach((line) => {
        const t = line.trim();
        if (!t) return;
        const qm = t.match(/^(?:题目|问题|题干|Q)\s*[:：]\s*(.+)$/i);
        const amExplicit = t.match(/^(?:答案|正确答案|ANSWER)\s*[:：]\s*(.+)$/i);
        const amShort = t.match(/^A\s*[:：]\s*(.+)$/i);
        const optNext = /^[B-Hb-h]\s*[:：]\s*.+/.test(t);
        const tm = t.match(/^(?:类型|题型|TYPE|T)\s*[:：]\s*(.+)$/i);
        if (qm) { flush(); cur = { q: qm[1], answer: '', type: '', _explicit: false }; return; }
        if (!cur) return;
        if (amExplicit) { cur.answer = amExplicit[1]; cur._explicit = true; return; }
        if (amShort && !cur._explicit && !cur.answer) { cur.answer = amShort[1]; return; }
        if (optNext && !cur._explicit && cur.answer) { cur.answer = ''; return; }
        if (tm) { cur.type = tm[1]; return; }
        if (!cur.answer && /^[A-Ha-h][A-Ha-h\s、,，]*$/.test(t) && t.length <= 10) {
          cur.answer = t.toUpperCase().replace(/[^A-H]/g, '');
        }
      });
      flush();
      return out;
    },

    /**
     * @param {string} text JSON 或文本
     * @param {{course?:string, preferNew?:boolean}} opts
     */
    async import(text, opts) {
      const raw = String(text || '').trim();
      if (!raw) return 0;

      let items = [];
      const forceCourse = String((opts && opts.forceCourse) || '').trim();
      const fallbackCourse = String((opts && opts.course) || '').trim();
      let course = forceCourse || fallbackCourse;

      if (raw[0] === '[' || raw[0] === '{') {
        let data;
        try { data = JSON.parse(raw); } catch (_) { CXP.log('题库 JSON 解析失败', 'error'); return 0; }
        const fileCourse = (!Array.isArray(data) && data.course) ? String(data.course).trim() : '';
        course = forceCourse || fileCourse || fallbackCourse;
        const arr = Array.isArray(data) ? data : (data.items || []);
        items = arr.map((it) => ({
          q: it.q || it.question || it.title || '',
          answer: it.answer == null ? '' : it.answer,
          type: it.type || '',
          course: forceCourse || String(it.course || '').trim() || fileCourse || fallbackCourse
        })).filter((it) => it.q && String(it.answer) !== '');
      } else {
        items = bank.parsePlain(raw).map((it) => Object.assign({ course: course }, it));
      }

      const preferNew = !!(opts && opts.preferNew);
      let added = 0;
      let updated = 0;
      let same = 0;
      let conflicts = 0;
      const newConflicts = [];

      const byKey = new Map();
      for (let i = 0; i < bank.items.length; i++) {
        const k = keyOf(bank.items[i]);
        if (k && !byKey.has(k)) byKey.set(k, bank.items[i]);
      }
      const conflictKeys = new Set();
      for (let i = 0; i < bank.conflicts.length; i++) {
        conflictKeys.add(bank.conflictKey(bank.conflicts[i]));
      }

      items.forEach((it) => {
        const key = CXP.norm(it.q);
        if (!key) return;
        const exist = byKey.get(key);

        if (exist) {
          const newAnswer = String(it.answer).trim();
          if (sameAnswer(exist.answer, newAnswer)) {
            if (it.type && !exist.type) exist.type = it.type;
            if (it.course && !exist.course) exist.course = it.course;
            same++;
            return;
          }
          if (preferNew) {
            if (it.type) exist.type = it.type;
            if (it.course) exist.course = it.course;
            exist.answer = newAnswer;
            updated++;
            return;
          }

          const ck = key + '\0' + canon(newAnswer);
          if (!conflictKeys.has(ck)) {
            conflictKeys.add(ck);
            newConflicts.push({
              q: exist.q || it.q,
              course: exist.course || it.course || '',
              oldAnswer: exist.answer,
              newAnswer: newAnswer,
              source: 'import',
              t: Date.now()
            });
          }
          conflicts++;
          return;
        }

        const item = normalize(it);
        keyOf(item);
        bank.items.push(item);
        byKey.set(key, item);
        added++;
      });

      if (newConflicts.length) {
        bank.conflicts = bank.conflicts.concat(newConflicts).slice(-300);
        await bank.persistConflicts();
      }
      await bank.persist();

      CXP.log('导入完成：新增 ' + added + ' · 覆盖 ' + updated + ' · 冲突 ' + conflicts + ' · 相同 ' + same +
        '，课程「' + (course || '未分类') + '」，题库共 ' + bank.items.length + ' 条');

      if (conflicts && !preferNew) {
        CXP.log('有 ' + conflicts + ' 条答案与旧题库不一致，已保留旧答案并记入「题库冲突」，可在设置页一键改用新答案', 'warn');
      }
      return added + updated;
    },

    exportJson(course) {
      const items = (course === undefined
        ? this.items
        : this.items.filter((it) => (it.course || '') === course)).map(serializeItem);
      return JSON.stringify({
        version: 3,
        course: course === undefined ? undefined : (course || '未分类'),
        updated: Date.now(),
        items: items
      }, null, 2);
    },

    exportPendingText() {
      return this.pending.map((p, i) => `#${i + 1} [${p.type || '未知'}]\n题目：${p.q}\n选项：${(p.options || []).join(' / ') || '无'}\n答案：`).join('\n\n');
    },

    async clear() {
      this.items = [];
      this.pending = [];
      this.conflicts = [];
      this.disabled = [];
      await this.persist();
      await this.persistPending();
      await this.persistDisabled();
      await this.persistConflicts();
      CXP.log('题库已清空');
    }
  });

  CXP.bankKeys = { KEY_BANK, KEY_PENDING, KEY_OFF, KEY_CONFLICT };
})();


/* ===================== src/content/core/solver.js ===================== */
/* CX Helper · 三通道答题调度：本地题库 → 外部题库接口 → AI 批量兜底 */
(() => {
  const CXP = window.CXP;
  if (CXP.__solverReady) return;
  CXP.__solverReady = true;

  const cache = new Map();
  const aiCache = new Map();
  const CACHE_LIMIT = 512;
  let cacheConfig = null;
  let cacheRevision = -1;
  let cacheSettings = '';
  let aiSig = '';

  const putLru = (map, key, result) => {
    map.set(key, result);
    if (map.size > CACHE_LIMIT) map.delete(map.keys().next().value);
  };

  const cacheResult = (key, result) => putLru(cache, key, result);

  const aiSignature = (cfg) => {
    const ai = (cfg && cfg.ai) || {};
    return JSON.stringify([!!ai.enabled, ai.provider || '', ai.baseUrl || '', ai.model || '']);
  };

  const syncAiCache = () => {
    const sig = aiSignature(CXP.cfg);
    if (sig !== aiSig) {
      aiCache.clear();
      aiSig = sig;
    }
  };

  const aiKeyOf = (item) => JSON.stringify([
    String((item && item.course) || '').trim(),
    CXP.norm((item && item.question) || ''),
    (item && item.kind) || ''
  ]);

  const S = (CXP.solver = {
    stats: { bank: 0, tiku: 0, ai: 0, miss: 0 }
  });

  S.resetStats = () => {
    S.stats = { bank: 0, tiku: 0, ai: 0, miss: 0 };
  };

  S.clearCache = () => {
    cache.clear();
    aiCache.clear();
  };

  S.sourceName = { bank: '本地题库', tiku: '外部题库', ai: 'AI' };

  /**
   * 单题求解：只走本地题库 + 外部题库，未命中返回 null（留给批量 AI）
   * @param {{question:string, kind?:string, options?:string[]}} item
   */
  /** 本地题库是否参与匹配：关掉后整条链路直接走外部题库 / AI */
  const bankOn = () => !(CXP.cfg && CXP.cfg.bank && CXP.cfg.bank.enabled === false);

  S.solveOne = async (item) => {
    const question = item.question || '';
    const normalized = CXP.norm(question);
    if (!normalized) return null;
    const course = String(item.course || '').trim();
    const cfg = CXP.cfg;
    const useBank = bankOn();
    const revision = useBank ? CXP.bank.revision : -1;
    const useTiku = !!(cfg.tiku && cfg.tiku.enabled);
    const settings = JSON.stringify([useBank, useTiku, cfg.fuzzyThreshold]);
    if (cacheConfig !== cfg || cacheRevision !== revision || cacheSettings !== settings) {
      cache.clear();
      cacheConfig = cfg;
      cacheRevision = revision;
      cacheSettings = settings;
    }
    const key = JSON.stringify([course, normalized, item.kind || '']);
    if (cache.has(key)) return cache.get(key);

    if (useBank) {
      const hit = CXP.bank.find(question, course);
      if (hit && hit.answer) {
        S.stats.bank++;
        const r = { answer: hit.answer, source: '本地题库', score: hit.score, course: hit.course };
        cacheResult(key, r);
        return r;
      }
    }

    if (useTiku) {
      const res = await CXP.send({ type: 'cx_tiku_query', payload: { question: question, type: item.kind || '' } });
      if (res && res.answer) {
        S.stats.tiku++;
        CXP.log('外部题库命中：' + String(res.answer).slice(0, 24));
        const r = { answer: res.answer, source: '外部题库' };
        if (cacheConfig === cfg && cacheRevision === revision && cacheSettings === settings) cacheResult(key, r);
        await CXP.bank.record(question, res.answer, item.kind || '', course);
        return r;
      }
      if (res && res.error) CXP.log('外部题库查询失败：' + res.error, 'warn');
    }

    return null;
  };

  /**
   * 单题完整链路：本地题库 → 外部题库 → AI（单题即时请求）
   * 视频弹窗题这种一次只有一题的场景用这个。
   */
  S.solveSingle = async (item) => {
    const r = await S.solveOne(item);
    if (r) return r;
    if (CXP.cfg.ai && CXP.cfg.ai.enabled) {
      const arr = await S.askAi([item]);
      if (arr[0]) return arr[0];
    }
    S.stats.miss++;
    return null;
  };

  /**
   * 批量求解：先逐题查本地/外部题库，剩下的合并成几次 AI 请求
   * @param {Array<{idx:any, question:string, kind?:string, options?:string[]}>} list
   * @returns {Promise<Map<any, {answer:string, source:string}>>}
   */
  S.solveMany = async (list) => {
    const out = new Map();
    const misses = [];
    const course = CXP.courseName();

    for (let i = 0; i < list.length; i++) {
      const item = Object.assign({}, list[i], { course: list[i].course || course });
      let r = null;
      try { r = await S.solveOne(item); } catch (_) {}
      if (r) out.set(item.idx, r);
      else misses.push(item);
    }

    if (misses.length && CXP.cfg.ai && CXP.cfg.ai.enabled) {
      CXP.log('未命中 ' + misses.length + ' 题，转 AI 批量作答');
      const aiResults = await S.askAi(misses);
      misses.forEach((item, i) => {
        const r = aiResults[i];
        if (r) out.set(item.idx, r);
        else S.stats.miss++;
      });
    } else {
      S.stats.miss += misses.length;
    }

    return out;
  };

  /** 分批请求 AI，返回与 items 等长的数组，未命中为 null */
  S.askAi = async (items) => {
    syncAiCache();
    const size = Math.max(1, Math.min(10, Number(CXP.cfg.ai.batchSize) || 5));
    const results = new Array(items.length).fill(null);
    const toAsk = [];

    for (let i = 0; i < items.length; i++) {
      const k = aiKeyOf(items[i]);
      if (aiCache.has(k)) {
        results[i] = aiCache.get(k);
      } else {
        toAsk.push({ index: i, item: items[i], key: k });
      }
    }

    for (let i = 0; i < toAsk.length; i += size) {
      const chunk = toAsk.slice(i, i + size);
      const payload = {
        questions: chunk.map((entry, j) => ({
          i: j + 1,
          question: entry.item.question,
          kind: entry.item.kind || '',
          options: entry.item.options || []
        }))
      };

      const res = await CXP.send({ type: 'cx_ai_answer', payload: payload });

      if (!res || res.error) {
        if (res && res.error) CXP.log('AI 请求失败：' + res.error, 'warn');
        continue;
      }

      const answers = res.answers || (res.answer ? [{ i: 1, answer: res.answer }] : []);
      for (let j = 0; j < chunk.length; j++) {
        const entry = chunk[j];
        const c = entry.item;
        const found = answers.find((a) => Number(a.i) === j + 1);
        if (found && found.answer) {
          S.stats.ai++;
          const r = { answer: found.answer, source: 'AI' };
          putLru(aiCache, entry.key, r);
          try { await CXP.bank.record(c.question, found.answer, c.kind || '', c.course || '', { source: 'ai' }); } catch (_) {}
          results[entry.index] = r;
        }
      }

      await CXP.sleep(150);
    }

    return results;
  };

  /** 面板用：一次问答的总结文本 */
  S.summary = () => {
    const s = S.stats;
    return '本地 ' + s.bank + ' · 外部 ' + s.tiku + ' · AI ' + s.ai + ' · 未解 ' + s.miss;
  };
})();


/* ===================== src/content/modules/video.js ===================== */
/* CX Helper · 视频模块：接管 <video>、自动播放/静音/倍速/续播、弹窗题作答、结束切章 */
(() => {
  const CXP = window.CXP;
  if (CXP.__videoReady) return;
  CXP.__videoReady = true;

  /* 只在"像任务点播放器"的地方接管；泛型 <video> 只做播放控制，不触发切章 */
  const STRONG_VIDEO_SELECTORS = [
    'video#video_html5_api',
    'video.vjs-tech',
    '#video video',
    '.video-js video',
    '.ans-video video',
    '.ans-videoquiz video',
    '#videoContainer video',
    '.videoArea video'
  ];

  /* 学习通把课件投屏、屏幕共享放在独立子域，这些窗口里的 <video> 不是任务点 */
  const AUX_FRAME = /(^|\.)pan-yz\.chaoxing\.com$|(^|\.)pan-yz\.com$|screenshot|screen-?shot|m-screen|screen-share/i;

  const isAuxFrame = () => {
    try {
      const host = location.host || '';
      const path = location.pathname || '';
      return AUX_FRAME.test(host) || /m-screen|screen-?shot|screenshot/i.test(path);
    } catch (_) {
      return false;
    }
  };

  const PLAY_SELECTORS = [
    '.vjs-big-play-button',
    'button.vjs-play-control',
    '.vjs-play-control',
    '.ans-video-play',
    '.playButton',
    '#video .play-btn'
  ];

  const QUIZ_SELECTORS = [
    '.ans-videoquiz',
    '#ans-videoquiz',
    '.videoquiz',
    '#videoquiz',
    '.ans-videoquiz-box'
  ];

  const V = (CXP.video = {
    el: null,
    strong: false,
    task: false,
    sawPlaying: false,
    skipKey: '',
    auxLogged: false,
    busy: false,
    pausedByUs: false,
    lastEndAt: 0,
    lastReport: 0,
    solved: 0,
    missed: 0
  });

  /* ---------------- 元素发现 ---------------- */
  /**
   * @returns {{el: HTMLVideoElement, strong: boolean}|null}
   * strong=true 表示命中任务点播放器的特征选择器，只有这种视频播完才允许切章。
   */
  /* ---------------- 任务点视频判定 ---------------- */
  /* 任务点区域的特征：图标容器，或附近文案里的"任务点/观看时长/完成条件" */
  const TASK_MARKERS = '.ans-job-icon, .ans-attach-ct, .ans-job, [class*="taskpoint"], [class*="task-point"], [class*="jobIcon"]';
  const TASK_TEXT = /任务点|观看时长|完成条件/;

  const nearTaskMarker = (el) => {
    const markers = CXP.qa(TASK_MARKERS);
    for (let i = 0; i < markers.length; i++) {
      const box = markers[i].closest('.ans-attach-ct, .ans-job, li, section') || markers[i].parentElement;
      if (box && box.contains && box.contains(el)) return true;
    }

    let node = el.parentElement;
    for (let depth = 0; depth < 6 && node; depth++) {
      const text = CXP.text(node);
      if (text && text.length < 400 && TASK_TEXT.test(text)) return true;
      node = node.parentElement;
    }
    return false;
  };

  /** 整页有没有任务点线索：没有就退化为"第一个强匹配"，避免误伤旧版页面 */
  const documentHasTaskMarkers = () => {
    if (CXP.qa(TASK_MARKERS).length) return true;
    const body = CXP.text(document.body).slice(0, 4000);
    return TASK_TEXT.test(body);
  };

  const classify = (el, strong) => {
    if (!strong) return false;
    if (nearTaskMarker(el)) return true;
    // 页面根本没有任务点标记时保持旧行为
    return !documentHasTaskMarkers();
  };

  /** 在全部强匹配里挑一个"任务点视频" */
  const findTaskVideo = () => {
    for (let i = 0; i < STRONG_VIDEO_SELECTORS.length; i++) {
      const list = CXP.qa(STRONG_VIDEO_SELECTORS[i]).filter(Boolean);
      for (let j = 0; j < list.length; j++) {
        const v = list[j];
        if (!(v.readyState > 0 || v.currentSrc || v.src)) continue;
        if (classify(v, true)) return v;
      }
    }
    return null;
  };

  const firstStrong = () => {
    for (let i = 0; i < STRONG_VIDEO_SELECTORS.length; i++) {
      const list = CXP.qa(STRONG_VIDEO_SELECTORS[i]).filter(Boolean);
      if (!list.length) continue;
      return list.find((v) => v.readyState > 0 || v.currentSrc || v.src) || list[0];
    }
    return null;
  };

  const onlyTask = () => !(CXP.cfg.video && CXP.cfg.video.onlyTaskPoint === false);

  /**
   * @returns {{el: HTMLVideoElement, strong: boolean, task: boolean}|null}
   * 粘性：选定后只要还挂在 DOM 上就不换，避免页面里两个播放器来回抢；
   * 但若当前锁定的不是任务点视频、而页面里确实有任务点视频，则切过去。
   */
  const findVideo = () => {
    const current = V.el;

    if (current && current.isConnected) {
      if (!V.task && onlyTask()) {
        const better = findTaskVideo();
        if (better && better !== current) return { el: better, strong: true, task: true };
      }
      return { el: current, strong: V.strong, task: V.task };
    }

    if (onlyTask()) {
      const taskVideo = findTaskVideo();
      if (taskVideo) return { el: taskVideo, strong: true, task: true };
    }

    const strong = firstStrong();
    if (strong) return { el: strong, strong: true, task: classify(strong, true) };

    const loose = CXP.qa('video').filter((v) => v && (v.readyState > 0 || v.currentSrc || v.src));
    if (loose.length) return { el: loose[0], strong: false, task: false };

    const any = CXP.qa('video');
    return any.length ? { el: any[0], strong: false, task: false } : null;
  };

  /** 只有任务点视频、够长、非循环播放，才允许"播完切下一节" */
  const canNavigate = (v) => {
    if (!V.strong) return false;
    if (CXP.cfg.video && CXP.cfg.video.onlyTaskPoint !== false && !V.task) return false;
    // 关键：必须真的在这里播放过。避免"进入已完成的章节 → 视频停在结尾 → 立刻又跳下一节"的连锁
    if (!V.sawPlaying) return false;
    try { if (v.loop) return false; } catch (_) {}
    const minSeconds = Number((CXP.cfg.video && CXP.cfg.video.minTaskDurationSec) || 10);
    return (Number(v.duration) || 0) >= minSeconds;
  };

  /** 是否允许驱动播放（播放/倍速）。非任务点视频只做静音，不抢焦点 */
  const canDrive = () => {
    if (CXP.cfg.video && CXP.cfg.video.onlyTaskPoint === false) return true;
    return V.task === true;
  };

  const RESULT_TEXT = /(回答正确|回答错误|你的答案|正确答案\s*[:：])/;

  const quizKey = (box) => CXP.norm(CXP.text(box)).slice(0, 80);

  const markSolved = (box) => {
    box.__cxpKey = quizKey(box);
    box.__cxpAt = Date.now();
  };

  const findQuizBox = () => {
    for (let i = 0; i < QUIZ_SELECTORS.length; i++) {
      const list = CXP.qa(QUIZ_SELECTORS[i]);
      for (let j = 0; j < list.length; j++) {
        const box = list[j];
        if (!CXP.isVisible(box)) continue;

        const hasInput = CXP.qa('input[type=radio],input[type=checkbox]', box).length > 0;
        const hasOpts = CXP.qa('.ans-videoquiz-opt, .ans-videoquiz-opt-con li', box).length >= 2;
        if (!hasInput && !hasOpts) continue;

        // 已出结果的回显框不再作答
        if (RESULT_TEXT.test(CXP.text(box))) continue;

        // 同一道题刚答过（节点被复用的情况）跳过，换题则重新作答
        if (box.__cxpKey === quizKey(box) && Date.now() - (box.__cxpAt || 0) < 25000) continue;

        return box;
      }
    }
    return null;
  };

  /* ---------------- 播放控制 ---------------- */
  const play = async (v) => {
    try {
      await v.play();
      if (!v.paused) return true;
    } catch (_) {}

    const btn = PLAY_SELECTORS.reduce((found, sel) => {
      if (found) return found;
      return CXP.qa(sel).find((el) => !CXP.inPanel(el) && CXP.isVisible(el)) || null;
    }, null);
    if (btn) {
      btn.click();
      CXP.log('点击播放按钮');
      return true;
    }
    try { v.click(); } catch (_) {}
    return false;
  };

  const apply = (v) => {
    const cfg = CXP.cfg.video;

    // 静音对所有视频都做：避免两个播放器同时出声
    if (cfg.muted && !v.muted) {
      try { v.muted = true; } catch (_) {}
    }

    // 倍速与跳片头只对任务点视频生效。
    // 页面上常有第二个播放器（PPT 课件/投屏），改它的速率会跟平台抢焦点。
    if (!canDrive()) return;

    const rate = Number(cfg.speed) || 1;
    if (Math.abs((v.playbackRate || 1) - rate) > 0.01) {
      try { v.playbackRate = rate; } catch (_) {}
    }

    const skip = Number(cfg.skipIntroSec) || 0;
    if (skip > 0 && v.currentTime > 0 && v.currentTime < skip - 1 && v.duration > skip + 5) {
      // 每个视频只跳一次片头：反复 seek 会让播放进度来回蹦
      const key = (v.currentSrc || v.src || '') + '|' + skip;
      if (V.skipKey !== key) {
        V.skipKey = key;
        try { v.currentTime = skip; } catch (_) {}
      }
    }
  };

  /* ---------------- 弹窗题 ---------------- */
  const readQuizOptions = (box) => {
    let nodes = CXP.qa('.ans-videoquiz-opt', box);
    if (!nodes.length) {
      nodes = CXP.qa('.ans-videoquiz-opt-con > li, ul > li', box).filter((el) => CXP.text(el));
    }
    return nodes.map((el, i) => {
      const input = el.querySelector('input[type=radio],input[type=checkbox]');
      const numEl = el.querySelector('.ans-videoquiz-opt-num, .num_option, i, em');
      const numText = CXP.text(numEl);
      const m = numText.match(/^([A-Ha-h])/);
      const letter = (m ? m[1] : String.fromCharCode(65 + i)).toUpperCase();
      return { el, input, letter, text: CXP.text(el) };
    });
  };

  const clickOption = (opt) => {
    try {
      if (opt.input) {
        if (!opt.input.checked) {
          opt.input.click();
          opt.input.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } else {
        opt.el.click();
      }
    } catch (_) {}
  };

  const submitQuiz = (box) => {
    const byClass = CXP.pickVisible(
      ['.ans-videoquiz-submit', '.ans-videoquiz-btn', '.ans-videoquiz-opt-submit', '.ans-videoquiz-btncon'],
      box
    );
    if (byClass) { byClass.click(); return true; }

    const byText = CXP.qa('button, a, div, span, input[type=button]', box).filter(
      (el) => CXP.isVisible(el) && /^(确定|提交|确认|我知道了|继续学习)$/.test(CXP.text(el))
    );
    if (byText.length) { byText[0].click(); return true; }
    return false;
  };

  const stripOptLetter = (t) => String(t || '').replace(/^\s*[A-Ha-h]\s*[、.．)）:：]?\s*/, '');
  const JUDGE_OPT_FALSE_RE = /不正确|不对|错误|错|否|×|\b(?:FALSE|WRONG|NO|F|X)\b/i;
  const JUDGE_OPT_TRUE_RE = /正确|对|是|√|\b(?:TRUE|RIGHT|YES|T)\b/i;

  const matchOptText = (opts, rawPart) => {
    const target = CXP.norm(rawPart);
    if (!target) return null;
    let hit = opts.find((o) => CXP.norm(stripOptLetter(o.text)) === target);
    if (!hit && target.length >= 2) {
      hit = opts.find((o) => {
        const t = CXP.norm(stripOptLetter(o.text));
        return t && t.length >= 2 && (t.indexOf(target) >= 0 || target.indexOf(t) >= 0);
      });
    }
    return hit || null;
  };

  const pickByAnswer = (opts, answer, type) => {
    const raw = String(answer == null ? '' : answer).trim();
    if (!raw || !opts || !opts.length) return [];

    // 1) 纯选项字母
    const compact = raw.toUpperCase().replace(/[\s,，、;；|｜]+/g, '');
    if (/^[A-H]{1,8}$/.test(compact)) {
      return compact.split('').map((ch) => opts.find((o) => o.letter === ch)).filter(Boolean);
    }

    // 2) 判断题语义
    const JUDGE_TRUE = ['对', '正确', '是', '√', 'T', 'TRUE', 'Y', 'YES', 'RIGHT'];
    const JUDGE_FALSE = ['错', '错误', '否', '×', 'X', 'F', 'FALSE', 'N', 'NO', 'WRONG'];
    const up = raw.toUpperCase();
    if (type === '判断' || JUDGE_TRUE.indexOf(up) >= 0 || JUDGE_FALSE.indexOf(up) >= 0) {
      const wantTrue = JUDGE_TRUE.indexOf(up) >= 0 || /^(对|正确|是|√)$/.test(raw);
      const hit = opts.find((o) => {
        const clean = stripOptLetter(o.text).trim();
        if (JUDGE_OPT_FALSE_RE.test(clean)) return !wantTrue;
        if (JUDGE_OPT_TRUE_RE.test(clean)) return wantTrue;
        return false;
      });
      if (hit) return [hit];
      // 兜底：第一个选项为“对”，第二个为“错”
      return opts.length ? [opts[wantTrue ? 0 : Math.min(1, opts.length - 1)]] : [];
    }

    // 3) 文本匹配（支持多选分隔文本）
    const fullTarget = CXP.norm(raw);
    if (!fullTarget) return [];
    const exact = opts.find((o) => CXP.norm(stripOptLetter(o.text)) === fullTarget);
    if (exact) return [exact];

    const parts = raw.split(/[|｜#＃、,，;；\n]+/).map((s) => s.trim()).filter(Boolean);
    if (parts.length > 1) {
      const matched = [];
      parts.forEach((part) => {
        const hit = matchOptText(opts, part);
        if (hit && matched.indexOf(hit) < 0) matched.push(hit);
      });
      if (matched.length) return matched;
    }

    const single = matchOptText(opts, raw);
    return single ? [single] : [];
  };

  const answerQuiz = async (box) => {
    const titleEl = CXP.q('.ans-videoquiz-title, .ans-videoquiz-question, .videoquiz-title, h3, .title', box);
    const question = CXP.text(titleEl) || CXP.text(box).slice(0, 200);
    const opts = readQuizOptions(box);
    const isMulti = CXP.qa('input[type=checkbox]', box).length > 0;
    const isJudge = !isMulti && opts.length === 2 &&
      opts.every((o) => /^(?:对|错|正确|错误|是|否|√|×|true|false)$/i.test(stripOptLetter(o.text).trim()));
    const type = isMulti ? '多选' : (isJudge ? '判断' : '单选');

    CXP.log('视频弹窗题(' + type + ')：' + question.slice(0, 46) + (question.length > 46 ? '…' : ''));

    let answer = '';
    const packed = {
      question: question,
      kind: type,
      course: CXP.courseName ? CXP.courseName() : '',
      options: opts.map((o) => o.letter + '. ' + o.text)
    };

    const solved = await CXP.solver.solveSingle(packed);
    if (solved && solved.answer) {
      answer = solved.answer;
      CXP.log(solved.source + ' 命中：' + answer + (solved.score ? '（' + Math.round(solved.score * 100) + '%）' : ''));
    }

    if (!answer && CXP.cfg.video.guessOnMiss && opts.length) {
      const pick = opts[Math.floor(Math.random() * opts.length)];
      answer = pick.letter;
      V.missed++;
      CXP.log('题库未命中，盲猜 ' + answer, 'warn');
      await CXP.bank.markPending(question, opts.map((o) => o.letter + '. ' + o.text), type);
    }

    if (!answer) {
      CXP.log('无可用答案，跳过并继续播放（题目已记入待补清单）', 'warn');
      await CXP.bank.markPending(question, opts.map((o) => o.letter + '. ' + o.text), type);
      markSolved(box);
      const v0 = V.el;
      if (v0 && v0.paused) play(v0);
      return false;
    }

    const picked = pickByAnswer(opts, answer, type);
    if (!picked.length) {
      CXP.log('弹窗题答案「' + answer + '」无法匹配任何选项，已跳过并记入待补', 'warn');
      await CXP.bank.markPending(question, opts.map((o) => o.letter + '. ' + o.text), type);
      markSolved(box);
      return false;
    }
    picked.forEach(clickOption);
    await CXP.sleep(350);
    submitQuiz(box);
    markSolved(box);
    V.solved++;
    CXP.log('弹窗题已提交：' + picked.map((o) => o.letter).join(''));

    await CXP.sleep(1200);
    const v = V.el;
    if (v && v.paused) play(v);
    return true;
  };

  /* ---------------- 状态上报 / 完成切换 ---------------- */
  const report = (v) => {
    const now = Date.now();
    if (now - V.lastReport < 900) return;
    V.lastReport = now;
    const payload = {
      time: v.currentTime || 0,
      dur: v.duration || 0,
      rate: v.playbackRate || 1,
      paused: !!v.paused,
      muted: !!v.muted
    };
    CXP.status.video = payload;
    CXP.toTop({ type: 'status', key: 'video', value: payload });
  };

  /* 视频停在结尾时 tick 每 1.5s 都会进来，这里做节流而不是一次性锁死：
     失败后 nav 自己会重试，重试期间 request 幂等；等 nav 放弃后 60s 再来一轮。 */
  const onEnd = (v) => {
    if (!canNavigate(v)) {
      if (!V.skipNavLogged) {
        V.skipNavLogged = true;
        CXP.log('这个 <video> 不是任务点播放器或时长过短（' + CXP.fmt(v.duration) + '），不触发切章');
      }
      return;
    }

    const now = Date.now();
    if (now - (V.lastEndAt || 0) < 60000) return;
    V.lastEndAt = now;

    CXP.log('任务点视频播放完成（' + CXP.fmt(v.duration) + '），请求切换下一节');

    if (window.top === window) {
      if (CXP.nav) CXP.nav.goNext('video-ended', { task: true });
    } else {
      CXP.toTop({ type: 'cmd', cmd: 'next', reason: 'video-ended', task: true });
    }
  };

  const bind = (v) => {
    if (v.__cxpBound) return;
    v.__cxpBound = true;

    v.addEventListener('ratechange', () => {
      if (!CXP.cfg || !CXP.cfg.enabled) return;
      // 只对任务点视频强制倍速；否则会改到页面上的课件/投屏播放器
      if (!canDrive()) return;
      const rate = Number(CXP.cfg.video.speed) || 1;
      if (Math.abs(v.playbackRate - rate) > 0.01) {
        try { v.playbackRate = rate; } catch (_) {}
      }
    });

    v.addEventListener('playing', () => { V.sawPlaying = true; });
    v.addEventListener('ended', () => onEnd(v));

    v.addEventListener('pause', () => {
      if (!CXP.cfg.enabled) return;
      if (!canDrive()) return;
      if (!CXP.cfg.video.autoPlay || !CXP.cfg.video.resumeOnPause) return;
      setTimeout(() => {
        if (!v.paused || v.ended) return;
        if (findQuizBox()) return;
        play(v);
      }, 900);
    });

    v.addEventListener('timeupdate', () => report(v));
    CXP.log('已接管 <video>（' + (V.task ? '任务点视频' : '非任务点：只静音，不驱动播放/倍速') + '）');
    v.addEventListener('loadedmetadata', () => {
      CXP.log('视频时长 ' + CXP.fmt(v.duration) + ' · ' + (V.task ? '任务点' : '非任务点'));
    }, { once: true });
  };

  /* ---------------- 主循环 ---------------- */
  V.tick = async () => {
    if (!CXP.cfg || !CXP.cfg.enabled) return;
    if (CXP.cfg.paused) return;

    // 课件投屏 / 屏幕共享窗口里的 <video> 不是任务点：不接管，也不触发切章
    if (isAuxFrame()) {
      if (!V.auxLogged) {
        V.auxLogged = true;
        CXP.log('课件/文档窗口（' + location.host + '）：不接管其中的 <video>，PPT 翻页交给文档模块');
      }
      return;
    }

    if (V.busy) return;
    V.busy = true;

    try {
      const found = findVideo();
      if (!found) return;
      const v = found.el;

      if (v !== V.el) {
        V.el = v;
        V.strong = found.strong;
        V.task = found.task;
        V.lastEndAt = 0;
        V.skipKey = '';
        V.skipNavLogged = false;
        V.sawPlaying = false;
        bind(v);
      } else {
        V.strong = found.strong;
        V.task = found.task;
      }
      apply(v);

      if (!v.paused && !v.ended) V.sawPlaying = true;

      if (CXP.cfg.video.quizAuto) {
        const box = findQuizBox();
        if (box) { await answerQuiz(box); return; }
      }

      if (v.paused && !v.ended && CXP.cfg.video.autoPlay && canDrive()) { await play(v); return; }

      report(v);

      if (v.duration > 0 && (v.ended || v.currentTime >= v.duration - 0.6)) onEnd(v);
    } finally {
      V.busy = false;
    }
  };

  /* ---------------- 暂停 / 恢复（悬浮窗暂停键广播到所有 frame） ---------------- */
  const currentVideo = () => {
    if (V.el) return V.el;
    try {
      const found = findVideo();
      return found ? found.el : null;
    } catch (_) {
      return null;
    }
  };

  V.pauseAll = () => {
    const v = currentVideo();
    if (!v) return false;
    if (!v.paused && !v.ended) {
      V.pausedByUs = true;
      try { v.pause(); } catch (_) {}
    }
    return true;
  };

  V.resumeAll = () => {
    const v = currentVideo();
    if (!v) return false;
    if (V.pausedByUs && v.paused && !v.ended) {
      V.pausedByUs = false;
      try {
        const p = v.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) {}
    }
    return true;
  };

  /* 供自检与排障使用 */
  V.isAuxFrame = isAuxFrame;
  V.canNavigate = canNavigate;
  V.pickByAnswer = pickByAnswer;
})();


/* ===================== src/content/modules/quiz.js ===================== */
/* CX Helper · 测验/作业模块
   核心思路：
   - 不再"一次性把所有题解完"，而是每轮只处理**当前仍未作答**的题（DOM 真实状态），
     因此题库没命中的、晚渲染出来的、用户手动补了一半的，都能在下一轮被接上；
   - 提交判定看 DOM 里是否真的每题都填了，而不是我们自己的记账；
   - 提交会验证结果，失败下次 tick 自动重试，最多 3 次。 */
(() => {
  const CXP = window.CXP;
  if (CXP.__quizReady) return;
  CXP.__quizReady = true;

  const Q = (CXP.quiz = {
    running: false,
    submitted: false,
    submitting: false,
    submitAttempts: 0,
    lastPassAt: 0,
    lastAllDoneSig: '',
    tried: new Set(),
    triedRev: -1,
    total: 0,
    answered: 0,
    exam: false
  });

  if (CXP.onCfgChange) {
    CXP.onCfgChange(() => {
      Q.tried.clear();
      Q.lastAllDoneSig = '';
    });
  }

  const PASS_INTERVAL = 6000;   // 两次扫描的最小间隔
  const MAX_SUBMIT_ATTEMPTS = 3;

  const Q_SELECTORS = [
    '.questionLi',
    '.TiMu',
    '#questionList .questionLi',
    '.question-list .questionLi',
    '.mark_item'
  ];

  const findQuestions = () => {
    for (let i = 0; i < Q_SELECTORS.length; i++) {
      const list = CXP.qa(Q_SELECTORS[i]).filter((el) => !CXP.inPanel(el));
      if (list.length) return list;
    }
    return [];
  };

  /* ---------------- 题干 / 题型 ---------------- */
  const readTitle = (li) => {
    const el = CXP.q('.Zy_TItle, .mark_name, .timu, h3', li);
    return CXP.text(el) || CXP.text(li).slice(0, 300);
  };

  const readType = (li, rawTitle) => {
    const t = rawTitle || '';
    if (/多选|不定项/.test(t)) return '多选';
    if (/判断/.test(t)) return '判断';
    if (/填空/.test(t)) return '填空';
    if (/简答|论述|名词解释|分析题/.test(t)) return '简答';
    if (/单选/.test(t)) return '单选';

    if (CXP.qa('input[type=checkbox]', li).length) return '多选';
    const radios = CXP.qa('input[type=radio]', li);
    if (radios.length) {
      const txt = CXP.text(li);
      if (radios.length === 2 && /对|错|正确|错误/.test(txt)) return '判断';
      return '单选';
    }
    if (CXP.qa('input[type=text], textarea', li).length || blankInputs(li).length || richEditors(li).length) return '填空';
    return '未知';
  };

  /* ---------------- 选项识别：兼容 input / div 两种皮肤 ---------------- */
  const letterOf = (el, fallbackIndex) => {
    const fallback = String.fromCharCode(65 + fallbackIndex);
    if (!el) return fallback;
    const marker = el.querySelector('.num_option, .num_option_dx, .circle, .opt-letter, .num, i, em, b');
    const dataAttr = (marker && marker.getAttribute && marker.getAttribute('data')) ||
      (el.getAttribute && el.getAttribute('data')) || '';
    const cands = [dataAttr, CXP.text(marker), CXP.text(el).slice(0, 4)];
    for (let i = 0; i < cands.length; i++) {
      const m = String(cands[i] || '').match(/^\s*([A-Ha-h])(?=[、.．)）:：\s]|$)/);
      if (m) return m[1].toUpperCase();
    }
    return fallback;
  };

  const fromInputs = (li) => {
    const inputs = CXP.qa('input[type=radio], input[type=checkbox]', li).filter((i) => !i.disabled && !CXP.inPanel(i));
    if (!inputs.length) return [];
    return inputs.map((input, i) => {
      const holder = input.closest('.answerBg') || input.closest('li') || input.closest('label') || input.parentElement;
      return { input: input, el: holder || input, letter: letterOf(holder, i), text: CXP.text(holder) };
    });
  };

  const fromBlocks = (li, sel) => {
    const nodes = CXP.qa(sel, li).filter((el) => !CXP.inPanel(el) && CXP.isVisible(el) && CXP.text(el).length >= 1);
    if (nodes.length < 2) return [];
    return nodes.map((el, i) => ({
      input: el.querySelector('input[type=radio], input[type=checkbox]'),
      el: el,
      letter: letterOf(el, i),
      text: CXP.text(el)
    }));
  };

  /** 逐级降级：input → .answerBg → .answerList li → ul.Zy_ulTop li → 普通 ul > li */
  const readOptions = (li) => {
    const strategies = [
      () => fromInputs(li),
      () => fromBlocks(li, '.answerBg'),
      () => fromBlocks(li, '.answerList li'),
      () => fromBlocks(li, 'ul.Zy_ulTop > li'),
      () => fromBlocks(li, 'ul > li')
    ];
    for (let i = 0; i < strategies.length; i++) {
      let r = [];
      try { r = strategies[i](); } catch (_) { r = []; }
      if (r.length >= 2) return r;
    }
    return [];
  };

  const CHOSEN_CLS = /(^|\s)(active|on|selected|checked|cur|current|check_answer|check_answer_dx)(\s|$)/i;

  const isChosen = (opt) => {
    if (opt.input && opt.input.checked) return true;
    const el = opt.el;
    if (!el) return false;
    if (CXP.attr(el, 'aria-checked') === 'true' || CXP.attr(el, 'aria-selected') === 'true') return true;
    const cls = String(el.className || '') + ' ' + String((el.parentElement && el.parentElement.className) || '');
    if (CHOSEN_CLS.test(cls)) return true;
    // 学习通 mooc2 新皮肤把选中类 check_answer / check_answer_dx 加在子元素 .num_option 上
    const inner = CXP.qa('.num_option, .num_option_dx, .choice, [class*="check_answer"], [aria-checked="true"], [aria-selected="true"]', el);
    for (let i = 0; i < inner.length; i++) {
      const node = inner[i];
      if (CXP.attr(node, 'aria-checked') === 'true' || CXP.attr(node, 'aria-selected') === 'true') return true;
      if (CHOSEN_CLS.test(String(node.className || ''))) return true;
    }
    return false;
  };

  const selectOption = (opt) => {
    if (isChosen(opt)) return true;
    const targets = [];
    if (opt.el) targets.push(opt.el);
    if (opt.input && opt.input !== opt.el) targets.push(opt.input);
    for (let i = 0; i < targets.length; i++) {
      try { targets[i].click(); } catch (_) {}
      if (isChosen(opt)) return true;
    }
    if (opt.input) {
      try {
        opt.input.checked = true;
        opt.input.dispatchEvent(new Event('input', { bubbles: true }));
        opt.input.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      } catch (_) {}
    }
    return false;
  };

  /* ---------------- 填空框识别与写入 ----------------
       社区实现（学习通回填助手、chaoxing-ai-assistant 等）的经验：
         1) 受控组件（React/Vue）不认 el.value = x，必须用原型链上的原生 value setter；
         2) 事件序列要 input → change → keyup → blur，少一个都可能不触发保存；
         3) 空位选择器不止 input/textarea，还有 .fillAnswer input、.blankList2、[data-editorindex]；
         4) 富文本（UEditor 等）要用 document.execCommand('insertText')，并处理 iframe 内文档。 */
    const BLANK_SELECTORS = [
      'input[type=text]',
      'input:not([type])',
      'input[type=number]',
      'input[type=search]',
      'input[type=tel]',
      'textarea',
      '.fillAnswer input',
      '.fillAnswer textarea',
      '.blankList2 input',
      '.blankList2 textarea',
      '[data-editorindex]',
      '.tkInput',
      '.blankItem input',
      '.inputWrap input'
    ];

    const NON_BLANK_TYPES = ['hidden', 'radio', 'checkbox', 'submit', 'button', 'file', 'image', 'reset'];

    const isBlank = (el) => {
      if (!el || !el.tagName) return false;
      if (el.isContentEditable) return true;
      const tag = el.tagName.toUpperCase();
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') return false;
      if (el.disabled || el.readOnly) return false;
      const type = String(el.type || 'text').toLowerCase();
      return NON_BLANK_TYPES.indexOf(type) < 0;
    };

    const collectBlanks = (root) => {
      if (!root) return [];
      const found = [];
      const add = (el) => { if (isBlank(el) && found.indexOf(el) < 0) found.push(el); };

      BLANK_SELECTORS.forEach((sel) => CXP.qa(sel, root).forEach(add));
      CXP.qa('[contenteditable="true"], [contenteditable=""]', root).forEach(add);
      return found;
    };

    const blankInputs = (root) => {
      const all = collectBlanks(root);
      if (!all.length) return [];
      const visible = all.filter((el) => CXP.isVisible(el));
      return visible.length ? visible : all;
    };

    /** 富文本编辑器：题目容器里的 iframe（UEditor 等），需要进 contentDocument 写 */
    const richEditors = (root) => {
      if (!root) return [];
      return CXP.qa('iframe', root).filter((frame) => {
        try {
          const doc = frame.contentDocument;
          if (!doc || !doc.body) return false;
          return doc.designMode === 'on' || doc.body.isContentEditable ||
            String(doc.body.getAttribute('contenteditable')) === 'true';
        } catch (_) {
          return false;
        }
      });
    };

    const countBlanks = (root) => {
      if (!root) return { input: 0, textarea: 0, editable: 0, iframe: 0 };
      const list = CXP.qa('input, textarea, [contenteditable="true"], [contenteditable=""]', root);
      const acc = list.reduce((out, el) => {
        const tag = String(el.tagName || '').toUpperCase();
        if (el.isContentEditable) out.editable++;
        else if (tag === 'TEXTAREA') out.textarea++;
        else if (tag === 'INPUT') out.input++;
        return out;
      }, { input: 0, textarea: 0, editable: 0, iframe: 0 });
      acc.iframe = richEditors(root).length;
      return acc;
    };

    const readBlank = (el) => {
    if (!el) return '';
    if (el.isContentEditable) return String(el.textContent || '');

    const direct = String(el.value || '');
    if (direct) return direct;

    // 有些框架用自己的 getter 吞掉原生 setter 写入的值，退到原型 getter 再读一次
    try {
      const tag = String(el.tagName || '').toUpperCase();
      const proto = tag === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      const desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && typeof desc.get === 'function') return String(desc.get.call(el) || '');
    } catch (_) {}
    return direct;
  };

    /** 原生 value setter：绕过框架对 value 的拦截，让 input 事件真正生效 */
    const setNativeValue = (el, value) => {
      const tag = String(el.tagName || '').toUpperCase();
      try {
        const proto = tag === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
        const desc = Object.getOwnPropertyDescriptor(proto, 'value');
        if (desc && typeof desc.set === 'function') {
          desc.set.call(el, value);
          return true;
        }
      } catch (_) {}
      try { el.value = value; return true; } catch (_) { return false; }
    };

    const fireEvents = (el) => {
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      try { el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'a' })); } catch (_) {}
      try { el.blur(); } catch (_) {}
    };

    const writeRichText = (el, value) => {
      try { el.focus(); } catch (_) {}
      let ok = false;
      try {
        const doc = el.ownerDocument || document;
        const range = doc.createRange();
        range.selectNodeContents(el);
        const sel = doc.getSelection ? doc.getSelection() : window.getSelection();
        if (sel) { sel.removeAllRanges(); sel.addRange(range); }
        ok = doc.execCommand('insertText', false, value);
      } catch (_) {}
      if (!ok) {
        try { el.textContent = value; ok = true; } catch (_) {}
      }
      fireEvents(el);
      return ok && readBlank(el).trim().length > 0;
    };

    const writeIframeEditor = (frame, value) => {
      try {
        const doc = frame.contentDocument;
        const body = doc && doc.body;
        if (!body) return false;
        body.focus();
        try { doc.execCommand('selectAll'); doc.execCommand('delete'); } catch (_) {}
        let ok = false;
        try { ok = doc.execCommand('insertText', false, value); } catch (_) {}
        if (!ok) body.textContent = value;
        body.dispatchEvent(new Event('input', { bubbles: true }));
        body.dispatchEvent(new Event('change', { bubbles: true }));
        try { body.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'a' })); } catch (_) {}
        try { body.blur(); } catch (_) {}
        return String(body.textContent || '').trim().length > 0;
      } catch (_) {
        return false;
      }
    };

    const writeBlank = (el, value) => {
      try { el.focus(); } catch (_) {}
      if (el.isContentEditable) return writeRichText(el, value);

      setNativeValue(el, value);
      fireEvents(el);
      return readBlank(el).trim().length > 0;
    };

    /** 统一入口：容器里找不到就向外扩，但父层出现第二个题目标题就停，避免灌进别题 */
    const QUESTION_TITLE_SEL = '.Zy_TItle, .mark_name, .timu, h3';

    const resolveRoot = (li) => {
      if (!li) return null;
      if (blankInputs(li).length || richEditors(li).length) return li;

      let node = li;
      for (let depth = 0; depth < 2 && node && node.parentElement; depth++) {
        const parent = node.parentElement;
        const titles = CXP.qa(QUESTION_TITLE_SEL, parent);
        if (titles.length > 1) break;
        if (blankInputs(parent).length || richEditors(parent).length) return parent;
        node = parent;
      }
      return li;
    };

    const describeStructure = (el) => {
      if (!el) return '（无元素）';
      const name = (node) => {
        if (!node || !node.tagName) return '?';
        const cls = typeof node.className === 'string' && node.className.trim()
          ? '.' + node.className.trim().split(/\s+/).slice(0, 3).join('.')
          : '';
        return node.tagName.toLowerCase() + cls;
      };
      const kids = Array.prototype.slice.call(el.children || []).slice(0, 6).map(name).join(', ');
      return name(el) + ' 子节点[' + (kids || '无') + ']';
    };

    const fillBlanks = (li, answer) => {
      const root = resolveRoot(li);
      const blanks = blankInputs(root);
      const rich = richEditors(root);

      if (!blanks.length && !rich.length) {
        const c = countBlanks(li);
        CXP.log('[填空] 容器内没有可写入的输入框（input=' + c.input + ' textarea=' + c.textarea +
          ' contenteditable=' + c.editable + ' iframe=' + c.iframe + '）', 'warn');
        const page = countBlanks(document.body);
        CXP.log('[填空] 整页：input=' + page.input + ' textarea=' + page.textarea +
          ' contenteditable=' + page.editable + ' iframe=' + page.iframe, 'warn');
        CXP.log('[填空] 结构：' + describeStructure(root), 'warn');
        return false;
      }

      const parts = String(answer).split(/[|｜;；\n]+/).map((s) => s.trim()).filter(Boolean);
      let written = 0;

      blanks.forEach((el, i) => {
        const val = parts[i] != null ? parts[i] : (parts[0] || '');
        if (writeBlank(el, val)) written++;
      });

      rich.forEach((frame, i) => {
        const val = parts[i] != null ? parts[i] : (parts[0] || '');
        if (writeIframeEditor(frame, val)) written++;
      });

      if (!written) {
        CXP.log('[填空] 找到 ' + (blanks.length + rich.length) + ' 个输入位置但写入没生效（可能被前端拦截）', 'warn');
        return false;
      }
      return true;
    };
  /* ---------------- 答案映射 ---------------- */
  const JUDGE_TRUE = ['对', '正确', '是', '√', 'T', 'TRUE', 'Y', 'YES', 'RIGHT'];
  const JUDGE_FALSE = ['错', '错误', '否', '×', 'X', 'F', 'FALSE', 'N', 'NO', 'WRONG'];
  const JUDGE_OPT_FALSE_RE = /不正确|不对|错误|错|否|×|\b(?:FALSE|WRONG|NO|F|X)\b/i;
  const JUDGE_OPT_TRUE_RE = /正确|对|是|√|\b(?:TRUE|RIGHT|YES|T)\b/i;

  const stripLetter = (t) => String(t || '').replace(/^\s*[A-Ha-h]\s*[、.．)）:：]?\s*/, '');

  const matchOneText = (opts, rawPart) => {
    const target = CXP.norm(rawPart);
    if (!target) return null;
    let hit = opts.find((o) => CXP.norm(stripLetter(o.text)) === target);
    if (!hit && target.length >= 2) {
      hit = opts.find((o) => {
        const t = CXP.norm(stripLetter(o.text));
        return t && t.length >= 2 && (t.indexOf(target) >= 0 || target.indexOf(t) >= 0);
      });
    }
    if (!hit && target.length >= 2) {
      hit = opts.find((o) => {
        const t = CXP.norm(o.text);
        return t && t.length >= 2 && (t.indexOf(target) >= 0 || target.indexOf(t) >= 0);
      });
    }
    return hit || null;
  };

  const mapAnswer = (opts, answer, type) => {
    const raw = String(answer == null ? '' : answer).trim();
    if (!raw || !opts || !opts.length) return [];

    const compact = raw.toUpperCase().replace(/[\s,，、;；|｜]+/g, '');

    if (/^[A-H]{1,8}$/.test(compact)) {
      const byLetter = compact.split('').map((ch) => opts.find((o) => o.letter === ch)).filter(Boolean);
      if (byLetter.length === compact.length) return byLetter;
      const byIndex = compact.split('').map((ch) => opts[ch.charCodeAt(0) - 65]).filter(Boolean);
      if (byIndex.length) return byIndex;
    }

    const up = raw.toUpperCase();
    if (type === '判断' || JUDGE_TRUE.indexOf(up) >= 0 || JUDGE_FALSE.indexOf(up) >= 0) {
      const wantTrue = JUDGE_TRUE.indexOf(up) >= 0;
      const hit = opts.find((o) => {
        const clean = stripLetter(o.text).trim();
        if (JUDGE_OPT_FALSE_RE.test(clean)) return !wantTrue;
        if (JUDGE_OPT_TRUE_RE.test(clean)) return wantTrue;
        return false;
      });
      if (hit) return [hit];
      return opts.length ? [opts[wantTrue ? 0 : Math.min(1, opts.length - 1)]] : [];
    }

    // 优先整串精确匹配单个选项（防止含顿号的单个选项被拆分）
    const fullTarget = CXP.norm(raw);
    if (!fullTarget) return [];
    const exactSingle = opts.find((o) => CXP.norm(stripLetter(o.text)) === fullTarget);
    if (exactSingle) return [exactSingle];

    // 多选或分隔文本答案（如 "HTTP、FTP、SMTP" / "封装|继承|多态"）逐项匹配
    const parts = raw.split(/[|｜#＃、,，;；\n]+/).map((s) => s.trim()).filter(Boolean);
    if (parts.length > 1) {
      const matched = [];
      parts.forEach((part) => {
        const hit = matchOneText(opts, part);
        if (hit && matched.indexOf(hit) < 0) matched.push(hit);
      });
      if (matched.length) return matched;
    }

    const single = matchOneText(opts, raw);
    return single ? [single] : [];
  };

  /* ---------------- 解析与应用 ---------------- */
  Q.parse = (li) => {
    const rawTitle = readTitle(li);
    let title = CXP.cleanTitle(rawTitle);

    if (title.length > 80) {
      const cut = title.search(/\s[A-H][、.．)）]\s*\S/);
      if (cut > 10) title = title.slice(0, cut).trim();
    }

    const type = readType(li, rawTitle);
    const opts = readOptions(li);
    const root = resolveRoot(li);

    return {
      li: li,
      title: title,
      type: type,
      opts: opts,
      optTexts: opts.map((o) => o.letter + '. ' + o.text),
      hasBlank: blankInputs(root).length > 0 || richEditors(root).length > 0
    };
  };

  Q.apply = (p, answer) => {
    if (!p || !answer) return false;

    if (p.type === '填空' || (!p.opts.length && p.hasBlank)) return fillBlanks(p.li, answer);

    if (!p.opts.length) {
      CXP.log('[识别失败] 这道题没解析出选项（可能又是新皮肤），已记录待补', 'warn');
      return false;
    }

    const picked = mapAnswer(p.opts, answer, p.type);
    if (!picked.length) {
      CXP.log('[未写入] 答案「' + answer + '」对不上选项 [' +
        p.opts.map((o) => o.letter).join('') + '] · 共 ' + p.opts.length + ' 个', 'warn');
      return false;
    }

    let ok = 0;
    for (let i = 0; i < picked.length; i++) {
      if (selectOption(picked[i])) ok++;
    }

    if (!ok) {
      CXP.log('[未写入] 选项点击没生效（自定义 div 结构），可手动点一次再重跑', 'warn');
      return false;
    }
    return true;
  };

  /* ---------------- 真实作答状态（唯一可信来源） ---------------- */
  const isAnswered = (li) => {
    const inputs = CXP.qa('input[type=radio], input[type=checkbox]', li).filter((el) => !el.disabled);
    if (inputs.length) return inputs.some((el) => el.checked);

    const blocks = readOptions(li);
    if (blocks.length) return blocks.some(isChosen);

    const root = resolveRoot(li);
    const blanks = blankInputs(root);
    const rich = richEditors(root);
    const blanksOk = blanks.length > 0 && blanks.every((el) => readBlank(el).trim().length > 0);
    const richOk = rich.length > 0 && rich.every((frame) => {
      try { return String(frame.contentDocument.body.textContent || '').trim().length > 0; }
      catch (_) { return false; }
    });
    if (blanks.length && rich.length) return blanksOk || richOk;
    if (blanks.length) return blanksOk;
    if (rich.length) return richOk;

    return false;
  };

  /**
   * 以 DOM 为准统计作答情况。
   * @returns {{total:number, answered:number, unanswered:number[]}} unanswered 是 1 基题号
   */
  Q.progress = () => {
    const list = findQuestions();
    let answered = 0;
    const unanswered = [];
    list.forEach((li, i) => {
      if (isAnswered(li)) answered++;
      else unanswered.push(i + 1);
    });
    return { total: list.length, answered: answered, unanswered: unanswered };
  };

  /* ---------------- 提交 ---------------- */
  const SUBMIT_SELECTORS = [
    '#submitBtn',
    '.submitBtn',
    '.btnSubmit',
    '.completeBtn',
    '.Btn_blue_1',
    '.Btn_blue',
    '.tiJiao',
    '#submit',
    'a[onclick*="btnBlueSubmit"]',
    'a[onclick*="submitWork"]',
    'a[onclick*="subWork"]',
    'a[onclick*="submit"]',
    'input[value*="提交"]',
    'input[value*="交卷"]',
    'button[type=submit]'
  ];

  const SUBMIT_TEXT = /^(提交|提交作业|提交答案|保存并提交|交卷|确认提交|立即提交|提交试卷)$/;
  const NON_SUBMIT_TEXT = /(暂时保存|保存草稿|暂存|取消|返回|重做|查看|上一题|下一题)/;

  const findSubmitButton = () => {
    for (let i = 0; i < SUBMIT_SELECTORS.length; i++) {
      const list = CXP.qa(SUBMIT_SELECTORS[i]);
      for (let j = 0; j < list.length; j++) {
        const el = list[j];
        if (CXP.inPanel(el) || !CXP.isVisible(el)) continue;
        const txt = CXP.btnText(el);
        if (txt && NON_SUBMIT_TEXT.test(txt)) continue;
        return el;
      }
    }

    const byText = CXP.qa('a, button, input[type=button], input[type=submit], div, span').filter(
      (el) => !CXP.inPanel(el) && CXP.isVisible(el) && el.children.length <= 2 && SUBMIT_TEXT.test(CXP.btnText(el))
    );
    return byText[0] || null;
  };

  const SUBMITTED_TEXT = /(提交成功|交卷成功|提交完成|已成功提交|已提交|作业已交|已交卷|答卷已提交|试卷已提交|本次作业已完成|答题已完成|查看结果)/;
  const SUBMIT_NOT_OK_TEXT = /(?:未|尚未)提交成功|提交未成功|提交失败，请重试/;
  const SUBMIT_FAIL_TEXT = /(?:提交|交卷)\s*(?:失败|异常|出错)|有未作答(?:的)?题|存在未作答|请完成所有题目|必填项未填|请回答所有题目|网络异常|服务器异常/;

  const detectSubmitFailure = () => {
    const body = document.body;
    if (!body) return '';
    const text = CXP.text(body);
    const m = text.match(SUBMIT_FAIL_TEXT);
    return m && m.index != null ? text.slice(Math.max(0, m.index - 16), m.index + 60).trim() : '';
  };

  const looksSubmitted = () => {
    const body = document.body;
    if (!body) return false;
    // 题目多的页面正文可能远超 6000 字，成功提示常在底部，不能截断
    const text = CXP.text(body);
    if (!text) return false;
    return SUBMITTED_TEXT.test(text) && !SUBMIT_NOT_OK_TEXT.test(text);
  };

  Q.submit = async () => {
    if (looksSubmitted()) {
      CXP.log('页面已显示提交成功的状态，不再重复点击');
      return true;
    }

    const btn = findSubmitButton();
    if (!btn) {
      CXP.log('未找到提交按钮，可能需手动提交', 'warn');
      return false;
    }

    try { btn.scrollIntoView({ block: 'center' }); } catch (_) {}
    btn.click();
    /* 学习通的「确认提交？」弹窗挂在顶层文档，iframe 内扫不到，请顶层代点。 */
    CXP.toTop({ type: 'confirm' });

    /* 确认弹窗可能异步渲染，部分皮肤需要连续确认两次（如「确认提交」→「确认交卷」）；
       轮询等待并逐轮确认，避免固定 sleep 错过弹窗。 */
    let confirmed = 0;
    for (let i = 0; i < 8; i++) {
      await CXP.sleep(450);
      if (looksSubmitted()) {
        CXP.log(confirmed ? '已确认提交弹窗，页面显示提交成功' : '已点击提交，页面显示提交成功');
        return true;
      }
      if (i === 2) CXP.toTop({ type: 'confirm' });
      if (await CXP.clickConfirm()) confirmed++;
    }

    if (looksSubmitted()) {
      CXP.log('确认后提交成功');
      return true;
    }

    const fail = detectSubmitFailure();
    CXP.log(fail
      ? '提交被拒绝：' + fail + '（请核对未答/必填项后手动提交）'
      : '点击提交后没检测到成功标记：可能还有必填项、或有未处理的确认弹窗', 'warn');
    return false;
  };

  Q.submitNow = async () => {
    if (looksSubmitted()) {
      CXP.log('页面已显示提交成功的状态，无需重复提交');
      Q.submitted = true;
      return true;
    }
    if (!findQuestions().length && !Q.total) return false;
    CXP.log('手动触发提交…');
    Q.submitAttempts = 0;
    const ok = await Q.submit();
    if (ok) Q.submitted = true;
    return ok;
  };

  /* ---------------- 提交策略：等待 + 门槛 + 重试 ---------------- */
  const planSubmit = async (exam, progress, pendingList) => {
    if (exam) {
      CXP.toTop({
        type: 'status',
        key: 'exam',
        value: { total: progress.total, answered: progress.answered, pending: (pendingList || []).slice(0, 40) }
      });
      if (CXP.cfg.exam.guard) {
        if (!Q.examNotified) {
          CXP.log('考试守卫生效：已拦截自动提交，请核对清单后手动交卷', 'warn');
          Q.examNotified = true;
        }
        return false;
      }
    }

    if (!CXP.cfg.quiz.autoSubmit) return false;
    if (Q.submitted) return false;

    let state = progress;

    // 有未答题但还有余地：等一会儿，允许晚渲染/手动补答
    const waitSeconds = Math.max(0, Number(CXP.cfg.quiz.submitWaitSeconds) || 0);
    if (state.unanswered.length && waitSeconds) {
      if (!Q.waitingSubmit) {
        CXP.log('还有 ' + state.unanswered.length + ' 题没填，最多等 ' + waitSeconds +
          ' 秒（可在面板手动补答）');
        Q.waitingSubmit = true;
      }
      const deadline = Date.now() + waitSeconds * 1000;
      while (Date.now() < deadline) {
        await CXP.sleep(1500);
        state = Q.progress();
        if (!state.unanswered.length) break;
      }
      Q.waitingSubmit = false;
      Q.total = state.total;
      Q.answered = state.answered;
    }

    if (state.unanswered.length && CXP.cfg.quiz.submitOnlyWhenSolved && !CXP.cfg.quiz.submitAnyway) {
      const head = state.unanswered.slice(0, 8).join('、');
      CXP.log('仍有 ' + state.unanswered.length + ' 题未作答（第 ' + head + ' 题），保留手动提交；' +
        '要强制提交请打开「即使有未答题目也提交」', 'warn');
      return false;
    }

    if (Q.submitting) return false;
    if (Q.submitAttempts >= MAX_SUBMIT_ATTEMPTS) return false;

    Q.submitting = true;
    try {
      await CXP.sleep(Number(CXP.cfg.quiz.submitDelayMs) || 1200);
      const ok = await Q.submit();
      if (ok) {
        Q.submitted = true;
        CXP.log('已提交，停止后续自动作答');
        return true;
      }
      Q.submitAttempts += 1;
      CXP.log('提交未成功（第 ' + Q.submitAttempts + '/' + MAX_SUBMIT_ATTEMPTS + ' 次），稍后重试', 'warn');
      return false;
    } finally {
      Q.submitting = false;
    }
  };

  /* ---------------- 考试页判定 ---------------- */
  const isExamPage = () => {
    if (/\/exam\/test|\/mooc2\/exam|\/exam-ans\/exam|\/exam\/start/i.test(location.href)) return true;
    if (CXP.pickVisible(['#examTitle', '.examTitle', '.exam-timer', '#examTime', '.examPaper', '.exam-paper', '#examPaper'])) return true;
    const txt = CXP.text(document.body).slice(0, 800);
    return /交卷/.test(txt) && !!CXP.q('.questionLi, .TiMu');
  };

  /* ---------------- 主循环 ---------------- */
  Q.tick = async () => {
    if (!CXP.cfg || !CXP.cfg.enabled) return;
    if (!CXP.cfg.quiz.autoAnswer) return;
    if (Q.running || Q.submitted) return;

    const list = findQuestions();
    if (!list.length) return;
    if (Date.now() - (Q.lastPassAt || 0) < PASS_INTERVAL) return;
    Q.lastPassAt = Date.now();

    const exam = isExamPage();
    Q.exam = exam;
    if (exam && !CXP.cfg.exam.autoAnswer) {
      if (!Q.examNotified) {
        CXP.log('考试页：按设置为只提示不作答，共 ' + list.length + ' 题', 'warn');
        Q.examNotified = true;
      }
      return;
    }

    Q.running = true;
    try {
      const rev = CXP.bank ? CXP.bank.revision : 0;
      if (Q.triedRev !== rev) {
        Q.tried.clear();
        Q.triedRev = rev;
      }

      const before = Q.progress();
      Q.total = before.total;
      Q.answered = before.answered;

      const buildPending = (unansweredNums) => unansweredNums.map((n) => {
        const li = list[n - 1];
        const title = li ? CXP.cleanTitle(readTitle(li)) : '';
        return { i: n, title: (title || '第 ' + n + ' 题').slice(0, 60) };
      });

      if (!before.unanswered.length) {
        const doneSig = before.answered + '/' + before.total + '|' + (exam ? 1 : 0) + '|' + Q.submitAttempts;
        if (Q.lastAllDoneSig !== doneSig) {
          Q.lastAllDoneSig = doneSig;
          CXP.log('全部 ' + before.total + ' 题已作答，检查提交');
          await planSubmit(exam, before, []);
        }
        return;
      }
      Q.lastAllDoneSig = '';

      const todoRaw = before.unanswered
        .map((n) => ({ li: list[n - 1], number: n }))
        .filter((x) => x.li);
      const parsedAll = todoRaw.map((x) => Object.assign(Q.parse(x.li), { number: x.number }));
      const toSolve = parsedAll.filter((p) => {
        if (!p.title) return false;
        const tkey = p.number + '|' + CXP.norm(p.title);
        return !Q.tried.has(tkey);
      });

      if (!toSolve.length) {
        if (exam) {
          CXP.toTop({
            type: 'status',
            key: 'exam',
            value: { total: before.total, answered: before.answered, pending: buildPending(before.unanswered).slice(0, 40) }
          });
        }
        return;
      }

      if (!Q.announced) {
        CXP.log((exam ? '检测到【考试】页面' : '检测到测验页面') + '，共 ' + before.total + ' 题' +
          (before.answered ? '（已有 ' + before.answered + ' 题作答）' : '') + '，开始求解');
        Q.announced = true;
      } else {
        CXP.log('继续处理剩余 ' + toSolve.length + ' 题');
      }

      const items = toSolve.map((p, i) => ({
        idx: i,
        question: p.title,
        kind: p.type,
        options: p.optTexts
      }));

      const answers = await CXP.solver.solveMany(items);

      for (let i = 0; i < toSolve.length; i++) {
        const p = toSolve[i];
        const a = answers.get(i);
        const number = p.number;
        const tkey = number + '|' + CXP.norm(p.title);

        if (!a || !a.answer) {
          CXP.log('[' + number + '] 三通道均未解出：' + p.title.slice(0, 30), 'warn');
          Q.tried.add(tkey);
          await CXP.bank.markPending(p.title, p.optTexts, p.type);
          continue;
        }

        if (p.type === '简答') {
          CXP.log('[' + number + '] 简答已取到参考文本，需人工确认：' + p.title.slice(0, 24), 'warn');
          Q.tried.add(tkey);
          continue;
        }

        let ok = false;
        try { ok = Q.apply(p, a.answer); } catch (_) {}

        if (ok) {
          CXP.log('[' + a.source + '] ' + p.title.slice(0, 24) + '… → ' + a.answer);
        } else {
          CXP.log('[' + number + '] 答案写入失败：' + a.answer, 'warn');
          Q.tried.add(tkey);
        }
        await CXP.sleep(150);
      }

      const after = Q.progress();
      Q.total = after.total;
      Q.answered = after.answered;
      CXP.log('本轮结束：' + after.answered + '/' + after.total + ' · ' + CXP.solver.summary());

      await planSubmit(exam, after, buildPending(after.unanswered));
    } finally {
      Q.running = false;
    }
  };

  Q.runNow = () => {
    Q.submitted = false;
    Q.submitAttempts = 0;
    Q.lastPassAt = 0;
    Q.lastAllDoneSig = '';
    Q.announced = false;
    Q.tried.clear();
    if (CXP.solver && CXP.solver.clearCache) CXP.solver.clearCache();
    Q.tick();
  };

  /* ---------------- 复核定位 / 标黄 ---------------- */
  Q.scrollTo = (idx) => {
    const list = findQuestions();
    const n = Number(idx);
    const li = n >= 1 ? list[n - 1] : list[0];
    if (!li) return false;
    try { li.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    catch (_) { try { li.scrollIntoView(); } catch (_) {} }
    try {
      li.style.transition = 'outline-color .2s';
      li.style.outline = '2px solid #ff6b6b';
      li.style.outlineOffset = '4px';
      setTimeout(() => { li.style.outline = ''; li.style.outlineOffset = ''; }, 2200);
    } catch (_) {}
    return true;
  };

  Q.markAll = (indices) => {
    const list = findQuestions();
    const set = new Set((indices || []).map((n) => Number(n)));
    let n = 0;
    list.forEach((li, i) => {
      if (!set.has(i + 1)) return;
      try {
        li.style.outline = '2px dashed #ff9f43';
        li.style.outlineOffset = '4px';
        li.style.background = 'rgba(255, 159, 67, 0.06)';
        n++;
      } catch (_) {}
      li.dataset.cxpMarked = '1';
    });
    return n;
  };

  Q.clearMarks = () => {
    let n = 0;
    findQuestions().forEach((li) => {
      try {
        li.style.outline = '';
        li.style.outlineOffset = '';
        li.style.background = '';
        delete li.dataset.cxpMarked;
        n++;
      } catch (_) {}
    });
    return n;
  };

  /* 供自检与外部使用 */
  Q.isExam = isExamPage;
  Q.mapAnswer = mapAnswer;
  Q.readOptionsOf = (li) => readOptions(li);
  Q.isAnsweredOf = isAnswered;
  Q.blanksOf = (li) => blankInputs(resolveRoot(li));
  Q.fillBlanksOf = fillBlanks;
  Q.findSubmitButton = findSubmitButton;
  Q.looksSubmitted = looksSubmitted;
  Q.detectSubmitFailure = detectSubmitFailure;
})();

/* ===================== src/content/modules/collector.js ===================== */
/* CX Helper · 答案采集：单页采集 + 整门课批量遍历 + 未批改页面待办 */
(() => {
  const CXP = window.CXP;
  if (CXP.__collectorReady) return;
  CXP.__collectorReady = true;

  const C = (CXP.collector = { last: 0, lastCount: 0 });

  const LIST_SELECTORS = '.questionLi, .TiMu, .mark_item, .queDetail, .subject_describe';

  const ANSWER_CHOICE_RE = /正确答案\s*[:：]?\s*([A-Ha-h](?:\s*[,，、]?\s*[A-Ha-h]){0,7}(?![A-Za-z0-9_])|对|错|正确|错误|√|×|true|false)(?![A-Za-z0-9_])/i;
  const ANSWER_TEXT_RE = /正确答案\s*[:：]\s*([^\n]+?)(?=\s*(?:我的答案|答案解析|解析|本题得分|得分|批语|评语|教师评语|学生答案)|$)/;

  const MY_ANSWER_RE = /我的答案\s*[:：]?\s*([A-Ha-h](?:\s*[,，、]?\s*[A-Ha-h]){0,7}(?![A-Za-z0-9_])|对|错|正确|错误|√|×|true|false)(?![A-Za-z0-9_])/i;

  const KEY_BATCH = 'cx_batch';
  const KEY_TODO = 'cx_todo';

  const normalizeAnswer = (raw) => {
    const v = String(raw || '').trim();
    if (!v) return '';
    const letters = v.toUpperCase().replace(/[\s,，、;；]+/g, '');
    if (/^[A-H]{1,8}$/.test(letters)) return letters;
    if (/^(?:正确|对|√|TRUE)$/i.test(v)) return '对';
    if (/^(?:错误|错|×|FALSE)$/i.test(v)) return '错';
    return v;
  };

  const extractBlankAnswer = (raw) => {
    let s = String(raw || '').trim();
    if (!s || s.length > 200) return '';
    // 多空格式：(1) 原子性 (2) 一致性 或 第一空：80 第二空：443 → 原子性|一致性
    const marked = s.split(/(?:第[一二三四五六七八九十\d]+空\s*[:：]?|\(\d+\)\s*|（\d+）\s*)/).map((x) => x.trim()).filter(Boolean);
    if (marked.length > 1) return marked.join('|');
    s = s.replace(/^(?:第[一二三四五六七八九十\d]+空\s*[:：]?|\(\d+\)\s*|（\d+）\s*)/, '').trim();
    return s;
  };

  const inferType = (rawTitle) => {
    if (/多选|不定项/.test(rawTitle)) return '多选';
    if (/判断/.test(rawTitle)) return '判断';
    if (/填空/.test(rawTitle)) return '填空';
    if (/简答|论述/.test(rawTitle)) return '简答';
    return '单选';
  };

  /** 页面唯一键：优先 workId/examId/chapterId，否则 path+search */
  const pageKey = (url) => {
    try {
      const u = new URL(url);
      const keys = ['workId', 'jobid', 'examId', 'chapterId'];
      for (let i = 0; i < keys.length; i++) {
        const v = u.searchParams.get(keys[i]);
        if (v) return keys[i] + ':' + v;
      }
      return u.pathname + u.search;
    } catch (_) {
      return String(url || '');
    }
  };

  /* ---------------- 待办（未批改页面） ---------------- */
  const todo = (C.todo = {
    list: [],
    loaded: false,

    async load() {
      const s = await CXP.store.get(KEY_TODO);
      this.list = Array.isArray(s) ? s : [];
      this.loaded = true;
      return this.list;
    },

    async save() {
      await CXP.store.set(KEY_TODO, this.list.slice(-300));
    },

    async add(url, info) {
      if (!CXP.isChaoxingUrl(url)) return false;
      await this.load();
      const key = pageKey(url);
      if (!key) return false;
      const exist = this.list.find((t) => t.key === key);
      if (exist) {
        exist.tries = (exist.tries || 0) + 1;
        await this.save();
        return false;
      }
      this.list.push({
        key: key,
        url: url,
        title: String((info && info.title) || '').slice(0, 120),
        course: String((info && info.course) || '').slice(0, 60),
        t: Date.now(),
        tries: 1
      });
      await this.save();
      CXP.log('未批改页面已记入待办：' + ((info && info.title) || url).slice(0, 40), 'warn');
      return true;
    },

    async remove(url) {
      await this.load();
      const key = pageKey(url);
      const before = this.list.length;
      this.list = this.list.filter((t) => t.key !== key);
      if (this.list.length !== before) await this.save();
      return before - this.list.length;
    },

    async clear() {
      this.list = [];
      this.loaded = true;
      await this.save();
      CXP.log('待办已清空');
    }
  });

  /* ---------------- 单页抽取 ---------------- */
  const extractFromDoc = (doc, seen, out) => {
    const nodes = CXP.qa(LIST_SELECTORS, doc).filter((el) => !CXP.inPanel(el));

    nodes.forEach((li) => {
      const titleEl = CXP.q('.Zy_TItle, .mark_name, .timu, h3', li);
      const raw = CXP.text(titleEl) || CXP.text(li).slice(0, 300);
      const title = CXP.cleanTitle(raw);
      if (!title || title.length < 4) return;

      const body = CXP.text(li);
      const type = inferType(raw);

      let answer = '';
      const mc = body.match(ANSWER_CHOICE_RE);
      if (mc && type !== '填空' && type !== '简答') {
        answer = normalizeAnswer(mc[1]);
      } else {
        const mt = body.match(ANSWER_TEXT_RE);
        if (mt && mt[1]) {
          const cleaned = extractBlankAnswer(mt[1]);
          answer = (type === '填空' || type === '简答') ? cleaned : normalizeAnswer(cleaned);
        } else if (mc) {
          answer = normalizeAnswer(mc[1]);
        }
      }
      if (!answer) return;

      const key = CXP.norm(title);
      if (seen.has(key)) return;
      seen.add(key);

      const my = body.match(MY_ANSWER_RE);

      out.push({
        q: title,
        answer: answer,
        type: type,
        mine: my ? normalizeAnswer(my[1]) : ''
      });
    });
  };

  C.extract = (rootDoc, opts) => {
    const out = [];
    const seen = new Set();
    const shallow = !!(opts && opts.shallow);
    const walk = (doc, depth) => {
      if (!doc || depth > 3) return;
      extractFromDoc(doc, seen, out);
      if (shallow || out.length) return;
      const frames = CXP.qa('iframe', doc);
      for (let i = 0; i < frames.length; i++) {
        try {
          const childDoc = frames[i].contentDocument;
          if (childDoc && childDoc !== doc) walk(childDoc, depth + 1);
        } catch (_) {}
      }
    };
    walk(rootDoc || document, 0);
    return out;
  };

  const looksLikeWorkPage = () => /workId|doHomeWork|dowork|doWork|exam|jobid/i.test(location.href);

  /**
   * 采集并入库
   * @param {{silent?:boolean, fromBroadcast?:boolean}} [opts] silent=true 时不打「没有答案」的告警（批量模式自己汇总）
   * @returns {Promise<number>} 入库条数
   */
  C.run = async (opts) => {
    const silent = !!(opts && opts.silent);
    const fromBroadcast = !!(opts && opts.fromBroadcast);
    const items = C.extract(document, { shallow: fromBroadcast });

    if (!items.length) {
      if (looksLikeWorkPage()) {
        await todo.add(location.href, { title: document.title, course: CXP.courseName() });
        if (!silent) CXP.log('本页未识别到「正确答案」，跳过（未批改页面已记入待办）', 'warn');
        return 0;
      }
      if (fromBroadcast) {
        if (window.top === window && !CXP.qa('iframe').length && !silent) {
          CXP.log('本页不是作业/测验页，也没有「正确答案」可采', 'warn');
        }
        return 0;
      }
      if (!silent) {
        CXP.log('本页不是作业/测验页，也没有「正确答案」可采', 'warn');
        CXP.log('本页未识别到「正确答案」，跳过（未批改页面已记入待办）', 'warn');
      }
      return 0;
    }

    const course = CXP.courseName();
    let changed = 0;
    let conflicted = 0;

    for (let i = 0; i < items.length; i++) {
      const r = await CXP.bank.record(items[i].q, items[i].answer, items[i].type, course, { force: true, source: 'collect', deferPersist: true });
      if (r === 'updated') conflicted++;
      changed++;
    }
    if (changed) await CXP.bank.persist();

    await todo.remove(location.href);

    C.last = Date.now();
    C.lastCount = items.length;

    const wrong = items.filter((it) => it.mine && it.mine !== it.answer).length;
    CXP.log('采集完成：入库 ' + changed + ' 条' + (course ? '（课程：' + course + '）' : '') +
      '，题库共 ' + CXP.bank.items.length + ' 条 · 待办 ' + todo.list.length);
    if (wrong) CXP.log('其中 ' + wrong + ' 题你原来答错，已按正确答案覆盖', 'warn');
    if (conflicted) CXP.log('有 ' + conflicted + ' 条与题库旧答案不一致（已按正确答案强制覆盖）', 'warn');
    return changed;
  };

  /* ---------------- 批量遍历 ---------------- */
  const batch = (C.batch = {
    KEY: KEY_BATCH,

    async state() {
      const s = await CXP.store.get(KEY_BATCH);
      return s && Array.isArray(s.urls) && s.urls.length ? s : null;
    },

    async save(s) {
      await CXP.store.set(KEY_BATCH, s);
    },

    async clear() {
      await CXP.store.set(KEY_BATCH, null);
    },

    /** 列表页上收集回看/作业/考试链接 */
    listTargets() {
      const sel = 'a[href*="doHomeWork"], a[href*="workId="], a[href*="doWork"], a[href*="exam/test"], a[href*="studentExam"], a[href*="exam-ans"]';
      const seen = new Set();
      const out = [];

      CXP.qa(sel).forEach((a) => {
        const href = a.href || '';
        if (!CXP.isChaoxingUrl(href)) return;
        if (seen.has(href)) return;
        seen.add(href);
        out.push(href);
      });

      return out.slice(0, Number(CXP.cfg.collector.batchMaxPages) || 60);
    },

    samePage(url) {
      try {
        const a = new URL(location.href);
        const b = new URL(url);
        const keys = ['workId', 'jobid', 'examId', 'chapterId'];
        for (let i = 0; i < keys.length; i++) {
          const va = a.searchParams.get(keys[i]);
          const vb = b.searchParams.get(keys[i]);
          if (va && vb) return va === vb;
        }
        return a.pathname === b.pathname;
      } catch (_) {
        return false;
      }
    },

    async start() {
      const urls = this.listTargets();
      if (!urls.length) {
        CXP.log('本页没有可采集的作业/测验链接，请先在「作业 / 考试列表」页点批量采集', 'warn');
        return 0;
      }

      await todo.load();
      await this.save({
        urls: urls,
        i: 0,
        added: 0,
        empty: 0,
        listUrl: location.href,
        startedAt: Date.now()
      });

      CXP.log('批量采集启动：' + urls.length + ' 个页面，进入第 1 个');
      CXP.toTop({ type: 'status', key: 'batch', value: { total: urls.length, i: 0, added: 0, todo: todo.list.length } });

      await CXP.sleep(500);
      location.href = urls[0];
      return urls.length;
    },

    /** 用待办列表重建队列，重跑那些没批改的页面 */
    async retryTodo() {
      await todo.load();
      if (!todo.list.length) {
        CXP.log('待办里没有页面', 'warn');
        return 0;
      }
      const urls = todo.list.map((t) => t.url).filter(CXP.isChaoxingUrl).slice(0, Number(CXP.cfg.collector.batchMaxPages) || 60);
      if (!urls.length) {
        CXP.log('待办里没有有效的学习通链接', 'warn');
        return 0;
      }
      await this.save({
        urls: urls,
        i: 0,
        added: 0,
        empty: 0,
        listUrl: location.href,
        fromTodo: true,
        startedAt: Date.now()
      });
      CXP.log('重跑待办：' + urls.length + ' 页（成功采到的会自动移出待办）');
      CXP.toTop({ type: 'status', key: 'batch', value: { total: urls.length, i: 0, added: 0, todo: todo.list.length } });
      await CXP.sleep(400);
      location.href = urls[0];
      return urls.length;
    },

    /** 每次页面加载后调用：命中队列就采集并跳下一个 */
    async resume() {
      if (window.top !== window) return;

      const st = await this.state();
      if (!st) return;

      await todo.load();

      if (st.i >= st.urls.length) { await this.finish(st); return; }

      const target = st.urls[st.i];
      if (!CXP.isChaoxingUrl(target)) {
        CXP.log('批量采集队列包含无效链接，已自动中止', 'error');
        await this.clear();
        return;
      }
      if (!this.samePage(target)) {
        if (CXP.cooldown('batch-idle', 60000)) {
          CXP.log('批量采集待续：当前页不在队列里，回到列表页重开或手动打开下一个回看页', 'warn');
        }
        return;
      }

      CXP.log('批量采集 ' + (st.i + 1) + '/' + st.urls.length + '：解析本页答案');
      CXP.toTop({ type: 'status', key: 'batch', value: { total: st.urls.length, i: st.i, added: st.added, todo: todo.list.length } });

      await CXP.sleep(1800);
      await CXP.waitFor(() => CXP.q('.questionLi, .TiMu'), { timeout: 8000 });

      let n = 0;
      try { n = await C.run({ silent: true }); } catch (e) { CXP.log('本页采集异常：' + (e && e.message), 'error'); }

      st.i += 1;
      st.added += n || 0;
      if (!n) st.empty += 1;
      await this.save(st);

      CXP.toTop({ type: 'status', key: 'batch', value: { total: st.urls.length, i: st.i, added: st.added, todo: todo.list.length } });

      if (st.i < st.urls.length) {
        const nextUrl = st.urls[st.i];
        if (!CXP.isChaoxingUrl(nextUrl)) {
          CXP.log('下一条队列链接无效，已停止批量采集', 'error');
          await this.clear();
          return;
        }
        await CXP.sleep(700);
        location.href = nextUrl;
      } else {
        await this.finish(st);
      }
    },

    async finish(st) {
      await this.clear();
      await todo.load();
      CXP.log('批量采集完成：' + st.urls.length + ' 页，入库 ' + st.added + ' 题，未批改 ' + st.empty + ' 页（已进待办 ' + todo.list.length + ' 个）');
      CXP.toTop({ type: 'status', key: 'batch', value: null });

      if (st.fromTodo) {
        CXP.log('待办重跑结束，剩余待办 ' + todo.list.length + ' 个', 'info');
        return;
      }
      if (st.listUrl && CXP.isChaoxingUrl(st.listUrl) && location.href !== st.listUrl) {
        await CXP.sleep(700);
        location.href = st.listUrl;
      }
    },

    async stop() {
      await this.clear();
      CXP.log('批量采集已停止（已入库的题目与待办都保留）', 'warn');
      CXP.toTop({ type: 'status', key: 'batch', value: null });
    }
  });
})();


/* ===================== src/content/modules/nav.js ===================== */
/* CX Helper · 章节导航：一次性请求 → 幂等重试状态机（点空会自愈，不会永久卡住） */
(() => {
  const CXP = window.CXP;
  if (CXP.__navReady) return;
  CXP.__navReady = true;

  const WINDOW_MS = 3600 * 1000;

  const N = (CXP.nav = {
    pending: null,     // { reason, attempts, nextAt }
    running: false,
    gaveUpAt: 0,       // 放弃时间：短时间内别再来一轮
    lastSwitchAt: 0,   // 上次成功切章时间（配合 nav.delayMs 控制最小间隔）
    history: [],       // 最近一小时的切换时间戳
    count: 0,
    startedAt: Date.now()   // 进入页面的时间：任务点完成判定要等几秒再动手
  });

  const NEXT_SELECTORS = [
    '#prevNextFocusNext',
    '.prev_next a.next',
    '.prev_next .next',
    'a.nextChapter',
    '.nextChapter',
    '#nextChapter',
    '.studyPrevNext .next',
    '.orientationright .next',
    '#nextBtn',
    '.next_btn',
    '.nextBtn'
  ];

  const NEXT_TEXT = /^(下一节|下一章|下一个|下一讲|下一课|下一关|下一单元|下一任务点|下一节内容)$/;

  /* 视频结束常弹的遮罩：只认弹窗容器内的按钮，避免误点页面上的业务按钮 */
  const MODAL = '[class*="layer"],[class*="pop"],[class*="dialog"],[class*="mask"],[class*="confirm"],[class*="tips"],[class*="tip"],[id*="pop"],[id*="confirm"],[id*="dialog"]';
  const DISMISS_TEXT = /^(我知道了|知道了|继续学习|继续观看|确定|确认|关闭|跳过)$/;

  const MAX_RETRIES = () => Math.max(1, Number(CXP.cfg && CXP.cfg.nav.maxRetries) || 4);
  const RETRY_DELAY = () => Math.max(2000, Number(CXP.cfg && CXP.cfg.nav.retryDelayMs) || 5000);
  const MAX_PER_HOUR = () => Math.max(5, Number(CXP.cfg && CXP.cfg.nav.maxPerHour) || 60);

  const pruneHistory = () => {
    const now = Date.now();
    N.history = N.history.filter((t) => now - t < WINDOW_MS);
    N.count = N.history.length;
  };

  const textTargets = () => CXP.qa('a, button, div, span, li, input[type=button]')
    .filter((el) => !CXP.inPanel(el) && CXP.isVisible(el) && el.children.length <= 2);

  /* ---------------- 找入口 ---------------- */
  N.findNext = () => {
    for (let i = 0; i < NEXT_SELECTORS.length; i++) {
      const list = CXP.qa(NEXT_SELECTORS[i]);
      for (let j = 0; j < list.length; j++) {
        if (!CXP.inPanel(list[j]) && CXP.isVisible(list[j])) return list[j];
      }
    }

    const byText = textTargets().filter((el) => NEXT_TEXT.test(CXP.btnText(el)));
    if (byText.length) return byText[0];

    return N.nextFromCatalog();
  };

  /** 目录兜底：按文档顺序找当前激活节点之后的下一个可点节点（支持跨章组与 mooc2 onclick 节点） */
  N.nextFromCatalog = () => {
    const active = CXP.q('.posCatalog_select .posCatalog_active') ||
      CXP.q('.posCatalog_active') ||
      CXP.q('.catalog_points_blue') ||
      CXP.q('.posCatalog_select.active');
    if (!active) return null;

    const activeRow = active.closest('.posCatalog_select, .catalog_sbar, .cells, .ncells, li') || active;
    const allRows = CXP.qa('.posCatalog_select, .catalog_sbar, .cells, .ncells').filter((el) => !CXP.inPanel(el));
    const idx = allRows.indexOf(activeRow);

    if (idx >= 0) {
      for (let i = idx + 1; i < allRows.length; i++) {
        const row = allRows[i];
        if (!CXP.isVisible(row)) continue;
        const clickable = row.querySelector('a[href], .posCatalog_name, [onclick]');
        if (clickable && CXP.isVisible(clickable)) return clickable;
        return row;
      }
    }

    let item = activeRow;
    for (let step = 0; step < 30 && item; step++) {
      item = item.nextElementSibling;
      if (!item || !CXP.isVisible(item)) continue;
      const link = item.querySelector('a[href], .posCatalog_name, [onclick]');
      if (link && CXP.isVisible(link)) return link;
    }
    return null;
  };

  /* ---------------- 遮罩清理 ---------------- */
  N.clearBlockers = () => {
    const cands = CXP.qa('a, button, span, div, input[type=button]').filter((el) => {
      if (CXP.inPanel(el)) return false;
      if (!CXP.isVisible(el)) return false;
      if (!DISMISS_TEXT.test(CXP.btnText(el))) return false;
      return !!el.closest(MODAL);
    });
    if (!cands.length) return 0;
    try {
      cands[cands.length - 1].click();
      CXP.log('关闭了拦截点击的弹窗');
    } catch (_) {}
    return cands.length;
  };

  /* ---------------- 页面状态快照：判断"点到了没" ---------------- */
  const snapshot = () => {
    const active = CXP.q('.posCatalog_active') || CXP.q('.catalog_points_blue');
    const title = CXP.q('#curChapterName, .chapterName, .curChapter, .chapter_title');
    const frame = CXP.q('iframe#iframe, iframe[src*="knowledge/cards"]');
    const video = CXP.video && CXP.video.el;
    return [
      location.href,
      CXP.text(active),
      CXP.text(title),
      (frame && CXP.attr(frame, 'src')) || '',
      (video && (video.currentSrc || video.src)) || ''
    ].join('|');
  };

  const waitChanged = async (before, timeoutMs) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await CXP.sleep(400);
      if (snapshot() !== before) return true;
    }
    return false;
  };

  /* ---------------- 对外接口 ---------------- */
  /** 幂等登记：视频结束、面板按钮、重试都走这里；重复调用不会叠加 */
  N.request = (reason, opts) => {
    if (!CXP.cfg || !CXP.cfg.enabled || !CXP.cfg.nav.autoNext) return false;
    if (N.pending) return false;

    // 视频触发的切章必须来自任务点视频（非任务点播放器播完不算）
    if (reason === 'video-ended' && opts && opts.task === false) {
      CXP.log('非任务点视频结束，不切章');
      return false;
    }

    // 自动触发只认章节学习页；面板手动触发不受限
    if (reason === 'video-ended' && CXP.pageKind && CXP.pageKind() !== 'study') {
      CXP.log('当前不是章节学习页（' + CXP.kindName(CXP.pageKind()) + '），忽略自动切章', 'warn');
      return false;
    }

    if (Date.now() - N.gaveUpAt < 5 * 60 * 1000) {
      CXP.log('自动下一节刚刚连续失败，5 分钟内不再自动尝试');
      return false;
    }
    const delay = Math.max(0, Number(CXP.cfg && CXP.cfg.nav && CXP.cfg.nav.delayMs) || 0);
    const now = Date.now();
    const nextAt = N.lastSwitchAt ? Math.max(now, N.lastSwitchAt + delay) : now;
    N.pending = { reason: reason || '', attempts: 0, nextAt: nextAt };
    return true;
  };

  N.clear = () => { N.pending = null; };

  N.state = () => (N.pending ? { attempts: N.pending.attempts, max: MAX_RETRIES() } : null);

  /** 尝试一次；返回是否真的切走了 */
  N.attempt = async (reason, attemptIndex) => {
    if (attemptIndex > 0) N.clearBlockers();

    let el = N.findNext();
    if (!el && attemptIndex > 0) {
      // 目录可能被折叠：点一下当前章节标题再找
      const head = CXP.q('.posCatalog_active, .catalog_points_blue');
      const toggle = head && (head.closest('.posCatalog_select') || head).querySelector('.icon, .arrow, i');
      if (toggle) {
        try { toggle.click(); await CXP.sleep(600); } catch (_) {}
        el = N.findNext();
      }
    }
    if (!el) {
      CXP.log('第 ' + (attemptIndex + 1) + ' 次尝试：没找到「下一节」入口', 'warn');
      return false;
    }

    const before = snapshot();
    CXP.log('自动切换下一节（' + (reason || '触发') + '，第 ' + (attemptIndex + 1) + ' 次）');

    // 不做 scrollIntoView：它会把页面滚到"下一节"按钮处，看起来就是界面乱跳。
    // DOM 元素的 click() 不要求可见，直接点即可。
    try { el.click(); } catch (_) {}

    const changed = await waitChanged(before, 4500);
    if (changed) {
      const ts = Date.now();
      N.history.push(ts);
      N.lastSwitchAt = ts;
    } else {
      CXP.log('点击后页面没有变化：可能是 iframe、章节锁定或有弹窗拦着', 'warn');
    }
    return changed;
  };

  /** 每 2s 由 boot 调用：有 pending 且到点就尝试，失败按间隔重试 */
  /* ---------------- 任务点完成即切下一节（覆盖视频/文档/PPT/测验所有类型）----------------
     原先只有"视频播完"一个触发源，PPT 与文档类任务点永远推不动。 */
  const DONE_MARK = '任务点已完成';
  const UNDONE_MARK = /任务点未完成|未完成任务点/;

  N.doneFiredFor = '';

  const blockIsDone = (b) => {
    if (!b) return false;
    if (b.classList && b.classList.contains('ans-job-finished')) return true;
    if (CXP.q('.ans-job-finished, [aria-label*="任务点已完成"], [title*="任务点已完成"]', b)) return true;
    const text = CXP.text(b);
    return text.indexOf(DONE_MARK) >= 0 && !UNDONE_MARK.test(text);
  };

  N.allTasksDone = () => {
    const blocks = CXP.qa('.ans-attach-ct, .ans-job').filter((el) => !CXP.inPanel(el));
    if (blocks.length) {
      const taskBlocks = blocks.filter((b) =>
        (b.classList && b.classList.contains('ans-job-finished')) ||
        !!CXP.q('.ans-job-icon, .ans-job-finished, [aria-label*="任务点"], [title*="任务点"]', b) ||
        /任务点/.test(CXP.text(b))
      );
      const target = taskBlocks.length ? taskBlocks : blocks;
      return target.every(blockIsDone);
    }
    // 没有任务点容器时，退化看页面文案（单任务点章节常见；含"未完成"则不判完成）
    const bodyText = CXP.text(document.body);
    return bodyText.indexOf(DONE_MARK) >= 0 && !UNDONE_MARK.test(bodyText);
  };

  N.watchDone = () => {
    if (!CXP.cfg || !CXP.cfg.enabled || !CXP.cfg.nav.autoNext) return;
    if (CXP.pageKind && CXP.pageKind() !== 'study') return;
    if (!N.allTasksDone()) {
      N.doneFiredFor = '';
      return;
    }

    const key = snapshot();
    if (N.doneFiredFor === key) return;
    if (Date.now() - N.startedAt < 4000) return;   // 刚进页面先等 4 秒，避免瞬间连跳

    N.doneFiredFor = key;
    CXP.log('本页任务点已全部完成，准备切下一节');
    if (window.top === window) {
      N.goNext('task-done', { task: true });
    } else {
      // knowledge/cards 子 iframe 里没有切章按钮，必须上报给顶层学习页执行
      CXP.toTop({ type: 'cmd', cmd: 'next', reason: 'task-done', task: true });
    }
  };

  N.tick = async () => {
    const p = N.pending;
    if (!p || N.running) return;
    if (Date.now() < p.nextAt) return;

    if (!CXP.cfg || !CXP.cfg.enabled || !CXP.cfg.nav.autoNext) { N.pending = null; return; }

    pruneHistory();
    if (N.history.length >= MAX_PER_HOUR()) {
      CXP.log('最近一小时已自动切换 ' + N.history.length + ' 次，暂停自动跳转', 'warn');
      N.pending = null;
      N.gaveUpAt = Date.now();
      return;
    }

    N.running = true;
    try {
      const ok = await N.attempt(p.reason, p.attempts);
      if (ok) {
        N.pending = null;
        N.gaveUpAt = 0;
        CXP.log('已切换到下一节');
        return;
      }

      p.attempts += 1;
      if (p.attempts >= MAX_RETRIES()) {
        CXP.log('自动下一节连续失败 ' + p.attempts + ' 次，暂时放弃；可手动切换或点面板按钮', 'warn');
        N.pending = null;
        N.gaveUpAt = Date.now();
        return;
      }

      p.nextAt = Date.now() + RETRY_DELAY();
      CXP.log(Math.round(RETRY_DELAY() / 1000) + ' 秒后重试（' + p.attempts + '/' + MAX_RETRIES() + '）', 'warn');
    } finally {
      N.running = false;
    }
  };

  /** 兼容旧调用点：登记并立刻跑一次 */
  N.goNext = (reason, opts) => {
    const added = N.request(reason, opts);
    const p = N.tick();
    if (p && typeof p.catch === 'function') p.catch(() => {});
    return added;
  };
})();

/* ===================== src/content/modules/reader.js ===================== */
/* CX Helper · 文档/PPT 任务点：自动翻页、滚动与结构扫描
   原先按 URL 关键字（pdf/ppt/doc）判断，学习通的课件却是
   pan-yz.chaoxing.com/m-screen/v2/file_<id>，永远匹配不上，模块形同虚设。
   现在改为按"页面里有没有文档播放器"判断，并提供 scan() 输出真实结构。 */
(() => {
  const CXP = window.CXP;
  if (CXP.__readerReady) return;
  CXP.__readerReady = true;

  const DOC_IFRAME = /pan-yz|m-screen|office|pdf|ppt|document|viewer|ananas\/modules\/pdf/i;
  const DOC_ROOTS = '.docArea, #docContainer, .docBox, .txtBox';
  const PAGING_TEXT = /^(?:下一页|下一张|下页|下张|next(?: page| slide)?)[\s>›»→]*$/i;

  const R = (CXP.reader = { atBottom: false, lastScan: [], scanning: false });
  CXP.doc = R;

  const isStudy = () => (CXP.pageKind ? CXP.pageKind() === 'study' : false);

  /** 文档/PPT 查看器自身所在的 frame。
      内容脚本就跑在这个 iframe 内部，所以它的 DOM 是能直接操作的——
      之前用 isAuxFrame 把它整块屏蔽，等于把唯一能驱动 PPT 的地方关掉了。 */
  const isDocFrame = () => {
    try {
      const host = location.host || '';
      const path = location.pathname || '';
      return /pan-yz|m-screen/i.test(host) ||
        /m-screen|ananas\/modules\/(?:pdf|ppt|doc|document|office)/i.test(path);
    } catch (_) {
      return false;
    }
  };

  const docFrames = () => CXP.qa('iframe').filter((frame) => {
    const src = String(frame.getAttribute('src') || '');
    return !!src && DOC_IFRAME.test(src);
  });

  const isScrollable = (el) => {
    try {
      if (!el || !el.clientHeight) return false;
      if (el.scrollHeight - el.clientHeight < 80) return false;
      const oy = getComputedStyle(el).overflowY;
      return oy === 'auto' || oy === 'scroll';
    } catch (_) {
      return false;
    }
  };

  const readerRoots = (inViewer, frames) => {
    const roots = new Set(CXP.qa(DOC_ROOTS));
    if (inViewer && document.body) roots.add(document.body);
    frames.forEach((frame) => {
      const host = frame.closest('.ans-attach-ct, .ans-job');
      if (host) roots.add(host);
    });
    return roots;
  };

  const scrollables = (roots, inViewer) => {
    const candidates = new Set();
    roots.forEach((root) => {
      candidates.add(root);
      CXP.qa('div, section, article, main', root).forEach((el) => candidates.add(el));
    });
    const boxes = Array.from(candidates).filter(isScrollable);
    const page = document.scrollingElement;
    if (inViewer && page && page.scrollHeight - page.clientHeight >= 80 && !boxes.includes(page)) {
      boxes.push(page);
    }
    return boxes;
  };

  const pageLabel = (el) => {
    const label = [CXP.attr(el, 'aria-label'), CXP.attr(el, 'title')].find((text) => PAGING_TEXT.test(text.trim()));
    if (label) return label;
    const text = CXP.text(el);
    return PAGING_TEXT.test(text) ? text : '';
  };

  /** 翻页只使用文档区域内可用的分页按钮，避免触发切章或播放。 */
  const pagingButtons = (roots) => {
    const candidates = new Set();
    roots.forEach((root) => {
      CXP.qa('a, button, [role=button], [onclick]', root).forEach((el) => candidates.add(el));
    });
    return Array.from(candidates).filter((el) => !CXP.inPanel(el) && !el.disabled &&
      CXP.attr(el, 'aria-disabled') !== 'true' && pageLabel(el) && CXP.isVisible(el));
  };

  const describe = (el) => {
    if (!el || !el.tagName) return '?';
    const cls = typeof el.className === 'string' && el.className.trim()
      ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.')
      : '';
    return el.tagName.toLowerCase() + cls;
  };

  R.tick = () => {
    if (!CXP.cfg || !CXP.cfg.enabled) return;
    if (!CXP.cfg.reader || !CXP.cfg.reader.autoScroll) return;
    const inViewer = isDocFrame();
    if (!inViewer && !isStudy()) return;
    const roots = readerRoots(inViewer, inViewer ? [] : docFrames());
    if (!roots.size) return;

    const boxes = scrollables(roots, inViewer);
    const box = boxes.find((b) => b.scrollTop < (b.scrollHeight - b.clientHeight) - 4);
    if (box) {
      const max = box.scrollHeight - box.clientHeight;
      const step = Number(CXP.cfg.reader.scrollStep);
      box.scrollTop = Math.min(max, box.scrollTop + (Number.isFinite(step) && step > 0 ? step : 240));
      R.atBottom = false;
      return;
    }
    // 没有可滚容器（或已滚到底）→ 进入翻页分支
    R.atBottom = true;
    const next = pagingButtons(roots)[0];
    if (next) {
      if (CXP.cooldown('doc-turn', 2500)) {
        next.click();
        CXP.log('文档任务点：点击「' + pageLabel(next).slice(0, 12) + '」翻页');
      }
      return;
    }

    // 找不到可用按钮才发送一个按键，避免查看器同时处理两种翻页键。
    if (inViewer && CXP.cooldown('doc-turn', 4000)) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', keyCode: 39, bubbles: true }));
      document.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight', keyCode: 39, bubbles: true }));
      CXP.log('文档任务点：发送 → 翻页');
    }
  };

  /* ---------------- 结构扫描：把真实 DOM 打出来，便于对症 ---------------- */
  R.scan = () => {
    const lines = [];
    lines.push('页面：' + (CXP.pageKind ? CXP.pageKind() : '?') +
      (isDocFrame() ? '（文档查看器 frame）' : '（外层页面）') +
      ' · ' + location.href.replace(/^https?:\/\//, '').slice(0, 90));

    const frames = docFrames();
    if (frames.length) {
      frames.forEach((f) => {
        const src = String(f.getAttribute('src') || '');
        let sameOrigin = false;
        try { sameOrigin = !!f.contentDocument; } catch (_) {}
        lines.push('iframe：' + src.replace(/^https?:\/\//, '').slice(0, 80) +
          '（' + (sameOrigin ? '同源，可直接操作' : '跨域，只能外层驱动') + '）');
      });
    } else {
      lines.push('iframe：无');
    }

    const inViewer = isDocFrame();
    const roots = readerRoots(inViewer, frames);
    const boxes = scrollables(roots, inViewer);
    lines.push('可滚容器：' + (boxes.length
      ? boxes.slice(0, 3).map((b) => describe(b) + ' ' + Math.round(b.scrollTop) + '/' +
        Math.round(b.scrollHeight - b.clientHeight)).join(' | ')
      : '无'));

    const tasks = CXP.qa('.ans-attach-ct, .ans-job');
    if (tasks.length) {
      const done = tasks.filter((t) => CXP.text(t).indexOf('任务点已完成') >= 0).length;
      lines.push('任务点块：' + tasks.length + ' 个，其中已完成 ' + done + ' 个');
    } else {
      lines.push('任务点块：未匹配 .ans-attach-ct/.ans-job（页面文案含「任务点已完成」：' +
        (CXP.text(document.body).indexOf('任务点已完成') >= 0 ? '是' : '否') + '）');
    }

    const btns = pagingButtons(roots);
    lines.push('翻页按钮：' + (btns.length
      ? btns.slice(0, 5).map((b) => '「' + pageLabel(b).slice(0, 12) + '」' + describe(b)).join(' ')
      : '无'));

    R.lastScan = lines;
    lines.forEach((l) => CXP.log('[扫描] ' + l));
    return lines;
  };

  R.isDocFrame = isDocFrame;
  R.isStudy = isStudy;
})();

/* ===================== src/content/ui/panel.js ===================== */
/* CX Helper · 悬浮面板（仅顶层窗口；子 frame 通过 postMessage 上报日志与状态） */
(() => {
  const CXP = window.CXP;
  if (CXP.__panelReady) return;
  CXP.__panelReady = true;
  if (window.top !== window) return;

  const P = (CXP.panel = {
    root: null,
    logEl: null,
    statusEl: null,
    remote: { video: null, exam: null, batch: null },
    lines: [],
    pendingLogs: [],
    reviewCursor: 0,
    marked: false,
    reviewSig: ''
  });

  const mk = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  };

  const CHIPS = [
    { key: 'video.autoPlay', label: '自动播放' },
    { key: 'video.muted', label: '静音' },
    { key: 'video.quizAuto', label: '弹窗题' },
    { key: 'nav.autoNext', label: '下一节' },
    { key: 'quiz.autoAnswer', label: '自动答题' }
  ];

  const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  const setPath = (obj, path, val) => {
    const ks = path.split('.');
    const last = ks.pop();
    const t = ks.reduce((o, k) => (o[k] = o[k] || {}), obj);
    t[last] = val;
  };

  const ALLOWED_STATUS_KEYS = new Set(['video', 'exam', 'batch']);
  let statusTimer = 0;
  let resizing = null;

  /* ---------------- 尺寸：拖边框/边角改大小 ---------------- */
  const SIZE_MIN = { w: 240, h: 160 };
  const SIZE_MAX = { w: 760, h: 900 };
  const RESIZE_DIRS = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

  const clampW = (w) => {
    const vw = window.innerWidth || 1280;
    return Math.max(SIZE_MIN.w, Math.min(Math.min(SIZE_MAX.w, vw - 12), Math.round(Number(w) || 0)));
  };
  const clampH = (h) => {
    const vh = window.innerHeight || 800;
    return Math.max(SIZE_MIN.h, Math.min(Math.min(SIZE_MAX.h, vh - 12), Math.round(Number(h) || 0)));
  };
  const clampSize = (w, h) => ({ w: clampW(w), h: clampH(h) });

  const readSize = () => {
    const p = (CXP.cfg && CXP.cfg.panel) || {};
    const w = Number(p.width) || 0;
    const h = Number(p.height) || 0;
    return { w: w > 0 ? w : 0, h: h > 0 ? h : 0 };
  };

  const applySize = () => {
    if (!P.root) return;
    const cur = readSize();
    P.root.style.width = cur.w > 0 ? clampW(cur.w) + 'px' : '';
    if (cur.h > 0) {
      P.root.style.height = clampH(cur.h) + 'px';
      P.root.classList.add('cxp-sized');
    } else {
      P.root.style.height = '';
      P.root.classList.remove('cxp-sized');
    }
  };

  const persistSize = (w, h) => {
    if (!CXP.cfg) return;
    CXP.cfg.panel = CXP.cfg.panel || {};
    const next = { w: Math.round(w), h: Math.round(h) };
    const cur = readSize();
    if (cur.w === next.w && cur.h === next.h) return;
    CXP.cfg.panel.width = next.w;
    CXP.cfg.panel.height = next.h;
    CXP.saveCfg();
  };

  const resetSize = () => {
    if (!CXP.cfg) return;
    CXP.cfg.panel = CXP.cfg.panel || {};
    const had = Number(CXP.cfg.panel.width) > 0 || Number(CXP.cfg.panel.height) > 0;
    CXP.cfg.panel.width = 0;
    CXP.cfg.panel.height = 0;
    applySize();
    if (had) {
      CXP.log('面板尺寸已恢复默认');
      CXP.saveCfg();
    }
  };

  const stopPanelTimers = () => {
    if (statusTimer) { clearInterval(statusTimer); statusTimer = 0; }
  };

  P.push = (line) => {
    if (!line || typeof line !== 'object' || line.msg == null || !P.logEl) return;
    const level = line.level === 'warn' || line.level === 'error' ? line.level : 'info';
    const ts = Number.isFinite(Number(line.t)) ? Number(line.t) : Date.now();
    const safeLine = { t: ts, level, msg: String(line.msg) };

    /* 拖动/缩放期间不插 DOM（会打断手势），先攒着，松手再补写 */
    if (P.root && P.root.classList.contains('cxp-dragging')) {
      P.pendingLogs.push(safeLine);
      if (P.pendingLogs.length > 60) P.pendingLogs.shift();
      return;
    }

    P.lines.push(safeLine);
    if (P.lines.length > 120) P.lines.shift();

    const row = mk('div', level === 'warn' ? 'warn' : level === 'error' ? 'error' : '');
    const time = new Date(ts).toTimeString().slice(0, 8);
    row.innerHTML = '<span class="time">' + time + '</span>' + safeLine.msg
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    P.logEl.appendChild(row);
    while (P.logEl.children.length > 60) P.logEl.removeChild(P.logEl.firstChild);
    P.logEl.scrollTop = P.logEl.scrollHeight;
  };

  P.setStatus = (key, value) => {
    if (!ALLOWED_STATUS_KEYS.has(key)) return;
    P.remote[key] = value;
  };

  const renderChips = () => {
    const box = P.root.querySelector('.cxp-chips');
    box.innerHTML = '';
    CHIPS.forEach((c) => {
      const chip = mk('span', 'cxp-chip' + (getPath(CXP.cfg, c.key) ? ' on' : ''), c.label);
      chip.addEventListener('click', async () => {
        const next = !getPath(CXP.cfg, c.key);
        setPath(CXP.cfg, c.key, next);
        chip.classList.toggle('on', next);
        await CXP.saveCfg();
      });
      box.appendChild(chip);
    });
  };

  /* ---------------- 考试复核清单 ---------------- */
  const reviewSignature = (ex) => {
    if (!ex || !ex.total) return 'none';
    const ids = (ex.pending || []).map((p) => p.i).join(',');
    return ex.answered + '/' + ex.total + '|' + ids + '|' + P.reviewCursor + '|' + (P.marked ? 1 : 0);
  };

  const renderReview = () => {
    if (!P.root) return;
    const box = P.root.querySelector('#cxp-review');
    if (!box) return;

    const ex = P.remote.exam;
    if (!ex || !ex.total) {
      box.style.display = 'none';
      box.innerHTML = '';
      P.reviewSig = 'none';
      return;
    }

    const sig = reviewSignature(ex);
    if (sig === P.reviewSig) { box.style.display = ''; return; }
    P.reviewSig = sig;

    box.style.display = '';
    const pending = ex.pending || [];
    box.innerHTML = '';

    const head = mk('div', 'cxp-review-head');
    const title = mk('span', 'cxp-review-title');
    title.textContent = '考试复核 · 已答 ' + ex.answered + '/' + ex.total +
      (pending.length ? ' · 未答 ' + pending.length : ' · 全部已答');
    head.appendChild(title);

    if (pending.length) {
      const tools = mk('span', 'cxp-review-tools');

      const nextBtn = mk('button', 'mini');
      const cursor = P.reviewCursor % pending.length;
      nextBtn.textContent = '依次 ' + (cursor + 1) + '/' + pending.length;
      nextBtn.title = '依次跳到下一个未答题目';
      nextBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const p = pending[P.reviewCursor % pending.length];
        P.reviewCursor = (P.reviewCursor + 1) % pending.length;
        CXP.broadcast({ type: 'cmd', cmd: 'scroll', idx: p.i });
        renderReview();
      });

      const markBtn = mk('button', 'mini' + (P.marked ? ' on' : ''));
      markBtn.textContent = P.marked ? '取消标黄' : '全部标黄';
      markBtn.title = '一次性把所有未答题目标黄，扫一眼就知道哪还空着';
      markBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        P.marked = !P.marked;
        if (P.marked) CXP.broadcast({ type: 'cmd', cmd: 'mark', idx: pending.map((p) => p.i) });
        else CXP.broadcast({ type: 'cmd', cmd: 'unmark' });
        renderReview();
      });

      tools.appendChild(nextBtn);
      tools.appendChild(markBtn);
      head.appendChild(tools);
    }

    box.appendChild(head);

    pending.slice(0, 6).forEach((p) => {
      const row = mk('div', 'cxp-review-item');
      row.textContent = '[' + p.i + '] ' + p.title;
      row.title = '点击定位到该题';
      row.addEventListener('click', () => {
        CXP.broadcast({ type: 'cmd', cmd: 'scroll', idx: p.i });
      });
      box.appendChild(row);
    });

    if (pending.length > 6) {
      box.appendChild(mk('div', 'cxp-review-more', '还有 ' + (pending.length - 6) + ' 题未答…'));
    }
  };

  /* ---------------- 扩展上下文失效提示 ---------------- */
  const STALE_ID = 'cxp-stale';

  const showStale = (reason) => {
    if (!P.root) return;
    let box = P.root.querySelector('#' + STALE_ID);
    if (!box) {
      box = mk('div', 'cxp-stale');
      box.id = STALE_ID;
      const text = mk('span', 'cxp-stale-text');
      const btn = mk('button', 'cxp-stale-btn', '刷新页面');
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        location.reload();
      });
      box.appendChild(text);
      box.appendChild(btn);
      const body = P.root.querySelector('.cxp-body');
      body.insertBefore(box, P.statusEl);
    }
    const text = box.querySelector('.cxp-stale-text');
    if (text) text.textContent = reason + '；点右侧刷新后即可正常使用';
    box.style.display = '';
    P.staleShown = true;
  };

  const hideStale = () => {
    if (!P.root) return;
    const box = P.root.querySelector('#' + STALE_ID);
    if (box) box.style.display = 'none';
    P.staleShown = false;
  };

  /* ---------------- 打开设置页：统一走后台扩展消息（不再暴露 popup 到 web_accessible_resources） ---------------- */
  const openSettings = () => {
    CXP.log('正在打开设置页…');
    if (!CXP.hasExt) {
      CXP.log('当前为 userscript 模式，设置页仅在浏览器扩展模式下可用', 'warn');
      return;
    }

    CXP.send({ type: 'cx_open_options' }).then((res) => {
      if (res && res.ok) {
        CXP.log('设置页已打开');
        return;
      }
      const fresh = CXP.ensureFresh();
      if (fresh.stale) {
        showStale(fresh.reason);
        stopPanelTimers();
      }
      CXP.log('设置页打不开。请先按 F5 刷新页面，或右键扩展图标 →「选项」打开设置页', 'error');
    }).catch(() => {
      CXP.log('设置页打开失败，请右键扩展图标 →「选项」', 'error');
    });
  };

  const refreshStatus = () => {
    if (!P.statusEl) return;
    /* 拖动/缩放期间不刷新状态与复核清单：改 DOM 会打断手势 */
    if (P.root && P.root.classList.contains('cxp-dragging')) return;

    const fresh = CXP.ensureFresh();
    if (fresh.stale) {
      showStale(fresh.reason);
      stopPanelTimers();
    } else if (CXP.health && CXP.health.stale) {
      showStale(CXP.health.reason);
      stopPanelTimers();
    } else if (P.staleShown) {
      hideStale();
    }

    const v = P.remote.video;
    const kind = CXP.kindName(CXP.pageKind());
    const bank = CXP.bank || { items: [], courses: () => [] };
    const courseCount = bank.items.length ? bank.courses().length : 0;
    const s = CXP.solver ? CXP.solver.stats : { bank: 0, tiku: 0, ai: 0 };
    const ex = P.remote.exam;
    const bt = P.remote.batch;

    let text;
    if (isPaused()) {
      text = '⏸ 已暂停 · ' + kind;
    } else if (v && v.dur) {
      text = '视频 ' + CXP.fmt(v.time) + '/' + CXP.fmt(v.dur) +
        ' · ' + Number(v.rate).toFixed(2).replace(/\.?0+$/, '') + 'x' +
        ' · ' + (v.paused ? '暂停' : '播放');
    } else {
      text = kind;
    }

    text += ' · 题库' + bank.items.length + '/' + courseCount + '课 · 答题' + s.bank + '/' + s.tiku + '/' + s.ai;

    if (ex && ex.total) text += ' · 考试 ' + ex.answered + '/' + ex.total;
    if (bt && bt.total) text += ' · 采集 ' + bt.i + '/' + bt.total;

    const td = CXP.collector && CXP.collector.todo ? CXP.collector.todo.list.length : 0;
    if (td) text += ' · 待办 ' + td;

    const navState = CXP.nav && CXP.nav.state ? CXP.nav.state() : null;
    if (navState) text += ' · 下一节重试 ' + navState.attempts + '/' + navState.max;

    P.statusEl.textContent = text;
    renderReview();
  };

  /* ---------------- 暂停键 ---------------- */
  const isPaused = () => !!(CXP.cfg && CXP.cfg.paused);

  const syncPauseUI = () => {
    if (!P.root) return;
    const btn = P.root.querySelector('.cxp-pause');
    const on = isPaused();
    if (btn) {
      btn.textContent = on ? '▶' : '⏸';
      btn.classList.toggle('on', on);
      btn.title = on ? '已暂停：点此恢复自动化' : '暂停全部自动化（播放/答题/提交/切章）';
    }
    P.root.classList.toggle('cxp-paused', on);
  };

  const togglePause = async () => {
    const next = !isPaused();
    if (!CXP.cfg) return;
    CXP.cfg.paused = next;
    syncPauseUI();
    try { await CXP.saveCfg(); } catch (_) {}
    /* 广播到所有 frame：各 frame 本地置位 + 暂停/恢复视频 */
    try { CXP.broadcast({ type: 'cmd', cmd: next ? 'pause' : 'resume' }); } catch (_) {}
    CXP.log(next ? '已暂停：自动播放/答题/提交/切章全部停摆，手动按钮仍可用' : '已恢复自动化');
    refreshStatus();
  };

  P.mount = () => {
    if (document.getElementById('cxp-panel')) return;
    if (!CXP.cfg || !CXP.cfg.panel || !CXP.cfg.panel.visible) return;

    const root = mk('div');
    root.id = 'cxp-panel';
    root.innerHTML =
      '<div class="cxp-head">' +
        '<span class="cxp-dot"></span>' +
        '<span class="cxp-title">CX Helper</span>' +
        '<span class="cxp-by">xeit</span>' +
        '<span class="cxp-ver">v' + CXP.VERSION + '</span>' +
        '<span class="cxp-kind">' + CXP.kindName(CXP.pageKind()) + '</span>' +
        '<span class="cxp-spacer"></span>' +
        '<button class="cxp-pause" title="暂停全部自动化（播放/答题/提交/切章）">⏸</button>' +
        '<button class="cxp-min" title="收起/展开">—</button>' +
      '</div>' +
      '<div class="cxp-body">' +
        '<div class="cxp-status">初始化…</div>' +
        '<div class="cxp-chips"></div>' +
        '<div class="cxp-review" id="cxp-review" style="display:none"></div>' +
        '<div class="cxp-speed"><span>倍速</span>' +
          '<input type="range" min="1" max="3" step="0.25">' +
          '<b>' + Number(CXP.cfg.video.speed).toFixed(2).replace(/\.?0+$/, '') + 'x</b></div>' +
        '<div class="cxp-log"></div>' +
        '<div class="cxp-foot">' +
          '<button id="cxp-open">设置</button>' +
          '<button id="cxp-solve">立即答题</button>' +
          '<button id="cxp-submit" title="直接点本页的提交/交卷按钮">立即提交</button>' +
          '<button id="cxp-scan" title="扫描本页文档/PPT 结构，输出可滚容器、iframe、翻页按钮">扫描本页</button>' +
        '</div>' +
      '</div>';

    document.documentElement.appendChild(root);
    P.root = root;
    P.logEl = root.querySelector('.cxp-log');
    P.statusEl = root.querySelector('.cxp-status');

    /* 八向拉伸手柄：边框与四角都能拖，双击任意手柄恢复默认尺寸 */
    const handles = RESIZE_DIRS.map((dir) => {
      const h = mk('div', 'cxp-rs cxp-rs-' + dir);
      h.dataset.dir = dir;
      h.title = '拖动调整大小（双击恢复默认）';
      root.appendChild(h);
      return h;
    });

    Object.keys(CXP.status || {}).forEach((k) => P.setStatus(k, CXP.status[k]));

    renderChips();
    refreshStatus();
    applySize();
    syncPauseUI();

    /* 待办数量：进页面就先读一次 */
    if (CXP.collector && CXP.collector.todo) {
      CXP.collector.todo.load().then(() => refreshStatus()).catch(() => {});
    }

    const speed = root.querySelector('.cxp-speed input');
    const speedVal = root.querySelector('.cxp-speed b');
    const syncControls = () => {
      renderChips();
      const sp = Number((CXP.cfg && CXP.cfg.video && CXP.cfg.video.speed) || 1.5);
      speed.value = String(sp);
      speedVal.textContent = sp.toFixed(2).replace(/\.?0+$/, '') + 'x';
      if (!resizing) applySize();
      syncPauseUI();
    };
    syncControls();
    if (CXP.onCfgChange) CXP.onCfgChange(syncControls);

    speed.addEventListener('input', async () => {
      const v = Number(speed.value);
      speedVal.textContent = v.toFixed(2).replace(/\.?0+$/, '') + 'x';
      CXP.cfg.video.speed = v;
      await CXP.saveCfg();
      if (CXP.video && CXP.video.el) {
        try { CXP.video.el.playbackRate = v; } catch (_) {}
      }
    });

    root.querySelector('.cxp-min').addEventListener('click', (e) => {
      e.stopPropagation();
      root.classList.toggle('min');
    });

    root.querySelector('.cxp-pause').addEventListener('click', (e) => {
      e.stopPropagation();
      togglePause();
    });

    root.querySelector('#cxp-open').addEventListener('click', openSettings);

    root.querySelector('#cxp-solve').addEventListener('click', () => {
      /* 题目可能在任何一层 iframe，广播给所有 frame，由持有题目的那个执行 */
      CXP.broadcast({ type: 'cmd', cmd: 'solve' });
      CXP.log('已广播「立即答题」到所有 frame');
    });

    root.querySelector('#cxp-submit').addEventListener('click', () => {
      CXP.broadcast({ type: 'cmd', cmd: 'submit' });
      CXP.log('已广播「立即提交」到所有 frame');
    });

    root.querySelector('#cxp-scan').addEventListener('click', () => {
      if (!CXP.reader || !CXP.reader.scan) return CXP.log('扫描模块未加载', 'warn');
      CXP.log('开始扫描本页结构（含子框架）…');
      try { if (CXP.broadcast) CXP.broadcast({ type: 'cmd', cmd: 'scan' }); } catch (e) { CXP.log('扫描失败：' + e.message, 'error'); }
    });

    /* 拖动 + 拉伸：统一走 rAF 节流，高频 mousemove 只记坐标，每帧最多落一次样式 */
    const head = root.querySelector('.cxp-head');
    let drag = null;
    let rafId = 0;
    const ptr = { x: 0, y: 0 };

    const applyPointer = () => {
      if (drag) {
        /* 位移走 transform：只动合成层，不触发布局，拖动才不会一顿一顿 */
        const dx = ptr.x - drag.x0;
        const dy = ptr.y - drag.y0;
        const maxDX = (window.innerWidth || 1280) - (drag.baseL + root.offsetWidth);
        const minDX = -drag.baseL;
        const maxDY = (window.innerHeight || 800) - 40 - drag.baseT;
        const minDY = -drag.baseT;
        const cx = Math.max(minDX, Math.min(maxDX, dx));
        const cy = Math.max(minDY, Math.min(maxDY, dy));
        root.style.transform = 'translate3d(' + Math.round(cx) + 'px,' + Math.round(cy) + 'px,0)';
        drag.dx2 = cx;
        drag.dy2 = cy;
      }
      if (!resizing) return;
      const rz = resizing;
      const dx = ptr.x - rz.x;
      const dy = ptr.y - rz.y;
      const hasE = rz.dir.indexOf('e') >= 0;
      const hasW = rz.dir.indexOf('w') >= 0;
      const hasS = rz.dir.indexOf('s') >= 0;
      const hasN = rz.dir.indexOf('n') >= 0;
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 800;

      let l = rz.l;
      let t = rz.t;
      let w = rz.w + (hasE ? dx : 0) - (hasW ? dx : 0);
      let h = rz.h + (hasS ? dy : 0) - (hasN ? dy : 0);

      if (hasW) l = rz.l + (rz.w - w);
      if (hasN) t = rz.t + (rz.h - h);

      /* 最小尺寸 */
      if (w < SIZE_MIN.w) { if (hasW) l = rz.l + (rz.w - SIZE_MIN.w); w = SIZE_MIN.w; }
      if (h < SIZE_MIN.h) { if (hasN) t = rz.t + (rz.h - SIZE_MIN.h); h = SIZE_MIN.h; }

      /* 不拖出视口 */
      if (l < 0) { w += l; l = 0; }
      if (t < 0) { h += t; t = 0; }
      if (l + w > vw) { if (hasW) l = Math.max(0, vw - w); else w = vw - l; }
      if (t + h > vh) { if (hasN) t = Math.max(0, vh - h); else h = vh - t; }
      w = Math.max(SIZE_MIN.w, Math.min(w, vw - l));
      h = Math.max(SIZE_MIN.h, Math.min(h, vh - t));

      root.style.left = Math.round(l) + 'px';
      root.style.top = Math.round(t) + 'px';
      root.style.width = Math.round(w) + 'px';
      root.style.height = Math.round(h) + 'px';
      root.classList.add('cxp-sized');
      rz.cur = { w: Math.round(w), h: Math.round(h) };
    };

    const schedulePointer = () => {
      if (rafId) return;
      const run = () => { rafId = 0; applyPointer(); };
      rafId = (typeof window.requestAnimationFrame === 'function')
        ? window.requestAnimationFrame(run)
        : setTimeout(run, 16);
    };

    head.addEventListener('mousedown', (e) => {
      if (e.target.tagName === 'BUTTON') return;
      const rect = root.getBoundingClientRect();
      drag = { dx: e.clientX - rect.left, dy: e.clientY - rect.top, baseL: rect.left, baseT: rect.top, x0: e.clientX, y0: e.clientY, dx2: 0, dy2: 0 };
      root.style.right = 'auto';
      root.style.bottom = 'auto';
      root.style.left = rect.left + 'px';
      root.style.top = rect.top + 'px';
      root.style.transform = '';
      root.classList.add('cxp-dragging');
      try { const sel = window.getSelection && window.getSelection(); if (sel) sel.removeAllRanges(); } catch (_) {}
      e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      if (!drag && !resizing) return;
      ptr.x = e.clientX;
      ptr.y = e.clientY;
      schedulePointer();
    });

    /* 拉伸改大小：先落成 left/top 定位，再按方向改宽高，对侧边保持不动 */
    handles.forEach((h) => {
      h.addEventListener('mousedown', (e) => {
        if (e.button) return;
        const r = root.getBoundingClientRect();
        resizing = { dir: h.dataset.dir || 'se', x: e.clientX, y: e.clientY, l: r.left, t: r.top, w: r.width, h: r.height, cur: null };
        root.style.right = 'auto';
        root.style.bottom = 'auto';
        root.style.left = r.left + 'px';
        root.style.top = r.top + 'px';
        root.classList.add('cxp-dragging', 'cxp-resizing');
        try { const sel = window.getSelection && window.getSelection(); if (sel) sel.removeAllRanges(); } catch (_) {}
        e.preventDefault();
        e.stopPropagation();
      });
      h.addEventListener('dblclick', (e) => {
        e.preventDefault();
        e.stopPropagation();
        resetSize();
      });
    });

    window.addEventListener('mouseup', () => {
      if (!drag && !resizing) return;
      applyPointer();
      if (drag) {
        /* 位移结束再落回 left/top，并清掉 transform */
        root.style.left = Math.round(drag.baseL + (drag.dx2 || 0)) + 'px';
        root.style.top = Math.round(drag.baseT + (drag.dy2 || 0)) + 'px';
        root.style.transform = '';
        drag = null;
      }
      if (resizing) {
        const cur = resizing.cur;
        resizing = null;
        root.classList.remove('cxp-resizing');
        if (cur) persistSize(cur.w, cur.h);
      }
      root.classList.remove('cxp-dragging');
      /* 攒下的日志补写回来 */
      if (P.pendingLogs.length) {
        const queued = P.pendingLogs.slice();
        P.pendingLogs.length = 0;
        queued.forEach((line) => P.push(line));
      }
      if (rafId) {
        try { if (typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(rafId); else clearTimeout(rafId); } catch (_) {}
        rafId = 0;
      }
    });

    /* 日志与定时刷新 */
    CXP.onLog((line) => P.push(line));
    CXP.logs.slice(-20).forEach((line) => P.push(line));
    statusTimer = setInterval(refreshStatus, 900);

    /* Alt + X 显隐 */
    window.addEventListener('keydown', (e) => {
      if (e.altKey && (e.key === 'x' || e.key === 'X')) {
        root.style.display = root.style.display === 'none' ? '' : 'none';
      }
    });

    /* 非扩展模式（userscript）才通过严格校验的 postMessage 接收子 frame 日志/状态；
       扩展模式通过 boot.js 的 cx_top_relay 隔离世界消息接收。 */
    if (!CXP.hasExt) {
      window.addEventListener('message', (e) => {
        const d = e.data;
        if (!d || d.__cxp !== 1) return;
        if (!e.source || e.source === window) return;
        if (!CXP.isTrustedOrigin(e.origin)) return;
        if (!CXP.isDescendantWindow(window, e.source)) return;
        if (d.type === 'log') P.push(d.line);
        else if (d.type === 'status' && ALLOWED_STATUS_KEYS.has(d.key)) P.setStatus(d.key, d.value);
      });
    }

    CXP.log('面板已挂载（Alt+X 显隐）');
  };

  /* 供预览与自检使用 */
  P.showStale = showStale;
  P.hideStale = hideStale;
  P.openSettings = openSettings;
  P.clampSize = clampSize;
  P.applySize = applySize;
  P.resetSize = resetSize;
  P.togglePause = togglePause;
  P.isPaused = isPaused;
  P.RESIZE_DIRS = RESIZE_DIRS;
})();


/* ===================== src/content/boot.js ===================== */
/* CX Helper · 启动入口：加载配置与题库 → 挂面板 → 各模块轮询 → 批量采集续跑 */
(async () => {
  const CXP = window.CXP;
  if (CXP.__booted) return;
  CXP.__booted = true;

  await CXP.loadCfg();
  await CXP.bank.load();

  /* 学习通答题页会在 head 内联加密字体（#cxSecretStyle）混淆题干；
     先解码一次，并监听后续注入，保证题干在入库/送 AI 前已是明文。 */
  if (CXP.fontDecode) {
    try { await CXP.fontDecode(); } catch (_) {}
    try {
      let fontTimer = null;
      const mo = new MutationObserver(() => {
        if (fontTimer) return;
        fontTimer = setTimeout(() => {
          fontTimer = null;
          if (CXP.fontDecodeKey && CXP.fontDecodeKey() !== CXP._fontKeyDone) {
            CXP._fontKeyDone = CXP.fontDecodeKey();
            Promise.resolve(CXP.fontDecode()).catch(() => {});
          }
        }, 120);
      });
      mo.observe(document.head || document.documentElement, { childList: true, subtree: true });
      CXP._fontKeyDone = CXP.fontDecodeKey();
    } catch (_) {}
  }

  /* 按存储事件同步变动，连续更新也会按顺序应用。 */
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local') CXP.bank.applyStorageChanges(changes);
      });
    }
  } catch (_) {}

  if (window.top === window) {
    try { CXP.panel.mount(); } catch (e) { console.warn('[CX Helper] 面板挂载失败', e); }
  }

  const kind = CXP.pageKind();

  /* 比对"页面里跑的代码版本"与"扩展清单版本"：
     目录更新了但没在 edge://extensions 点『重新加载』时，两者会不一致。 */
  const manifestVersion = (() => {
    try { return chrome.runtime.getManifest().version; } catch (_) { return ''; }
  })();

  CXP.log('CX Helper v' + CXP.VERSION + ' 启动' +
    (manifestVersion ? '（扩展清单 v' + manifestVersion + '）' : '') +
    ' · ' + location.host + location.pathname + ' · ' + CXP.kindName(kind));

  if (manifestVersion && manifestVersion !== CXP.VERSION) {
    CXP.log('注意：页面代码 v' + CXP.VERSION + ' 与扩展清单 v' + manifestVersion +
      ' 不一致，请在 edge://extensions 点「重新加载」后再刷新本页', 'error');
  }

  if (!CXP.cfg.enabled) CXP.log('总开关处于关闭状态，仅显示面板', 'warn');

  /* AI 兜底配置体检：开了 AI 却没填 Key 是最常见的"答不出来"原因 */
  if (CXP.cfg.ai && CXP.cfg.ai.enabled) {
    const hasKey = !!(CXP.cfg.ai.hasKey || String(CXP.cfg.ai.apiKey || '').trim());
    if (!hasKey) {
      CXP.log('AI 已开启但 API Key 为空：题目只会在本地题库/外部题库里找，未命中就直接跳过。' +
        '去设置页填 Key（DeepSeek: https://api.deepseek.com/v1 + deepseek-chat）', 'error');
    } else if (CXP.cfg.bank && CXP.cfg.bank.enabled !== false) {
      CXP.log('提示：本地题库仍参与匹配，题库里的错误答案会优先于 AI。题库内容不可靠时，' +
        '到设置页把「启用本地题库」关掉', 'warn');
    }
  } else {
    CXP.log('AI 兜底未开启：题库没命中的题会被跳过（设置页可开）', 'warn');
  }

  const timers = [];
  const stopAllTimers = () => {
    while (timers.length) clearInterval(timers.pop());
  };
  const shouldRun = () => {
    if (CXP.health && CXP.health.stale) {
      stopAllTimers();
      return false;
    }
    /* 暂停键：停掉全部自动化循环（视频/文档/答题/切章），手动按钮不受影响 */
    if (CXP.cfg && CXP.cfg.paused) return false;
    return !!(CXP.cfg && CXP.cfg.enabled);
  };

  /* 视频循环：1.5s 一次 */
  timers.push(setInterval(() => {
    if (!shouldRun()) return;
    try {
      const p = CXP.video.tick();
      if (p && typeof p.catch === 'function') p.catch((e) => CXP.log('video 异常：' + e.message, 'error'));
    } catch (e) {
      CXP.log('video 异常：' + e.message, 'error');
    }
  }, 1500));

  /* 文档循环在配置加载后启动，避免已关闭时按默认值翻页。 */
  timers.push(setInterval(() => {
    if (!shouldRun()) return;
    try { CXP.reader.tick(); } catch (_) {}
  }, 400));

  /* 测验循环：2.5s 一次，异步渲染的题型也能捕到 */
  timers.push(setInterval(() => {
    if (!shouldRun()) return;
    try {
      const p = CXP.quiz.tick();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {}
  }, 2500));

  /* 章节导航重试循环：2s 一次，只有存在待处理请求时才真正干活 */
  timers.push(setInterval(() => {
    if (!shouldRun()) return;
    try {
      if (!CXP.nav) return;
      const p = CXP.nav.tick();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {}
  }, 2000));

  /* 任务点完成监测：PPT/文档/测验类任务点没有"视频播完"事件，
     靠这条循环在所有任务点都显示已完成时切下一节 */
  timers.push(setInterval(() => {
    if (!shouldRun()) return;
    try {
      if (CXP.nav && CXP.nav.watchDone) CXP.nav.watchDone();
    } catch (_) {}
  }, 3000));

  const ALLOWED_CMDS = new Set(['next', 'scroll', 'mark', 'unmark', 'solve', 'submit', 'collect', 'scan', 'pause', 'resume']);
  const setPaused = (on) => {
    if (!CXP.cfg) return;
    CXP.cfg.paused = !!on;
  };
  const runAsync = (fn, label) => {
    try {
      const p = fn();
      if (p && typeof p.catch === 'function') {
        p.catch((e) => CXP.log(label + '异常：' + ((e && e.message) || e), 'error'));
      }
    } catch (e) {
      CXP.log(label + '异常：' + ((e && e.message) || e), 'error');
    }
  };

  const dispatchCmd = (d) => {
    if (!d || d.type !== 'cmd' || !ALLOWED_CMDS.has(d.cmd)) return;
    if (d.cmd === 'next' && CXP.nav) runAsync(() => CXP.nav.goNext(d.reason || 'remote', { task: !!d.task }), '切章');
    else if (d.cmd === 'scroll' && CXP.quiz) runAsync(() => CXP.quiz.scrollTo(d.idx), '定位');
    else if (d.cmd === 'mark' && CXP.quiz) runAsync(() => CXP.quiz.markAll(Array.isArray(d.idx) ? d.idx : []), '标黄');
    else if (d.cmd === 'unmark' && CXP.quiz) runAsync(() => CXP.quiz.clearMarks(), '取消标黄');
    else if (d.cmd === 'solve' && CXP.quiz) runAsync(() => CXP.quiz.runNow(), '答题');
    else if (d.cmd === 'submit' && CXP.quiz) runAsync(() => CXP.quiz.submitNow(), '提交');
    else if (d.cmd === 'collect' && CXP.collector) runAsync(() => CXP.collector.run({ fromBroadcast: true }), '采集');
    else if (d.cmd === 'scan' && CXP.reader) runAsync(() => CXP.reader.scan(), '扫描');
    else if (d.cmd === 'pause') {
      setPaused(true);
      if (CXP.video && CXP.video.pauseAll) runAsync(() => CXP.video.pauseAll(), '暂停');
    } else if (d.cmd === 'resume') {
      setPaused(false);
      if (CXP.video && CXP.video.resumeAll) runAsync(() => CXP.video.resumeAll(), '恢复');
    }
  };
  CXP._dispatchCmd = dispatchCmd;

  /* 顶层页面代点确认弹窗：学习通的「确认提交？」等弹窗挂在顶层，
     而提交按钮位于作业 iframe，iframe 的 clickConfirm 扫不到顶层文档。 */
  const confirmTopModal = async () => {
    for (let i = 0; i < 6; i++) {
      await CXP.sleep(400);
      if (await CXP.clickConfirm()) break;
    }
  };
  CXP._confirmTopModal = confirmTopModal;

  /* 仅在非扩展模式（Tampermonkey userscript）下启用严格校验的 postMessage 通道；
     扩展模式全部走隔离世界 chrome.runtime 消息，彻底阻断宿主页面伪造指令。 */
  if (!CXP.hasExt) {
    window.addEventListener('message', (e) => {
      const d = e.data;
      if (!d || d.__cxp !== 1) return;
      if (!e.source || e.source === window) return;
      if (!CXP.isTrustedOrigin(e.origin)) return;
      if (d.type === 'confirm') {
        if (window.top !== window) return;
        if (!CXP.isDescendantWindow(window, e.source)) return;
        runAsync(() => confirmTopModal(), '确认弹窗');
        return;
      }
      if (d.type !== 'cmd' || !ALLOWED_CMDS.has(d.cmd)) return;
      if (window.top === window) {
        if (d.cmd !== 'next') return;
        if (!CXP.isDescendantWindow(window, e.source)) return;
      } else {
        if (e.source !== window.top) return;
      }
      dispatchCmd(d);
    });
  }

  /* 来自扩展后台/设置页的隔离世界指令（校验 sender.id === chrome.runtime.id） */
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((msg, sender, respond) => {
        if (!msg || !msg.type) return;
        if (!sender || sender.id !== chrome.runtime.id) return;

        if (msg.type === 'cx_cmd_relay') {
          dispatchCmd(msg.payload);
          respond({ ok: true });
          return;
        }

        if (window.top !== window) return;

        if (msg.type === 'cx_top_relay') {
          const p = msg.payload;
          if (p && typeof p === 'object') {
            if (p.type === 'log' && CXP.panel && CXP.panel.push) CXP.panel.push(p.line);
            else if (p.type === 'status') CXP.toTop(p);
            else if (p.type === 'cmd' && p.cmd === 'next') dispatchCmd(p);
            else if (p.type === 'confirm') runAsync(() => confirmTopModal(), '确认弹窗');
          }
          respond({ ok: true });
          return;
        }

        if (msg.type === 'cx_batch_start') {
          if (!CXP.collector) { respond({ ok: false, error: '采集模块未加载' }); return true; }
          CXP.collector.batch.start().then((n) => respond({ ok: n > 0, n: n })).catch((e) => respond({ ok: false, error: e.message }));
          return true;
        }
        if (msg.type === 'cx_batch_stop') {
          if (!CXP.collector) { respond({ ok: false, error: '采集模块未加载' }); return true; }
          CXP.collector.batch.stop().then(() => respond({ ok: true })).catch(() => respond({ ok: false }));
          return true;
        }
        if (msg.type === 'cx_quiz_run') {
          CXP.broadcast({ type: 'cmd', cmd: 'solve' });
          respond({ ok: true });
          return true;
        }
        if (msg.type === 'cx_todo_retry') {
          if (!CXP.collector) { respond({ ok: false, error: '采集模块未加载' }); return true; }
          CXP.collector.batch.retryTodo()
            .then((n) => respond({ ok: n > 0, n: n }))
            .catch((e) => respond({ ok: false, error: e.message }));
          return true;
        }
      });
    }
  } catch (_) {}

  /* 批量采集续跑：只在顶层执行，命中队列就采集并跳下一页 */
  if (window.top === window && CXP.collector) {
    setTimeout(() => {
      try {
        const p = CXP.collector.batch.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) {}
    }, 600);
  }
})();

/* ===================== userscript tail ===================== */
/* 题库与配置存储在油猴沙箱 GM_getValue / GM_setValue（与宿主页面 localStorage 隔离）。 */
