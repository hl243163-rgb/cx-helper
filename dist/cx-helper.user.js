// ==UserScript==
// @name         CX Helper · 学习通网课助手（xeit 出品）
// @namespace    https://github.com/hl243163-rgb/cx-helper
// @homepageURL  https://github.com/hl243163-rgb/cx-helper
// @supportURL   https://github.com/hl243163-rgb/cx-helper/issues
// @author       xeit
// @license      MIT
// @version      1.5.4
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
  var __css = "/* CX Helper · 悬浮控制面板样式 */\n#cxp-panel {\n  position: fixed;\n  right: 18px;\n  bottom: 18px;\n  z-index: 2147483000;\n  width: 306px;\n  font: 12px/1.5 -apple-system, \"Segoe UI\", \"Microsoft YaHei\", sans-serif;\n  color: #e8eef7;\n  background: rgba(18, 22, 30, 0.94);\n  border: 1px solid rgba(96, 168, 255, 0.28);\n  border-radius: 12px;\n  box-shadow: 0 18px 46px rgba(0, 0, 0, 0.42);\n  backdrop-filter: blur(10px);\n  overflow: hidden;\n  user-select: none;\n}\n\n#cxp-panel.min .cxp-body { display: none; }\n\n#cxp-panel .cxp-head {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  padding: 8px 10px;\n  cursor: move;\n  background: linear-gradient(90deg, rgba(56, 122, 255, 0.26), rgba(56, 122, 255, 0.04));\n}\n\n#cxp-panel .cxp-dot {\n  width: 7px; height: 7px; border-radius: 50%;\n  background: #46d17f; box-shadow: 0 0 8px #46d17f;\n}\n\n#cxp-panel .cxp-title { font-weight: 600; letter-spacing: .3px; }\n\n#cxp-panel .cxp-kind {\n  padding: 1px 6px;\n  border-radius: 6px;\n  background: rgba(86, 156, 255, 0.18);\n  color: #8fc0ff;\n  font-size: 11px;\n}\n\n#cxp-panel .cxp-spacer { flex: 1; }\n\n#cxp-panel button {\n  font: inherit;\n  color: #cfe0f7;\n  background: rgba(255, 255, 255, 0.06);\n  border: 1px solid rgba(255, 255, 255, 0.1);\n  border-radius: 7px;\n  padding: 3px 8px;\n  cursor: pointer;\n  transition: background .15s, border-color .15s;\n}\n\n#cxp-panel button:hover {\n  background: rgba(86, 156, 255, 0.24);\n  border-color: rgba(86, 156, 255, 0.5);\n}\n\n#cxp-panel .cxp-body { padding: 8px 10px 10px; }\n\n#cxp-panel .cxp-status {\n  font-size: 11.5px;\n  line-height: 1.45;\n  color: #a9bcd4;\n  margin-bottom: 7px;\n  min-height: 17px;\n  display: -webkit-box;\n  -webkit-line-clamp: 2;\n  -webkit-box-orient: vertical;\n  overflow: hidden;\n  word-break: break-all;\n}\n\n#cxp-panel .cxp-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 8px; }\n\n#cxp-panel .cxp-chip {\n  padding: 2px 8px;\n  border-radius: 20px;\n  font-size: 11px;\n  background: rgba(255, 255, 255, 0.06);\n  border: 1px solid rgba(255, 255, 255, 0.1);\n  color: #9fb3cc;\n  cursor: pointer;\n}\n\n#cxp-panel .cxp-chip.on {\n  background: rgba(70, 209, 127, 0.16);\n  border-color: rgba(70, 209, 127, 0.5);\n  color: #7ee6a8;\n}\n\n#cxp-panel .cxp-speed { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }\n#cxp-panel .cxp-speed input[type=\"range\"] { flex: 1; accent-color: #4f9dff; }\n#cxp-panel .cxp-speed b { color: #8fc0ff; min-width: 36px; text-align: right; }\n\n#cxp-panel .cxp-log {\n  height: 108px;\n  overflow-y: auto;\n  padding: 6px 7px 4px;\n  font-size: 11px;\n  line-height: 1.55;\n  color: #9db2cc;\n  background: rgba(0, 0, 0, 0.34);\n  border-radius: 8px;\n  border: 1px solid rgba(255, 255, 255, 0.06);\n  user-select: text;\n}\n\n#cxp-panel .cxp-log div { white-space: pre-wrap; word-break: break-all; }\n#cxp-panel .cxp-log .warn { color: #ffcf6b; }\n#cxp-panel .cxp-log .error { color: #ff8a8a; }\n#cxp-panel .cxp-log .time { color: #5b7191; margin-right: 4px; }\n\n#cxp-panel .cxp-foot {\n  display: grid;\n  grid-template-columns: 1fr 1fr 1fr;\n  gap: 6px;\n  margin-top: 8px;\n}\n\n#cxp-panel .cxp-foot button { padding: 4px 4px; font-size: 11px; }\n#cxp-panel .cxp-foot button.danger {\n  background: rgba(255, 90, 90, 0.18);\n  border-color: rgba(255, 90, 90, 0.45);\n  color: #ffb3b3;\n}\n\n/* 考试复核清单 */\n#cxp-panel .cxp-review {\n  margin-bottom: 8px;\n  padding: 6px 8px;\n  max-height: 112px;\n  overflow-y: auto;\n  font-size: 11px;\n  line-height: 1.5;\n  color: #ffc9c9;\n  background: rgba(255, 90, 90, 0.09);\n  border: 1px solid rgba(255, 90, 90, 0.3);\n  border-radius: 8px;\n}\n\n#cxp-panel .cxp-review-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 6px;\n  font-weight: 600;\n  color: #ff9a9a;\n  margin-bottom: 4px;\n}\n\n#cxp-panel .cxp-review-title {\n  flex: 1;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n#cxp-panel .cxp-review-tools { display: flex; gap: 4px; flex: 0 0 auto; }\n\n#cxp-panel .cxp-review-tools .mini {\n  font: inherit;\n  font-size: 10.5px;\n  line-height: 1;\n  padding: 3px 6px;\n  color: #ffd7d7;\n  background: rgba(255, 255, 255, 0.08);\n  border: 1px solid rgba(255, 255, 255, 0.16);\n  border-radius: 6px;\n  cursor: pointer;\n}\n\n#cxp-panel .cxp-review-tools .mini:hover { background: rgba(255, 255, 255, 0.16); }\n#cxp-panel .cxp-review-tools .mini.on {\n  background: rgba(255, 159, 67, 0.22);\n  border-color: rgba(255, 159, 67, 0.5);\n  color: #ffd8a8;\n}\n\n#cxp-panel .cxp-review-item {\n  padding: 2px 0;\n  cursor: pointer;\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n#cxp-panel .cxp-review-item:hover { color: #fff; text-decoration: underline; }\n\n#cxp-panel .cxp-review-more { color: #d99b9b; padding-top: 2px; }\n\n/* 品牌标记 */\n#cxp-panel .cxp-by {\n  font-size: 10px;\n  letter-spacing: .4px;\n  color: #6f88a8;\n  padding: 1px 5px;\n  border-radius: 5px;\n  background: rgba(255, 255, 255, 0.06);\n  border: 1px solid rgba(255, 255, 255, 0.08);\n}\n\n/* 扩展上下文失效横幅 */\n#cxp-panel .cxp-stale {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  margin-bottom: 8px;\n  padding: 6px 8px;\n  font-size: 11px;\n  line-height: 1.4;\n  color: #ffd0d0;\n  background: rgba(255, 90, 90, 0.14);\n  border: 1px solid rgba(255, 90, 90, 0.45);\n  border-radius: 8px;\n}\n\n#cxp-panel .cxp-stale-text { flex: 1; min-width: 0; word-break: break-all; }\n\n#cxp-panel .cxp-stale-btn {\n  flex: 0 0 auto;\n  font: inherit;\n  font-size: 10.5px;\n  padding: 3px 8px;\n  color: #fff;\n  background: rgba(255, 90, 90, 0.35);\n  border: 1px solid rgba(255, 90, 90, 0.6);\n  border-radius: 6px;\n  cursor: pointer;\n}\n\n#cxp-panel .cxp-stale-btn:hover { background: rgba(255, 90, 90, 0.55); }\n\n/* 版本号：一眼确认浏览器里跑的是哪一版 */\n#cxp-panel .cxp-ver {\n  font-size: 10px;\n  color: #7f9ec2;\n  padding: 1px 5px;\n  border-radius: 5px;\n  background: rgba(79, 157, 255, 0.12);\n  border: 1px solid rgba(79, 157, 255, 0.22);\n  letter-spacing: .2px;\n}\n";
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

  CXP.VERSION = '1.5.4';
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

  CXP.log = (msg, level = 'info') => {
    const line = { t: Date.now(), level, msg: String(msg), from: location.pathname.split('/').pop() || 'frame' };
    CXP.logs.push(line);
    if (CXP.logs.length > 400) CXP.logs.shift();
    CXP.listeners.forEach((fn) => { try { fn(line); } catch (_) {} });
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

  CXP.text = (el) => (el ? String(el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim() : '');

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
  CXP.clickConfirm = async (wordRe) => {
    const re = wordRe || /^(确定|确认|是|继续|好|我知道了)$/;
    const MODAL = '[class*="layer"],[class*="pop"],[class*="dialog"],[class*="mask"],[class*="confirm"],[id*="pop"],[id*="confirm"],[id*="dialog"]';
    const cands = CXP.qa('a, button, span, div, input[type=button], input[type=submit]').filter((el) => {
      if (CXP.inPanel(el)) return false;
      if (!CXP.isVisible(el)) return false;
      if (!re.test(CXP.btnText(el))) return false;
      if (el.closest('.questionLi, .Zy_TItle, .answerList, .ans-videoquiz')) return false;
      return !!el.closest(MODAL);
    });
    if (!cands.length) return false;
    cands[cands.length - 1].click();
    await CXP.sleep(500);
    return true;
  };
})();


