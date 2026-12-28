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
