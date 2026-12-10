/* CX Helper · 阅读类任务点：文档/PPT/PDF 阅读器缓慢自动滚动（默认关闭） */
(() => {
  const CXP = window.CXP;
  if (CXP.__readerReady) return;
  CXP.__readerReady = true;

  const READER_URL = /pdf|ppt|doc|reader|book|office|document/i;

  const R = (CXP.reader = { atBottom: false });

  R.stripDrop = () => {
    // 少数阅读器用 #panView 这种内部滚动容器，优先取它
    const inner = CXP.q('#panView, .panView, .viewer-container, .doc-viewer');
    return inner || null;
  };

  R.tick = () => {
    if (!CXP.cfg || !CXP.cfg.enabled || !CXP.cfg.reader.autoScroll) return;
    if (!READER_URL.test(location.href)) return;

    const box = R.stripDrop();
    if (box) {
      const max = box.scrollHeight - box.clientHeight;
      if (max <= 100) return;
      if (box.scrollTop >= max - 4) { R.atBottom = true; return; }
      box.scrollTop += Number(CXP.cfg.reader.scrollStep) || 12;
      return;
    }

    const doc = document.scrollingElement || document.documentElement;
    if (!doc) return;
    const max = doc.scrollHeight - window.innerHeight;
    if (max <= 150) return;
    if (doc.scrollTop >= max - 4) { R.atBottom = true; return; }
    window.scrollBy(0, Number(CXP.cfg.reader.scrollStep) || 12);
  };

  setInterval(() => {
    if (!CXP.cooldown('reader-tick', 110)) return;
    try { R.tick(); } catch (_) {}
  }, 100);
})();