/* ===================== src/shared/defaults.js ===================== */
/* CX Helper · 默认配置（content script / popup / service worker 共用） */
(function (root) {
  const DEFAULT_CFG = {
    enabled: true,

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
    panel: { visible: true }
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

  const SUBMITTED_TEXT = /(提交成功|已提交|作业已交|已交卷|答卷已提交|本次作业已完成|答题已完成|查看结果)/;

  const looksSubmitted = () => {
    const body = document.body;
    if (!body) return false;
    const text = CXP.text(body).slice(0, 6000);
    if (SUBMITTED_TEXT.test(text)) return true;
    return false;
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
    await CXP.sleep(1000);
    await CXP.clickConfirm();
    await CXP.sleep(1200);

    if (looksSubmitted()) {
      CXP.log('已点击提交，页面显示提交成功');
      return true;
    }

    // 有些皮肤第一次点击只弹出确认框，确认按钮文案不在默认正则里
    await CXP.clickConfirm(/^(确定|确认|是|好的|提交|交卷)$/);
    await CXP.sleep(900);

    if (looksSubmitted()) {
      CXP.log('二次确认后提交成功');
      return true;
    }

    CXP.log('点击提交后没检测到成功标记：可能还有必填项、或有未处理的确认弹窗', 'warn');
    return false;
  };

  Q.submitNow = async () => {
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
  let batchTimer = 0;

  const stopPanelTimers = () => {
    if (statusTimer) { clearInterval(statusTimer); statusTimer = 0; }
    if (batchTimer) { clearInterval(batchTimer); batchTimer = 0; }
  };

  P.push = (line) => {
    if (!line || typeof line !== 'object' || line.msg == null || !P.logEl) return;
    const level = line.level === 'warn' || line.level === 'error' ? line.level : 'info';
    const ts = Number.isFinite(Number(line.t)) ? Number(line.t) : Date.now();
    const safeLine = { t: ts, level, msg: String(line.msg) };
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
    if (v && v.dur) {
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

  /* ---------------- 批量采集按钮 ---------------- */
  const updateBatchLabel = async () => {
    if (!P.root || !CXP.collector) return;
    if (CXP.health && CXP.health.stale) { stopPanelTimers(); return; }
    if (!CXP.cfg || !CXP.cfg.enabled) return;
    const btn = P.root.querySelector('#cxp-batch');
    if (!btn) return;
    let st = null;
    try { st = await CXP.collector.batch.state(); } catch (_) {}
    btn.textContent = st ? '停止采集' : '批量采集';
    btn.classList.toggle('danger', !!st);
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
          '<button id="cxp-collect" title="抓取本页已批改题目与正确答案入库">抓答案</button>' +
          '<button id="cxp-batch" title="在作业/考试列表页启动，自动遍历回看页采集">批量采集</button>' +
          '<button id="cxp-scan" title="扫描本页文档/PPT 结构，输出可滚容器、iframe、翻页按钮">扫描本页</button>' +
        '</div>' +
      '</div>';

    document.documentElement.appendChild(root);
    P.root = root;
    P.logEl = root.querySelector('.cxp-log');
    P.statusEl = root.querySelector('.cxp-status');
    Object.keys(CXP.status || {}).forEach((k) => P.setStatus(k, CXP.status[k]));

    renderChips();
    refreshStatus();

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

    root.querySelector('#cxp-collect').addEventListener('click', () => {
      if (!CXP.collector) return CXP.log('采集模块未加载', 'warn');
      CXP.log('已向本页及子框架发出「抓答案」指令…');
      CXP.broadcast({ type: 'cmd', cmd: 'collect' });
    });

    root.querySelector('#cxp-batch').addEventListener('click', async () => {
      if (!CXP.collector) return CXP.log('采集模块未加载', 'warn');
      const st = await CXP.collector.batch.state();
      if (st) await CXP.collector.batch.stop();
      else await CXP.collector.batch.start();
      updateBatchLabel();
    });

    root.querySelector('#cxp-scan').addEventListener('click', () => {
      if (!CXP.reader || !CXP.reader.scan) return CXP.log('扫描模块未加载', 'warn');
      CXP.log('开始扫描本页结构（含子框架）…');
      try { if (CXP.broadcast) CXP.broadcast({ type: 'cmd', cmd: 'scan' }); } catch (e) { CXP.log('扫描失败：' + e.message, 'error'); }
    });

    /* 拖动 */
    const head = root.querySelector('.cxp-head');
    let drag = null;
    head.addEventListener('mousedown', (e) => {
      if (e.target.tagName === 'BUTTON') return;
      const rect = root.getBoundingClientRect();
      drag = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
      root.style.right = 'auto';
      root.style.bottom = 'auto';
      root.style.left = rect.left + 'px';
      root.style.top = rect.top + 'px';
      e.preventDefault();
    });
    window.addEventListener('mousemove', (e) => {
      if (!drag) return;
      const x = Math.max(0, Math.min(window.innerWidth - root.offsetWidth, e.clientX - drag.dx));
      const y = Math.max(0, Math.min(window.innerHeight - 40, e.clientY - drag.dy));
      root.style.left = x + 'px';
      root.style.top = y + 'px';
    });
    window.addEventListener('mouseup', () => { drag = null; });

    /* 日志与定时刷新 */
    CXP.onLog((line) => P.push(line));
    CXP.logs.slice(-20).forEach((line) => P.push(line));
    statusTimer = setInterval(refreshStatus, 900);
    batchTimer = setInterval(updateBatchLabel, 3000);
    updateBatchLabel();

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
})();


/* ===================== src/content/boot.js ===================== */
/* CX Helper · 启动入口：加载配置与题库 → 挂面板 → 各模块轮询 → 批量采集续跑 */
(async () => {
  const CXP = window.CXP;
  if (CXP.__booted) return;
  CXP.__booted = true;

  await CXP.loadCfg();
  await CXP.bank.load();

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

  const ALLOWED_CMDS = new Set(['next', 'scroll', 'mark', 'unmark', 'solve', 'submit', 'collect', 'scan']);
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
  };
  CXP._dispatchCmd = dispatchCmd;

  /* 仅在非扩展模式（Tampermonkey userscript）下启用严格校验的 postMessage 通道；
     扩展模式全部走隔离世界 chrome.runtime 消息，彻底阻断宿主页面伪造指令。 */
  if (!CXP.hasExt) {
    window.addEventListener('message', (e) => {
      const d = e.data;
      if (!d || d.__cxp !== 1 || d.type !== 'cmd' || !ALLOWED_CMDS.has(d.cmd)) return;
      if (!e.source || e.source === window) return;
      if (!CXP.isTrustedOrigin(e.origin)) return;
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
