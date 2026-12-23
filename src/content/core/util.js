/* CX Helper · 基础工具层：DOM / 文本归一化 / 相似度 / 存储 / 跨 frame 通信 */
(() => {
  const CXP = (window.CXP = window.CXP || {});
  if (CXP.__utilReady) return;
  CXP.__utilReady = true;

  CXP.VERSION = '1.5.3';
  CXP.logs = [];
  CXP.listeners = [];
  CXP.status = CXP.status || {};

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

  CXP.toTop = (msg) => {
    try {
      if (!msg) return;
      if (isTop()) {
        if (msg.type === 'status') {
          CXP.status[msg.key] = msg.value;
          if (CXP.panel && CXP.panel.setStatus) CXP.panel.setStatus(msg.key, msg.value);
        }
        return;
      }
      window.top.postMessage(Object.assign({ __cxp: 1 }, msg), '*');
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

  /* ---------------- 存储（扩展 / userscript 双兼容） ---------------- */
  const hasExtStorage = () => {
    try { return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local; } catch (_) { return false; }
  };

  CXP.store = {
    async get(key) {
      const values = await this.getMany([key]);
      return values[key] ?? null;
    },
    getMany(keys) {
      return new Promise((resolve) => {
        if (hasExtStorage()) {
          try {
            chrome.storage.local.get(keys, (res) => {
              if (chrome.runtime.lastError) resolve({});
              else resolve(res || {});
            });
            return;
          } catch (_) {}
        }
        resolve(Object.fromEntries(keys.map((key) => {
          try { return [key, JSON.parse(localStorage.getItem(key) || 'null')]; }
          catch (_) { return [key, null]; }
        })));
      });
    },
    set(key, value) {
      return new Promise((resolve) => {
        if (hasExtStorage()) {
          try {
            chrome.storage.local.set({ [key]: value }, () => resolve(true));
            return;
          } catch (_) {}
        }
        try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
        resolve(true);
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
    const payload = Object.assign({ __cxp: 1 }, msg);
    const walk = (win, depth) => {
      if (depth > 8) return;
      try { win.postMessage(payload, '*'); } catch (_) {}
      let len = 0;
      try { len = win.frames.length; } catch (_) { return; }
      for (let i = 0; i < len; i++) {
        let child = null;
        try { child = win.frames[i]; } catch (_) { continue; }
        if (child) walk(child, depth + 1);
      }
    };
    try { walk(window.top, 0); } catch (_) { walk(window, 0); }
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
