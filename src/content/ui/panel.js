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
