/* CX Helper · 设置页逻辑（popup 与 options 共用同一份页面） */
(() => {
  const $ = (id) => document.getElementById(id);

  const PATH_IDS = [
    'enabled',
    'video.autoPlay', 'video.muted', 'video.speed', 'video.skipIntroSec', 'video.minTaskDurationSec', 'video.onlyTaskPoint', 'video.quizAuto', 'video.guessOnMiss',
    'nav.autoNext', 'nav.delayMs', 'nav.maxRetries', 'nav.retryDelayMs',
    'quiz.autoAnswer', 'quiz.autoSubmit', 'quiz.submitOnlyWhenSolved', 'quiz.submitAnyway', 'quiz.submitWaitSeconds',
    'reader.autoScroll',
    'exam.guard', 'exam.autoAnswer',
    'ai.enabled', 'ai.provider', 'ai.baseUrl', 'ai.apiKey', 'ai.model', 'ai.batchSize',
    'tiku.enabled', 'tiku.url', 'tiku.method', 'tiku.body',
    'bank.enabled', 'bank.preferNew',
    'fuzzyThreshold'
  ];

  const clone = (o) => JSON.parse(JSON.stringify(o));

  const deepMerge = (base, patch) => {
    if (!patch || typeof patch !== 'object') return base;
    Object.keys(patch).forEach((k) => {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
      const v = patch[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        base[k] = deepMerge(base[k] && typeof base[k] === 'object' ? base[k] : {}, v);
      } else base[k] = v;
    });
    return base;
  };

  const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  const setPath = (obj, path, val) => {
    const ks = path.split('.');
    const last = ks.pop();
    const t = ks.reduce((o, k) => (o[k] = o[k] || {}), obj);
    t[last] = val;
  };

  /* ---------------- 扩展 API 降级封装 ---------------- */
  const hasChrome = () => typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;

  const store = {
    readCfg() {
      return new Promise((resolve) => {
        if (hasChrome()) {
          chrome.storage.local.get(['cx_cfg'], (r) => resolve((r && r.cx_cfg) || null));
          return;
        }
        try { resolve(JSON.parse(localStorage.getItem('cx_cfg') || 'null')); } catch (_) { resolve(null); }
      });
    },
    writeCfg(value) {
      return new Promise((resolve) => {
        if (hasChrome()) {
          chrome.storage.local.set({ cx_cfg: value }, () => resolve(true));
          return;
        }
        try { localStorage.setItem('cx_cfg', JSON.stringify(value)); } catch (_) {}
        resolve(true);
      });
    }
  };

  let cfg = clone(window.CX_DEFAULTS);

  /** 直接在用户手势中请求权限，避免前置 await 丢失 user gesture；已授权时浏览器会直接返回 true */
  const ensureOrigin = async (url) => {
    let origin;
    try { origin = new URL(url).origin; } catch (_) { return false; }
    if (!(typeof chrome !== 'undefined' && chrome.permissions)) return true;
    const pattern = origin + '/*';
    try {
      return await chrome.permissions.request({ origins: [pattern] });
    } catch (_) {
      try { return await chrome.permissions.contains({ origins: [pattern] }); } catch (_2) { return false; }
    }
  };

  const setAiResult = (text, kind) => {
    const el = $('aiResult');
    if (!el) return;
    el.textContent = text;
    el.className = 'hint' + (kind ? ' ' + kind : '');
  };

  const setTikuResult = (text, kind) => {
    const el = $('tikuResult');
    if (!el) return;
    el.textContent = text;
    el.className = 'hint' + (kind ? ' ' + kind : '');
  };

  const setBatchInfo = (text, kind) => {
    const el = $('batchInfo');
    if (!el) return;
    el.textContent = text;
    el.className = 'hint' + (kind ? ' ' + kind : '');
  };

  const download = (text, filename) => {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const PROVIDERS = window.CX_PROVIDERS || {};

  const fillProviderOptions = () => {
    const sel = $('ai.provider');
    if (!sel) return;
    sel.innerHTML = Object.keys(PROVIDERS)
      .map((k) => '<option value="' + k + '">' + PROVIDERS[k].label + '</option>')
      .join('');
  };

  const refreshSpeed = () => {
    $('speedVal').textContent = Number(cfg.video.speed).toFixed(2).replace(/\.?0+$/, '') + 'x';
  };

  /* ---------------- 题库 / 课程 ---------------- */
  const refreshBank = () => {
    const list = CXP.bank.courses();
    $('bankCount').textContent = CXP.bank.items.length;
    $('pendingCount').textContent = CXP.bank.pending.length;
    $('courseTotal').textContent = CXP.bank.items.length;
    $('courseCount').textContent = list.length;
    renderCourses(list);
    renderConflicts();
  };

  const renderCourses = (list) => {
    const box = $('courseList');
    if (!box) return;
    box.innerHTML = '';

    if (!list.length) {
      box.innerHTML = '<p class="hint">还没有题库，先导入 JSON 或点面板「抓答案」。</p>';
      return;
    }

    list.forEach((c) => {
      const row = document.createElement('div');
      row.className = 'course-row';

      const label = document.createElement('label');
      label.className = 'course-name';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = c.enabled;
      if (!c.name) {
        cb.disabled = true;
        cb.title = '未分类题库始终参与匹配，如需停用全部本地题库请关闭上方「启用本地题库」';
      } else {
        cb.addEventListener('change', async () => {
          await CXP.bank.setCourseEnabled(c.name, cb.checked);
        });
      }

      const name = document.createElement('span');
      name.textContent = c.label + ' · ' + c.count + ' 条';

      label.appendChild(cb);
      label.appendChild(name);

      const exp = document.createElement('button');
      exp.className = 'mini';
      exp.textContent = '导出';
      exp.addEventListener('click', () => {
        download(CXP.bank.exportJson(c.name), 'cx-bank-' + (c.label || 'uncat') + '.json');
      });

      const del = document.createElement('button');
      del.className = 'mini danger';
      del.textContent = '删';
      del.addEventListener('click', async () => {
        if (del.dataset.armed) {
          await CXP.bank.removeCourse(c.name);
          refreshBank();
          return;
        }
        del.dataset.armed = '1';
        del.textContent = '确定?';
        setTimeout(() => {
          delete del.dataset.armed;
          del.textContent = '删';
        }, 2500);
      });

      row.appendChild(label);
      row.appendChild(exp);
      row.appendChild(del);
      box.appendChild(row);
    });
  };

  /* ---------------- 配置项绑定 ---------------- */
  const syncInputs = () => {
    PATH_IDS.forEach((path) => {
      const el = $(path);
      if (!el) return;
      const val = getPath(cfg, path);
      if (el.type === 'checkbox') el.checked = !!val;
      else el.value = val == null ? '' : val;
    });
    refreshSpeed();
    document.body.classList.toggle('off', !cfg.enabled);
  };

  const bind = () => {
    syncInputs();
    PATH_IDS.forEach((path) => {
      const el = $(path);
      if (!el) return;

      const ev = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input';

      el.addEventListener(ev, async () => {
        let v = el.type === 'checkbox' ? el.checked : el.value;
        if (el.type === 'number' || el.type === 'range') v = Number(v);
        if (path === 'fuzzyThreshold') v = Math.min(1, Math.max(0.5, Number(v) || 0.82));
        if (path === 'ai.batchSize') v = Math.min(10, Math.max(1, Number(v) || 6));

        setPath(cfg, path, v);
        if (path === 'enabled') document.body.classList.toggle('off', !v);
        if (path === 'video.speed') refreshSpeed();
        if (path === 'exam.guard' && v) setAiResult('');

        if (path === 'ai.provider') {
          const preset = PROVIDERS[v] || {};
          if (preset.baseUrl) {
            cfg.ai.baseUrl = preset.baseUrl;
            cfg.ai.model = preset.model;
            if ($('ai.baseUrl')) $('ai.baseUrl').value = preset.baseUrl;
            if ($('ai.model')) $('ai.model').value = preset.model;
          }
          let ok = true;
          if (cfg.ai.enabled && cfg.ai.baseUrl) ok = await ensureOrigin(cfg.ai.baseUrl);
          await store.writeCfg(cfg);
          if (cfg.ai.enabled) {
            setAiResult(ok ? '已切换到 ' + preset.label + '，记得填 Key' : '未获得 ' + cfg.ai.baseUrl + ' 的访问授权', ok ? 'ok' : 'err');
          }
          return;
        }

        if (path === 'ai.enabled' && v) {
          const ok = await ensureOrigin(cfg.ai.baseUrl);
          await store.writeCfg(cfg);
          setAiResult(ok ? '已授权 ' + cfg.ai.baseUrl : '未获得该域名访问授权，AI 兜底会失败', ok ? 'ok' : 'err');
          return;
        }

        if (path === 'tiku.enabled' && v) {
          const ok = await ensureOrigin(cfg.tiku.url);
          await store.writeCfg(cfg);
          setTikuResult(ok ? '已授权 ' + cfg.tiku.url : '未获得该接口域名的访问授权', ok ? 'ok' : 'err');
          return;
        }

        await store.writeCfg(cfg);
      });

      // URL 输入框只在失焦/回车（change）时申请权限，避免每敲一个字符就弹授权框
      if (path === 'ai.baseUrl') {
        el.addEventListener('change', async () => {
          if (!cfg.ai.enabled || !cfg.ai.baseUrl) return;
          const ok = await ensureOrigin(cfg.ai.baseUrl);
          setAiResult(ok ? '已授权 ' + cfg.ai.baseUrl : '未获得该域名访问授权，AI 兜底会失败', ok ? 'ok' : 'err');
        });
      }
      if (path === 'tiku.url') {
        el.addEventListener('change', async () => {
          if (!cfg.tiku.enabled || !cfg.tiku.url) return;
          const ok = await ensureOrigin(cfg.tiku.url);
          setTikuResult(ok ? '已授权 ' + cfg.tiku.url : '未获得该接口域名的访问授权', ok ? 'ok' : 'err');
        });
      }
    });
  };

  /* ---------------- 题库导入导出 ---------------- */
  const bindBank = () => {
    $('importFile').addEventListener('click', () => $('fileInput').click());

    $('fileInput').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const text = await file.text();
      const nameFromFile = file.name.replace(/\.[^.]+$/, '');
      const inputCourse = ($('importCourse') && $('importCourse').value.trim()) || '';
      const n = await CXP.bank.import(text, {
        forceCourse: inputCourse,
        course: nameFromFile,
        preferNew: !!(cfg.bank && cfg.bank.preferNew)
      });
      refreshBank();
      setAiResult('文件导入：写入 ' + n + ' 条（课程 ' + (inputCourse || nameFromFile) + '）', 'ok');
      e.target.value = '';
    });

    $('importText').addEventListener('click', async () => {
      const text = $('bankText').value.trim();
      if (!text) return setAiResult('请先粘贴题库内容', 'err');
      const inputCourse = ($('importCourse') && $('importCourse').value.trim()) || '';
      const n = await CXP.bank.import(text, {
        forceCourse: inputCourse,
        preferNew: !!(cfg.bank && cfg.bank.preferNew)
      });
      refreshBank();
      $('bankText').value = '';
      setAiResult('写入 ' + n + ' 条，当前共 ' + CXP.bank.items.length + ' 条', 'ok');
    });

    $('exportBank').addEventListener('click', () => {
      download(CXP.bank.exportJson(), 'cx-bank-all-' + new Date().toISOString().slice(0, 10) + '.json');
    });

    $('copyPending').addEventListener('click', async () => {
      const text = CXP.bank.exportPendingText() || '暂无待补题目';
      try {
        await navigator.clipboard.writeText(text);
        setAiResult('待补题目已复制到剪贴板', 'ok');
      } catch (_) {
        $('bankText').value = text;
        setAiResult('剪贴板不可用，已填入下方文本框', 'err');
      }
    });

    let armed = false;
    $('clearBank').addEventListener('click', async () => {
      if (!armed) {
        armed = true;
        $('clearBank').textContent = '再点一次确认清空';
        setTimeout(() => { armed = false; $('clearBank').textContent = '清空题库'; }, 3500);
        return;
      }
      armed = false;
      $('clearBank').textContent = '清空题库';
      await CXP.bank.clear();
      refreshBank();
      setAiResult('题库已清空', 'ok');
    });
  };

  /* ---------------- AI 自检 ---------------- */
  const bindAi = () => {
    $('aiTest').addEventListener('click', async () => {
      if (!cfg.ai.enabled) return setAiResult('请先打开「启用」开关', 'err');
      if (!cfg.ai.apiKey) return setAiResult('请填写 API Key', 'err');
      if (!(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage)) {
        return setAiResult('需要以扩展方式加载后才能测试 AI', 'err');
      }

      setAiResult('测试中…');
      const ok = await ensureOrigin(cfg.ai.baseUrl);
      if (!ok) return setAiResult('未获得 ' + cfg.ai.baseUrl + ' 的访问授权', 'err');
      await store.writeCfg(cfg);

      let res = null;
      try {
        res = await chrome.runtime.sendMessage({
          type: 'cx_ai_answer',
          payload: {
            questions: [{
              i: 1,
              question: 'Python 中用于定义函数的关键字是哪一个？',
              kind: '单选',
              options: ['A. def', 'B. func', 'C. function', 'D. lambda']
            }]
          }
        });
      } catch (e) {
        return setAiResult('后台无响应：' + e.message, 'err');
      }

      if (!res) return setAiResult('后台无响应（service worker 可能未唤醒）', 'err');
      if (res.error) return setAiResult('失败：' + res.error, 'err');
      setAiResult('成功 · ' + (res.model || cfg.ai.model) + ' → ' + res.answer, 'ok');
    });
  };

  /* ---------------- 外部题库接口自检 ---------------- */
  const bindTiku = () => {
    $('tikuTest').addEventListener('click', async () => {
      if (!cfg.tiku.enabled) return setTikuResult('请先打开「启用」开关', 'err');
      if (!cfg.tiku.url) return setTikuResult('请填写接口地址', 'err');
      if (!(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage)) {
        return setTikuResult('需要以扩展方式加载后才能测试接口', 'err');
      }

      setTikuResult('测试中…');
      const ok = await ensureOrigin(cfg.tiku.url);
      if (!ok) return setTikuResult('未获得 ' + cfg.tiku.url + ' 的访问授权', 'err');
      await store.writeCfg(cfg);

      let res = null;
      try {
        res = await chrome.runtime.sendMessage({
          type: 'cx_tiku_query',
          payload: { question: 'HTTP 协议默认使用的端口号是', type: '填空' }
        });
      } catch (e) {
        return setTikuResult('后台无响应：' + e.message, 'err');
      }

      if (!res) return setTikuResult('后台无响应（service worker 可能未唤醒）', 'err');
      if (res.error) return setTikuResult('失败：' + res.error, 'err');
      setTikuResult('成功，返回答案：' + res.answer, 'ok');
    });
  };

  /* ---------------- 采集待办 ---------------- */
  const readTodo = () => new Promise((resolve) => {
    if (hasChrome()) {
      chrome.storage.local.get(['cx_todo'], (r) => resolve(Array.isArray(r && r.cx_todo) ? r.cx_todo : []));
      return;
    }
    try { resolve(JSON.parse(localStorage.getItem('cx_todo') || '[]')); } catch (_) { resolve([]); }
  });

  const writeTodo = (list) => new Promise((resolve) => {
    if (hasChrome()) {
      chrome.storage.local.set({ cx_todo: list }, () => resolve(true));
      return;
    }
    try { localStorage.setItem('cx_todo', JSON.stringify(list)); } catch (_) {}
    resolve(true);
  });

  const renderTodo = (list) => {
    const box = $('todoList');
    if (!box) return;
    $('todoCount').textContent = list.length;
    box.innerHTML = '';

    if (!list.length) {
      box.innerHTML = '<p class="hint">暂无待办，题库很干净。</p>';
      return;
    }

    list.slice(-20).reverse().forEach((t) => {
      const row = document.createElement('div');
      row.className = 'course-row';

      const name = document.createElement('span');
      name.className = 'todo-name';
      name.textContent = (t.course ? '[' + t.course + '] ' : '') + (t.title || t.key || t.url);
      name.title = t.url;

      const open = document.createElement('button');
      open.className = 'mini';
      open.textContent = '打开';
      open.addEventListener('click', () => {
        if (typeof chrome !== 'undefined' && chrome.tabs) chrome.tabs.create({ url: t.url });
        else window.open(t.url, '_blank');
      });

      const del = document.createElement('button');
      del.className = 'mini danger';
      del.textContent = '删';
      del.addEventListener('click', async () => {
        const list2 = (await readTodo()).filter((x) => x.key !== t.key);
        await writeTodo(list2);
        renderTodo(list2);
      });

      row.appendChild(name);
      row.appendChild(open);
      row.appendChild(del);
      box.appendChild(row);
    });
  };

  const refreshTodo = async () => renderTodo(await readTodo());

  const bindTodo = () => {
    if ($('todoRetry')) {
      $('todoRetry').addEventListener('click', async () => {
        const res = await sendToTab({ type: 'cx_todo_retry' });
        setBatchInfo(res.ok ? '重跑待办：队列 ' + res.n + ' 页' : '重跑失败：' + (res.error || '请在学习通页面使用'), res.ok ? 'ok' : 'err');
      });
    }

    if ($('todoClear')) {
      $('todoClear').addEventListener('click', async () => {
        await writeTodo([]);
        renderTodo([]);
        setBatchInfo('待办已清空');
      });
    }

    refreshTodo();
  };

  /* ---------------- 题库冲突 ---------------- */
  const renderConflicts = () => {
    const box = $('conflictList');
    if (!box) return;

    const list = (CXP.bank && CXP.bank.conflicts) || [];
    $('conflictCount').textContent = list.length;
    box.innerHTML = '';

    if (!list.length) {
      box.innerHTML = '<p class="hint">没有冲突，题库很干净。</p>';
      return;
    }

    list.map((c, i) => ({ c: c, i: i })).slice(-30).reverse().forEach((entry) => {
      const c = entry.c;
      const row = document.createElement('div');
      row.className = 'course-row conflict-row';

      const q = document.createElement('span');
      q.className = 'conflict-q';
      q.title = c.q;
      q.innerHTML = '';
      q.appendChild(document.createTextNode(c.q.length > 42 ? c.q.slice(0, 42) + '…' : c.q));
      const diff = document.createElement('em');
      diff.textContent = ' 旧 ' + c.oldAnswer + ' → 新 ' + c.newAnswer;
      q.appendChild(diff);

      const useNew = document.createElement('button');
      useNew.className = 'mini';
      useNew.textContent = '用新';
      useNew.addEventListener('click', async () => {
        useNew.disabled = true;
        keepOld.disabled = true;
        await CXP.bank.resolveConflict(entry.i, true);
        refreshBank();
      });

      const keepOld = document.createElement('button');
      keepOld.className = 'mini danger';
      keepOld.textContent = '留旧';
      keepOld.addEventListener('click', async () => {
        useNew.disabled = true;
        keepOld.disabled = true;
        await CXP.bank.resolveConflict(entry.i, false);
        renderConflicts();
      });

      row.appendChild(q);
      row.appendChild(useNew);
      row.appendChild(keepOld);
      box.appendChild(row);
    });
  };

  const bindConflicts = () => {
    if ($('conflictNew')) {
      $('conflictNew').addEventListener('click', async () => {
        const n = await CXP.bank.resolveAllConflicts(true);
        renderConflicts();
        refreshBank();
        setAiResult('已采用新答案 ' + n + ' 条', 'ok');
      });
    }
    if ($('conflictOld')) {
      $('conflictOld').addEventListener('click', async () => {
        await CXP.bank.resolveAllConflicts(false);
        renderConflicts();
        setAiResult('已保留旧答案，冲突清单清空', 'ok');
      });
    }
    if ($('conflictExport')) {
      $('conflictExport').addEventListener('click', () => {
        download(CXP.bank.exportConflicts(), 'cx-conflicts-' + new Date().toISOString().slice(0, 10) + '.json');
      });
    }
    renderConflicts();
  };

  /* ---------------- 批量采集 ---------------- */
  const targetTab = () => new Promise((resolve) => {
    if (!(typeof chrome !== 'undefined' && chrome.tabs)) return resolve(null);
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const cur = (tabs && tabs[0]) || null;
      if (cur && cur.url && /chaoxing\.com|\.edu\.cn/i.test(cur.url)) return resolve(cur);
      // 选项页在独立标签页打开时，当前活动标签就是设置页本身；改找最近访问的学习通标签页
      chrome.tabs.query({ url: ['*://*.chaoxing.com/*', '*://*.edu.cn/*'] }, (list) => {
        if (!list || !list.length) return resolve(cur);
        list.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
        resolve(list[0]);
      });
    });
  });

  const sendToTab = (msg) => new Promise((resolve) => {
    targetTab().then((tab) => {
      if (!tab) return resolve({ ok: false, error: '没有找到学习通标签页' });
      try {
        chrome.tabs.sendMessage(tab.id, msg, { frameId: 0 }, (res) => {
          const err = chrome.runtime.lastError;
          resolve(err ? { ok: false, error: err.message } : (res || { ok: false, error: '无响应' }));
        });
      } catch (e) {
        resolve({ ok: false, error: e.message });
      }
    });
  });

  const refreshBatch = async () => {
    if (!hasChrome()) return;
    chrome.storage.local.get(['cx_batch'], (r) => {
      const st = r && r.cx_batch;
      if (st && st.urls && st.urls.length) {
        setBatchInfo('进行中：' + st.i + ' / ' + st.urls.length + ' 页，已入库 ' + (st.added || 0) + ' 题（停止后可随时回列表页重开）');
      } else if (!/进行中/.test($('batchInfo').textContent)) {
        setBatchInfo('在「作业 / 考试列表」页启动：自动逐页打开回看页，抽取正确答案按课程入库，完成后自动回列表页。');
      }
    });
  };

  const bindBatch = () => {
    $('batchStart').addEventListener('click', async () => {
      setBatchInfo('正在启动…');
      const res = await sendToTab({ type: 'cx_batch_start' });
      if (res.ok) setBatchInfo('已启动：队列 ' + res.n + ' 页，正在进入第 1 页');
      else setBatchInfo('启动失败：' + (res.error || '请在作业/测验列表页使用'), 'err');
    });

    $('batchStop').addEventListener('click', async () => {
      const res = await sendToTab({ type: 'cx_batch_stop' });
      setBatchInfo(res.ok ? '已停止（已入库题目保留）' : '停止失败：' + (res.error || '当前页面无采集模块'), res.ok ? 'ok' : 'err');
    });

    refreshBatch();
    setInterval(refreshBatch, 1500);
  };

  /* ---------------- 其他 ---------------- */
  const bindMisc = () => {
    $('openTab').addEventListener('click', () => {
      if (typeof chrome !== 'undefined' && chrome.tabs) {
        chrome.tabs.create({ url: chrome.runtime.getURL('src/popup/popup.html') });
      } else {
        window.open(location.href, '_blank');
      }
    });

    let armed = false;
    $('resetCfg').addEventListener('click', async () => {
      if (!armed) {
        armed = true;
        $('resetCfg').textContent = '再点一次确认重置';
        setTimeout(() => { armed = false; $('resetCfg').textContent = '恢复默认设置'; }, 3500);
        return;
      }
      armed = false;
      $('resetCfg').textContent = '恢复默认设置';
      cfg = clone(window.CX_DEFAULTS);
      await store.writeCfg(cfg);
      location.reload();
    });
  };

  /* ---------------- 启动 ---------------- */
  (async () => {
    /* 只有作为「选项页标签」打开时才铺宽；popup 内固定 400px。
       chrome.tabs.getCurrent 在 popup 里拿不到 tab，在标签页里能拿到。 */
    try {
      if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.getCurrent) {
        chrome.tabs.getCurrent((tab) => { if (tab) document.body.classList.add('tab'); });
      }
    } catch (_) {}

    const saved = await store.readCfg();
    cfg = deepMerge(clone(window.CX_DEFAULTS), saved || {});

    fillProviderOptions();
    bind();
    bindBank();
    bindAi();
    bindTiku();
    bindBatch();
    bindMisc();

    await CXP.bank.load();
    refreshBank();
    bindTodo();
    bindConflicts();

    /* 其它上下文（悬浮面板、页面采集、AI 回写）改了配置/题库/待办，这里跟着刷新 */
    if (hasChrome() && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local') return;
        if (changes.cx_cfg && changes.cx_cfg.newValue) {
          cfg = deepMerge(clone(window.CX_DEFAULTS), changes.cx_cfg.newValue || {});
          syncInputs();
        }
        if (changes.cx_todo) refreshTodo();
        if (CXP.bank.applyStorageChanges(changes)) {
          renderConflicts();
          refreshBank();
        }
      });
    }

    document.body.classList.toggle('off', !cfg.enabled);
    $('ver').textContent = 'v' + (CXP.VERSION || '1.3.0');
  })();
})();
