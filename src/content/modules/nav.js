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
    .filter((el) => CXP.isVisible(el) && el.children.length <= 2);

  /* ---------------- 找入口 ---------------- */
  N.findNext = () => {
    for (let i = 0; i < NEXT_SELECTORS.length; i++) {
      const list = CXP.qa(NEXT_SELECTORS[i]);
      for (let j = 0; j < list.length; j++) {
        if (CXP.isVisible(list[j])) return list[j];
      }
    }

    const byText = textTargets().filter((el) => NEXT_TEXT.test(CXP.text(el)));
    if (byText.length) return byText[0];

    return N.nextFromCatalog();
  };

  /** 目录兜底：当前激活节点的下一个可点节点（跳过章节标题行的容器） */
  N.nextFromCatalog = () => {
    const active = CXP.q('.posCatalog_select .posCatalog_active') ||
      CXP.q('.posCatalog_active') ||
      CXP.q('.catalog_points_blue') ||
      CXP.q('.posCatalog_select.active');

    const anchor = active || CXP.q('.posCatalog_select:last-of-type');
    if (!anchor) return null;

    let item = active
      ? (active.closest('.posCatalog_select') || active.closest('li') || active)
      : null;
    if (!item) return null;

    for (let step = 0; step < 30 && item; step++) {
      item = item.nextElementSibling;
      if (!item || !CXP.isVisible(item)) continue;
      const link = item.querySelector('a[href]');
      if (link && CXP.isVisible(link)) return link;
    }
    return null;
  };

  /* ---------------- 遮罩清理 ---------------- */
  N.clearBlockers = () => {
    const cands = CXP.qa('a, button, span, div, input[type=button]').filter((el) => {
      if (!CXP.isVisible(el)) return false;
      if (!DISMISS_TEXT.test(CXP.text(el))) return false;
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
    const video = CXP.video && CXP.video.el;
    return [
      location.href,
      CXP.text(active),
      CXP.text(title),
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
    N.pending = { reason: reason || '', attempts: 0, nextAt: Date.now() };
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
    N.history.push(Date.now());

    const changed = await waitChanged(before, 4500);
    if (!changed) {
      CXP.log('点击后页面没有变化：可能是 iframe、章节锁定或有弹窗拦着', 'warn');
    }
    return changed;
  };

  /** 每 2s 由 boot 调用：有 pending 且到点就尝试，失败按间隔重试 */
  /* ---------------- 任务点完成即切下一节（覆盖视频/文档/PPT/测验所有类型）----------------
     原先只有"视频播完"一个触发源，PPT 与文档类任务点永远推不动。 */
  const DONE_MARK = '任务点已完成';

  N.doneFiredFor = '';

  N.allTasksDone = () => {
    const blocks = CXP.qa('.ans-attach-ct, .ans-job');
    if (blocks.length) {
      return blocks.every((b) => CXP.text(b).indexOf(DONE_MARK) >= 0);
    }
    // 没有任务点容器时，退化看页面文案（单任务点章节常见）
    return CXP.text(document.body).indexOf(DONE_MARK) >= 0;
  };

  N.watchDone = () => {
    if (!CXP.cfg || !CXP.cfg.enabled || !CXP.cfg.nav.autoNext) return;
    if (CXP.pageKind && CXP.pageKind() !== 'study') return;
    if (!N.allTasksDone()) {
      N.doneFiredFor = '';
      return;
    }

    const key = location.href;
    if (N.doneFiredFor === key) return;
    if (Date.now() - N.startedAt < 4000) return;   // 刚进页面先等 4 秒，避免瞬间连跳

    N.doneFiredFor = key;
    CXP.log('本页任务点已全部完成，准备切下一节');
    N.goNext('task-done');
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