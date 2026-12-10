/* CX Helper · 测验/作业模块：两遍求解（题库+外部接口 → AI 批量）→ 自动勾选/填空 → 提交 */
(() => {
  const CXP = window.CXP;
  if (CXP.__quizReady) return;
  CXP.__quizReady = true;

  const Q = (CXP.quiz = { running: false, done: false, total: 0, answered: 0, exam: false });

  /** 考试页判定：URL 特征 + 页面特征（“交卷”按钮是作业页没有的） */
  const isExamPage = () => {
    if (/\/exam\/test|\/mooc2\/exam|\/exam-ans\/exam|\/exam\/start/i.test(location.href)) return true;
    if (CXP.pickVisible(['#examTitle', '.examTitle', '.exam-timer', '#examTime', '.examPaper', '.exam-paper', '#examPaper'])) return true;
    const txt = CXP.text(document.body).slice(0, 800);
    return /交卷/.test(txt) && !!CXP.q('.questionLi, .TiMu');
  };

  const Q_SELECTORS = [
    '.questionLi',
    '.TiMu',
    '#questionList .questionLi',
    '.question-list .questionLi',
    '.mark_item'
  ];

  const findQuestions = () => {
    for (let i = 0; i < Q_SELECTORS.length; i++) {
      const list = CXP.qa(Q_SELECTORS[i]);
      if (list.length) return list;
    }
    return [];
  };

  const readTitle = (li) => {
    const el = CXP.q('.Zy_TItle, .mark_name, .timu, h3', li);
    return CXP.text(el) || CXP.text(li).slice(0, 300);
  };

  const readType = (li, rawTitle) => {
    const t = rawTitle || '';
    if (/多选|不定项/.test(t)) return '多选';
    if (/判断/.test(t)) return '判断';
    if (/填空/.test(t)) return '填空';
    if (/简答|论述|名词解释|分析题/.test(t)) return '简答';
    if (/单选/.test(t)) return '单选';

    if (CXP.qa('input[type=checkbox]', li).length) return '多选';
    const radios = CXP.qa('input[type=radio]', li);
    if (radios.length) {
      const txt = CXP.text(li);
      if (radios.length === 2 && /对|错|正确|错误/.test(txt)) return '判断';
      return '单选';
    }
    if (CXP.qa('input[type=text], textarea', li).length) return '填空';
    return '未知';
  };

  /* ---------------- 选项识别：兼容 input / div 两种皮肤 ---------------- */
  const letterOf = (el, fallbackIndex) => {
    const fallback = String.fromCharCode(65 + fallbackIndex);
    if (!el) return fallback;
    const marker = el.querySelector('.num_option, .circle, .opt-letter, .num, i, em, b');
    const cands = [CXP.text(marker), CXP.text(el).slice(0, 4)];
    for (let i = 0; i < cands.length; i++) {
      const m = String(cands[i] || '').match(/^\s*([A-Ha-h])(?=[、.．)）:：\s]|$)/);
      if (m) return m[1].toUpperCase();
    }
    return fallback;
  };

  const fromInputs = (li) => {
    const inputs = CXP.qa('input[type=radio], input[type=checkbox]', li).filter((i) => !i.disabled);
    if (!inputs.length) return [];
    return inputs.map((input, i) => {
      const holder = input.closest('.answerBg') || input.closest('li') || input.closest('label') || input.parentElement;
      return { input: input, el: holder || input, letter: letterOf(holder, i), text: CXP.text(holder) };
    });
  };

  const fromBlocks = (li, sel) => {
    const nodes = CXP.qa(sel, li).filter((el) => CXP.isVisible(el) && CXP.text(el).length > 1);
    if (nodes.length < 2) return [];
    return nodes.map((el, i) => ({
      input: el.querySelector('input[type=radio], input[type=checkbox]'),
      el: el,
      letter: letterOf(el, i),
      text: CXP.text(el)
    }));
  };

  /** 逐级降级：input → .answerBg → .answerList li → ul.Zy_ulTop li → 普通 ul > li */
  const readOptions = (li) => {
    const strategies = [
      () => fromInputs(li),
      () => fromBlocks(li, '.answerBg'),
      () => fromBlocks(li, '.answerList li'),
      () => fromBlocks(li, 'ul.Zy_ulTop > li'),
      () => fromBlocks(li, 'ul > li')
    ];
    for (let i = 0; i < strategies.length; i++) {
      let r = [];
      try { r = strategies[i](); } catch (_) { r = []; }
      if (r.length >= 2) return r;
    }
    return [];
  };

  const isChosen = (opt) => {
    if (opt.input && opt.input.checked) return true;
    const el = opt.el;
    if (!el) return false;
    const cls = String(el.className || '') + ' ' + String((el.parentElement && el.parentElement.className) || '');
    return /(^|\s)(active|on|selected|checked|cur|current)(\s|$)/i.test(cls);
  };

  /** 先点整行（div 皮肤），再兜底点 input，最后强制 checked + 派发事件 */
  const selectOption = (opt) => {
    if (isChosen(opt)) return true;
    const targets = [opt.el, opt.input].filter(Boolean);
    for (let i = 0; i < targets.length; i++) {
      try { targets[i].click(); } catch (_) {}
      if (isChosen(opt)) return true;
    }
    if (opt.input) {
      try {
        opt.input.checked = true;
        opt.input.dispatchEvent(new Event('input', { bubbles: true }));
        opt.input.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      } catch (_) {}
    }
    return false;
  };

  const fillBlanks = (li, answer) => {
    const blanks = CXP.qa('input[type=text], input:not([type]), textarea', li)
      .filter((el) => !el.disabled && el.type !== 'hidden' && CXP.isVisible(el));
    if (!blanks.length) return false;

    const parts = String(answer).split(/[|｜;；\n]+/).map((s) => s.trim()).filter(Boolean);
    blanks.forEach((el, i) => {
      const val = parts[i] != null ? parts[i] : parts[0] || '';
      el.focus();
      el.value = val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.blur();
    });
    return true;
  };

  const JUDGE_TRUE = ['对', '正确', '是', '√', 'T', 'TRUE'];
  const JUDGE_FALSE = ['错', '错误', '否', '×', 'X', 'F', 'FALSE'];

  /** 去掉选项前缀的 "A、" / "A." / "A）" */
  const stripLetter = (t) => String(t || '').replace(/^\s*[A-Ha-h]\s*[、.．)）:：]?\s*/, '');

  const mapAnswer = (opts, answer, type) => {
    const raw = String(answer == null ? '' : answer).trim();
    if (!raw || !opts || !opts.length) return [];

    const compact = raw.toUpperCase().replace(/[\s,，、;；]+/g, '');

    /* 1. 选项字母 */
    if (/^[A-H]{1,8}$/.test(compact)) {
      const byLetter = compact.split('').map((ch) => opts.find((o) => o.letter === ch)).filter(Boolean);
      if (byLetter.length === compact.length) return byLetter;
      /* 字母对不上（皮肤没渲染字母）→ 按 A=0, B=1 位置兜底 */
      const byIndex = compact.split('').map((ch) => opts[ch.charCodeAt(0) - 65]).filter(Boolean);
      if (byIndex.length) return byIndex;
    }

    /* 2. 判断题 */
    const up = raw.toUpperCase();
    if (type === '判断' || JUDGE_TRUE.indexOf(up) >= 0 || JUDGE_FALSE.indexOf(up) >= 0) {
      const wantTrue = JUDGE_TRUE.indexOf(up) >= 0;
      const pool = wantTrue ? JUDGE_TRUE : JUDGE_FALSE;
      const hit = opts.find((o) => {
        const t = o.text.toUpperCase();
        return pool.some((w) => t.indexOf(w) >= 0);
      });
      if (hit) return [hit];
      return opts.length ? [opts[wantTrue ? 0 : Math.min(1, opts.length - 1)]] : [];
    }

    /* 3. 文本匹配（带前缀剥离 + 双向包含） */
    const target = CXP.norm(raw);
    if (!target) return [];
    let hit = opts.find((o) => CXP.norm(stripLetter(o.text)) === target);
    if (!hit) {
      hit = opts.find((o) => {
        const t = CXP.norm(stripLetter(o.text));
        return t && (t.indexOf(target) >= 0 || target.indexOf(t) >= 0);
      });
    }
    if (!hit) {
      hit = opts.find((o) => {
        const t = CXP.norm(o.text);
        return t && (t.indexOf(target) >= 0 || target.indexOf(t) >= 0);
      });
    }
    return hit ? [hit] : [];
  };

  /** 解析单题，供批量求解与二次应用共用 */
  Q.parse = (li) => {
    const rawTitle = readTitle(li);
    let title = CXP.cleanTitle(rawTitle);

    /* 题干把选项也吞进来时（新版部分皮肤），在第一个 " A、" 处截断 */
    if (title.length > 80) {
      const cut = title.search(/\s[A-H][、.．)）]\s*\S/);
      if (cut > 10) title = title.slice(0, cut).trim();
    }

    const type = readType(li, rawTitle);
    const opts = readOptions(li);

    return {
      li: li,
      title: title,
      type: type,
      opts: opts,
      optTexts: opts.map((o) => o.letter + '. ' + o.text),
      hasBlank: CXP.qa('input[type=text], textarea', li).length > 0
    };
  };

  /** 把答案写进页面 */
  Q.apply = (p, answer) => {
    if (!p || !answer) return false;

    if (p.type === '填空' || (!p.opts.length && p.hasBlank)) return fillBlanks(p.li, answer);

    if (!p.opts.length) {
      CXP.log('[识别失败] 这道题没解析出选项（可能又是新皮肤），已记录待补', 'warn');
      return false;
    }

    const picked = mapAnswer(p.opts, answer, p.type);
    if (!picked.length) {
      CXP.log('[未写入] 答案「' + answer + '」对不上选项 [' +
        p.opts.map((o) => o.letter).join('') + '] · 共 ' + p.opts.length + ' 个', 'warn');
      return false;
    }

    let ok = 0;
    for (let i = 0; i < picked.length; i++) {
      if (selectOption(picked[i])) ok++;
    }

    if (!ok) {
      CXP.log('[未写入] 选项点击没生效（自定义 div 结构），可手动点一次再重跑', 'warn');
      return false;
    }
    return true;
  };

  Q.submit = async () => {
    const bySel = CXP.pickVisible([
      '#tempsave',
      '#submitBtn',
      '.submitBtn',
      '.btnSubmit',
      '.completeBtn',
      '.Btn_blue',
      '.tiJiao',
      'a[onclick*="saveWork"]',
      'a[onclick*="submit"]',
      'input[value*="提交"]',
      'input[value*="交卷"]',
      'button[type=submit]'
    ]);
    let btn = bySel;
    if (!btn) {
      const byText = CXP.qa('a, button, input[type=button], div').filter(
        (el) => CXP.isVisible(el) &&
          /^(提交|提交作业|提交答案|保存并提交|交卷|确认提交|立即提交)$/.test(CXP.text(el))
      );
      btn = byText[0] || null;
    }
    if (!btn) { CXP.log('未找到提交按钮，可能需手动提交', 'warn'); return false; }

    btn.click();
    await CXP.sleep(1000);
    await CXP.clickConfirm();
    CXP.log('已点击提交并处理确认弹窗');
    return true;
  };

  /** 面板「立即提交」：不看自动提交开关，直接点提交 */
  Q.submitNow = async () => {
    if (!findQuestions().length) return false;  // 本 frame 没有题目就静默退出（广播会打到所有 frame）
    CXP.log('手动触发提交…');
    const ok = await Q.submit();
    if (!ok) CXP.log('本页没找到提交/交卷按钮，可能是纯练习页', 'warn');
    return ok;
  };

  /** 暴露给自检用 */
  Q.mapAnswer = mapAnswer;
  Q.readOptionsOf = (li) => readOptions(li);

  Q.tick = async () => {
    if (!CXP.cfg || !CXP.cfg.enabled) return;
    if (!CXP.cfg.quiz.autoAnswer) return;
    if (Q.done || Q.running) return;

    const list = findQuestions();
    if (!list.length) return;
    if (!CXP.cooldown('quiz-start', 6000)) return;

    Q.running = true;
    Q.total = list.length;
    Q.answered = 0;

    const exam = isExamPage();
    Q.exam = exam;

    if (exam && !CXP.cfg.exam.autoAnswer) {
      CXP.log('考试页：按设置为只提示不作答，共 ' + Q.total + ' 题', 'warn');
      Q.running = false;
      Q.done = true;
      return;
    }

    CXP.log((exam ? '检测到【考试】页面' : '检测到测验页面') + '，共 ' + Q.total + ' 题，开始两遍求解');

    try {
      const parsed = list.map(Q.parse).filter((p) => p.title);

      const items = parsed.map((p, i) => ({
        idx: i,
        question: p.title,
        kind: p.type,
        options: p.optTexts
      }));

      const answers = await CXP.solver.solveMany(items);
      const pending = [];

      for (let i = 0; i < parsed.length; i++) {
        const p = parsed[i];
        const a = answers.get(i);

        if (!a || !a.answer) {
          CXP.log('[跳过] 三通道均未解出：' + p.title.slice(0, 30), 'warn');
          pending.push({ i: i + 1, title: p.title.slice(0, 60) });
          await CXP.bank.markPending(p.title, p.optTexts, p.type);
          continue;
        }

        if (p.type === '简答') {
          CXP.log('[简答] 已获取参考文本，需人工确认：' + p.title.slice(0, 24), 'warn');
          pending.push({ i: i + 1, title: p.title.slice(0, 60) });
          continue;
        }

        let ok = false;
        try { ok = Q.apply(p, a.answer); } catch (_) {}

        if (ok) {
          Q.answered++;
          CXP.log('[' + a.source + '] ' + p.title.slice(0, 24) + '… → ' + a.answer);
        } else {
          CXP.log('[未写入] 答案与选项不匹配：' + a.answer, 'warn');
          pending.push({ i: i + 1, title: p.title.slice(0, 60) });
        }
        await CXP.sleep(160);
      }

      CXP.log('作答结束：' + Q.answered + '/' + Q.total + ' · ' + CXP.solver.summary());

      if (exam) {
        CXP.toTop({
          type: 'status',
          key: 'exam',
          value: { total: Q.total, answered: Q.answered, pending: pending.slice(0, 40) }
        });
      }

      if (exam && CXP.cfg.exam.guard) {
        CXP.log('考试守卫生效：已拦截自动提交，请核对下方清单后手动交卷', 'warn');
      } else if (CXP.cfg.quiz.autoSubmit) {
        const gate = CXP.cfg.quiz.submitOnlyWhenSolved && !CXP.cfg.quiz.submitAnyway && Q.answered < Q.total;
        if (gate) {
          CXP.log('尚有未作答题目，按设置保留手动提交（可关掉「有未答题目时不提交」）', 'warn');
        } else {
          await CXP.sleep(Number(CXP.cfg.quiz.submitDelayMs) || 1200);
          await Q.submit();
        }
      }
    } finally {
      Q.running = false;
      Q.done = true;
    }
  };

  /** 复核清单点一下，滚到对应题目并高亮 */
  Q.scrollTo = (idx) => {
    const list = findQuestions();
    const li = list[Number(idx) - 1] || list[Number(idx)];
    if (!li) return false;
    try { li.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    catch (_) { try { li.scrollIntoView(); } catch (_) {} }
    try {
      li.style.transition = 'outline-color .2s';
      li.style.outline = '2px solid #ff6b6b';
      li.style.outlineOffset = '4px';
      setTimeout(() => { li.style.outline = ''; li.style.outlineOffset = ''; }, 2200);
    } catch (_) {}
    return true;
  };

  /** 把整批题号（1 基）一次性标黄，肉眼扫一遍哪里还空着 */
  Q.markAll = (indices) => {
    const list = findQuestions();
    const set = new Set((indices || []).map((n) => Number(n)));
    let n = 0;
    list.forEach((li, i) => {
      if (!set.has(i + 1)) return;
      try {
        li.style.outline = '2px dashed #ff9f43';
        li.style.outlineOffset = '4px';
        li.style.background = 'rgba(255, 159, 67, 0.06)';
        n++;
      } catch (_) {}
      if (!li.dataset.cxpMarked) li.dataset.cxpMarked = '1';
    });
    return n;
  };

  Q.clearMarks = () => {
    let n = 0;
    findQuestions().forEach((li) => {
      try {
        li.style.outline = '';
        li.style.outlineOffset = '';
        li.style.background = '';
        delete li.dataset.cxpMarked;
        n++;
      } catch (_) {}
    });
    return n;
  };

  Q.isExam = isExamPage;

  /** 面板手动触发 */
  Q.runNow = () => {
    Q.done = false;
    Q.running = false;
    Q.tick();
  };
})();
