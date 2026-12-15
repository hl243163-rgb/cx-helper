/* CX Helper · 启动入口：加载配置与题库 → 挂面板 → 各模块轮询 → 批量采集续跑 */
(async () => {
  const CXP = window.CXP;
  if (CXP.__booted) return;
  CXP.__booted = true;

  await CXP.loadCfg();
  await CXP.bank.load();

  /* 其它上下文（设置页裁决冲突、批量采集写库）改动后热重载题库 */
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local') return;
        if (!changes.cx_bank && !changes.cx_bank_off) return;
        if (!CXP.cooldown('bank-reload', 1200)) return;
        const p = CXP.bank.load();
        if (p && typeof p.catch === 'function') p.catch(() => {});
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
    if (!String(CXP.cfg.ai.apiKey || '').trim()) {
      CXP.log('AI 已开启但 API Key 为空：题目只会在本地题库/外部题库里找，未命中就直接跳过。' +
        '去设置页填 Key（DeepSeek: https://api.deepseek.com/v1 + deepseek-chat）', 'error');
    } else if (CXP.cfg.bank && CXP.cfg.bank.enabled !== false) {
      CXP.log('提示：本地题库仍参与匹配，题库里的错误答案会优先于 AI。题库内容不可靠时，' +
        '到设置页把「启用本地题库」关掉', 'warn');
    }
  } else {
    CXP.log('AI 兜底未开启：题库没命中的题会被跳过（设置页可开）', 'warn');
  }

  /* 视频循环：1.5s 一次 */
  setInterval(() => {
    try {
      const p = CXP.video.tick();
      if (p && typeof p.catch === 'function') p.catch((e) => CXP.log('video 异常：' + e.message, 'error'));
    } catch (e) {
      CXP.log('video 异常：' + e.message, 'error');
    }
  }, 1500);

  /* 测验循环：2.5s 一次，异步渲染的题型也能捕到 */
  setInterval(() => {
    try {
      const p = CXP.quiz.tick();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {}
  }, 2500);

  /* 章节导航重试循环：2s 一次，只有存在待处理请求时才真正干活 */
  setInterval(() => {
    try {
      if (!CXP.nav) return;
      const p = CXP.nav.tick();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {}
  }, 2000);

  /* 任务点完成监测：PPT/文档/测验类任务点没有"视频播完"事件，
     靠这条循环在所有任务点都显示已完成时切下一节 */
  setInterval(() => {
    try {
      if (CXP.nav && CXP.nav.watchDone) CXP.nav.watchDone();
    } catch (_) {}
  }, 3000);

  /* 顶层指令：切章、复核定位、批量标黄、答题/提交 */
  window.addEventListener('message', (e) => {
    const d = e.data;
    if (!d || d.__cxp !== 1) return;
    if (d.type !== 'cmd') return;
    if (d.cmd === 'next' && CXP.nav) CXP.nav.goNext(d.reason || 'remote', { task: d.task });
    if (d.cmd === 'scroll' && CXP.quiz) CXP.quiz.scrollTo(d.idx);
    if (d.cmd === 'mark' && CXP.quiz) CXP.quiz.markAll(d.idx || []);
    if (d.cmd === 'unmark' && CXP.quiz) CXP.quiz.clearMarks();
    if (d.cmd === 'solve' && CXP.quiz) CXP.quiz.runNow();
    if (d.cmd === 'submit' && CXP.quiz) CXP.quiz.submitNow();
    if (d.cmd === 'scan' && CXP.reader) { try { CXP.reader.scan(); } catch (_) {} }
  });

  /* 来自设置页的指令（批量采集 / 立即答题） */
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((msg, sender, respond) => {
        if (!msg || !msg.type) return;
        if (!CXP.collector) return;

        if (msg.type === 'cx_batch_start') {
          CXP.collector.batch.start().then((n) => respond({ ok: n > 0, n: n })).catch((e) => respond({ ok: false, error: e.message }));
          return true;
        }
        if (msg.type === 'cx_batch_stop') {
          CXP.collector.batch.stop().then(() => respond({ ok: true })).catch(() => respond({ ok: false }));
          return true;
        }
        if (msg.type === 'cx_quiz_run') {
          if (CXP.quiz) CXP.quiz.runNow();
          respond({ ok: true });
          return true;
        }
        if (msg.type === 'cx_todo_retry') {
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
