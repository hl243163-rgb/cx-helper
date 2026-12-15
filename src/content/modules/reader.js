/* CX Helper · 文档/PPT 任务点：自动翻页、滚动与结构扫描
   原先按 URL 关键字（pdf/ppt/doc）判断，学习通的课件却是
   pan-yz.chaoxing.com/m-screen/v2/file_<id>，永远匹配不上，模块形同虚设。
   现在改为按"页面里有没有文档播放器"判断，并提供 scan() 输出真实结构。 */
(() => {
  const CXP = window.CXP;
  if (CXP.__readerReady) return;
  CXP.__readerReady = true;

  const DOC_IFRAME = /pan-yz|m-screen|office|pdf|ppt|document|viewer|ananas\/modules\/pdf/i;
  const PAGING_TEXT = /下一页|下一张|下一节|继续|播放|开始学习/;

  const R = (CXP.reader = { atBottom: false, lastScan: [], scanning: false });
  CXP.doc = R;

  const isStudy = () => (CXP.pageKind ? CXP.pageKind() === 'study' : false);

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

  const scrollables = () => {
    const roots = CXP.qa('.ans-attach-ct, .ans-job, .docArea, #docContainer, .docBox, .txtBox, #content, .content');
    const pool = roots.length ? roots : [document.body];
    const out = [];
    pool.forEach((root) => {
      CXP.qa('div, section, article, main', root).forEach((el) => {
        if (isScrollable(el) && out.indexOf(el) < 0) out.push(el);
      });
    });
    return out;
  };

  /** 只在文档播放器附近找翻页按钮，避免点到别处的"下一页" */
  const pagingButtons = () => {
    const areas = docFrames().length ? docFrames() : scrollables();
    const hosts = areas
      .map((el) => (el.closest ? (el.closest('.ans-attach-ct, .ans-job') || el.parentElement) : null))
      .filter(Boolean);
    const pool = hosts.length ? hosts : [document.body];

    const out = [];
    pool.forEach((host) => {
      CXP.qa('a, button, div[role=button], span', host).forEach((el) => {
        const text = CXP.text(el);
        if (!text || text.length > 8) return;
        if (!PAGING_TEXT.test(text)) return;
        if (out.indexOf(el) < 0) out.push(el);
      });
    });
    return out;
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
    if (!isStudy()) return;

    const boxes = scrollables();
    if (boxes.length) {
      const box = boxes[0];
      const max = box.scrollHeight - box.clientHeight;
      if (max > 40) {
        if (box.scrollTop >= max - 4) {
          R.atBottom = true;
        } else {
          box.scrollTop = Math.min(max, box.scrollTop + (Number(CXP.cfg.reader.scrollStep) || 240));
          R.atBottom = false;
          return;
        }
      }
    }

    // 滚动到底（或本来就没有可滚容器）后，尝试点翻页按钮推进 PPT
    if (!R.atBottom) return;
    const btns = pagingButtons();
    const next = btns.filter((b) => !/上一|返回|退出/.test(CXP.text(b)))[0];
    if (next && !CXP.cooldown('doc-page', 2500)) {
      try { next.click(); } catch (_) {}
      CXP.log('文档任务点：点击「' + CXP.text(next).slice(0, 6) + '」翻页');
    }
  };

  /* ---------------- 结构扫描：把真实 DOM 打出来，便于对症 ---------------- */
  R.scan = () => {
    const lines = [];
    lines.push('页面：' + (CXP.pageKind ? CXP.pageKind() : '?') + ' · ' + location.href.replace(/^https?:\/\//, '').slice(0, 90));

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

    const boxes = scrollables();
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

    const btns = pagingButtons();
    lines.push('翻页按钮：' + (btns.length
      ? btns.slice(0, 5).map((b) => '「' + CXP.text(b).slice(0, 6) + '」' + describe(b)).join(' ')
      : '无'));

    R.lastScan = lines;
    lines.forEach((l) => CXP.log('[扫描] ' + l));
    return lines;
  };

  setInterval(() => {
    if (!CXP.cooldown('reader-tick', 300)) return;
    try { R.tick(); } catch (_) {}
  }, 200);
})();