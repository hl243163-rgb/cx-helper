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