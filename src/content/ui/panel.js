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
