/* CX Helper · 章节导航：定位“下一节”入口并安全点击（带冷却与生效校验） */
(() => {
  const CXP = window.CXP;
  if (CXP.__navReady) return;
  CXP.__navReady = true;

  const N = (CXP.nav = { count: 0, lastReason: '' });

  const NEXT_SELECTORS = [
    '#prevNextFocusNext',
    '.prev_next a.next',
    '.prev_next .next',
    'a.nextChapter',
    '.nextChapter',
    '#nextChapter',
    '.studyPrevNext .next',
    '.orientationright .next'
  ];

  const textTargets = () => CXP.qa('a, button, div, span, li, input[type=button]')
    .filter((el) => CXP.isVisible(el) && el.children.length <= 2);

  const NEXT_TEXT = /^(下一节|下一章|下一个|下一讲|下一课|下一关|下一单元|下一任务点|下一节内容)$/;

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

  /** 目录兜底：当前激活节点的下一个可点节点 */
  N.nextFromCatalog = () => {
    const active = CXP.q('.posCatalog_select .posCatalog_active') || CXP.q('.posCatalog_active') || CXP.q('.catalog_points_blue');
    if (!active) return null;
    const item = active.closest('.posCatalog_select') || active.closest('li') || active;
    let sib = item.nextElementSibling;
    while (sib && !CXP.isVisible(sib)) sib = sib.nextElementSibling;
    if (!sib) return null;
    return sib.querySelector('a') || sib;
  };

  N.goNext = async (reason) => {
    if (!CXP.cfg || !CXP.cfg.enabled || !CXP.cfg.nav.autoNext) return false;

    const gap = Math.max(8000, Number(CXP.cfg.nav.delayMs) || 6000);
    if (!CXP.cooldown('nav-next', gap)) {
      CXP.log('自动下一节冷却中（' + Math.round(gap / 1000) + 's）');
      return false;
    }
    if (N.count >= (Number(CXP.cfg.nav.maxPerHour) || 60)) {
      CXP.log('已达单页自动切换上限，停止自动跳转', 'warn');
      return false;
    }

    const el = N.findNext();
    if (!el) {
      CXP.log('未找到“下一节”入口，请检查页面是否在章节列表内', 'warn');
      return false;
    }

    const beforeHref = location.href;
    const activeBefore = CXP.text(CXP.q('.posCatalog_active') || document.body).slice(0, 60);

    CXP.log('自动切换下一节（' + (reason || '触发') + '）');
    try { el.scrollIntoView({ block: 'center' }); } catch (_) {}
    el.click();
    N.count++;
    N.lastReason = reason || '';

    await CXP.sleep(3000);

    const changed = location.href !== beforeHref ||
      CXP.text(CXP.q('.posCatalog_active') || document.body).slice(0, 60) !== activeBefore;

    if (!changed) {
      CXP.log('点击后页面未变化：可能位于 iframe、章节已锁定或需手动确认', 'warn');
    }
    return changed;
  };
})();
