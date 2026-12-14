/* CX Helper · 测验/作业模块
   核心思路：
   - 不再"一次性把所有题解完"，而是每轮只处理**当前仍未作答**的题（DOM 真实状态），
     因此题库没命中的、晚渲染出来的、用户手动补了一半的，都能在下一轮被接上；
   - 提交判定看 DOM 里是否真的每题都填了，而不是我们自己的记账；
   - 提交会验证结果，失败下次 tick 自动重试，最多 3 次。 */
(() => {
  const CXP = window.CXP;
  if (CXP.__quizReady) return;
  CXP.__quizReady = true;

  const Q = (CXP.quiz = {
    running: false,
    submitted: false,
    submitting: false,
    submitAttempts: 0,
    lastPassAt: 0,
    total: 0,
    answered: 0,
    exam: false
  });

  const PASS_INTERVAL = 6000;   // 两次扫描的最小间隔
  const MAX_SUBMIT_ATTEMPTS = 3;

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

  /* ---------------- 题干 / 题型 ---------------- */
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

  /* ---------------- 填空框识别（多策略）---------------- */
  /* 学习通的填空框有几种形态：普通 input、textarea，以及富文本 contenteditable。
     另外有些皮肤把答题区放在题目容器外层，所以找不到时会向外层再找一次。 */
  const NON_BLANK_TYPES = ['hidden', 'radio', 'checkbox', 'submit', 'button', 'file', 'image', 'reset'];

  const isBlank = (el) => {
    if (!el || !el.tagName) return false;
    if (el.isContentEditable) return true;
    const tag = el.tagName.toUpperCase();
    if (tag !== 'INPUT' && tag !== 'TEXTAREA') return false;
    if (el.disabled) return false;
    const type = String(el.type || 'text').toLowerCase();
    return NON_BLANK_TYPES.indexOf(type) < 0;
  };

  const collectBlanks = (root) => {
    if (!root) return [];
    const found = [];
    const add = (el) => { if (isBlank(el) && found.indexOf(el) < 0) found.push(el); };

    CXP.qa('input, textarea', root).forEach(add);
    CXP.qa('[contenteditable="true"], [contenteditable=""]', root).forEach(add);
    // 学习通常见类名（有的皮肤用 div 当输入框）
    CXP.qa('.tkInput, [class*="blank"], [class*="tiankong"], [class*="fill"]', root).forEach(add);
    return found;
  };

  const blankInputs = (li) => {
    const all = collectBlanks(li);
    if (!all.length) return [];
    const visible = all.filter((el) => CXP.isVisible(el));
    return visible.length ? visible : all;
  };

  const readBlank = (el) => (el.isContentEditable ? String(el.textContent || '') : String(el.value || ''));

  const writeBlank = (el, value) => {
    try { el.focus(); } catch (_) {}

    if (el.isContentEditable) {
      el.textContent = value;
      try {
        el.dispatchEvent(new InputEvent('input', { bubbles: true, data: value, inputType: 'insertText' }));
      } catch (_) {
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      el.dispatchEvent(new Event('change', { bubbles: true }));
      try { el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'Enter' })); } catch (_) {}
    } else {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }

    try { el.blur(); } catch (_) {}
    return readBlank(el).trim().length > 0;
  };

  /** 统一入口：题目容器里找不到就向外找，但只在"父层仍只有这一道题"时才扩，
      避免跨到题目列表层、把答案灌进别的题 */
  const QUESTION_TITLE_SEL = '.Zy_TItle, .mark_name, .timu, h3';

  const resolveBlanks = (li) => {
    if (!li) return [];
    const direct = blankInputs(li);
    if (direct.length) return direct;

    let node = li;
    for (let depth = 0; depth < 2 && node && node.parentElement; depth++) {
      const parent = node.parentElement;
      const titles = CXP.qa(QUESTION_TITLE_SEL, parent);
      if (titles.length > 1) break;   // 已到题目列表层，停止外扩
      const found = blankInputs(parent);
      if (found.length) return found;
      node = parent;
    }
    return [];
  };

  const countBlanks = (root) => {
    if (!root) return { input: 0, textarea: 0, editable: 0 };
    const list = CXP.qa('input, textarea, [contenteditable="true"], [contenteditable=""]', root);
    return list.reduce((acc, el) => {
      const tag = String(el.tagName || '').toUpperCase();
      if (el.isContentEditable) acc.editable++;
      else if (tag === 'TEXTAREA') acc.textarea++;
      else if (tag === 'INPUT') acc.input++;
      return acc;
    }, { input: 0, textarea: 0, editable: 0 });
  };

  const fillBlanks = (li, answer) => {
    const blanks = resolveBlanks(li);
    if (!blanks.length) {
      const c = countBlanks(li);
      CXP.log('[填空] 没找到可写入的输入框（容器内 input=' + c.input + ' textarea=' + c.textarea +
        ' contenteditable=' + c.editable + '）', 'warn');
      const page = countBlanks(document.body);
      CXP.log('[填空] 整页输入框数：input=' + page.input + ' textarea=' + page.textarea +
        ' contenteditable=' + page.editable + '（若整页为 0，说明这不是真正的输入框）', 'warn');
      return false;
    }

    const parts = String(answer).split(/[|｜;；\n]+/).map((s) => s.trim()).filter(Boolean);
    let written = 0;
    blanks.forEach((el, i) => {
      const val = parts[i] != null ? parts[i] : (parts[0] || '');
      if (writeBlank(el, val)) written++;
    });

    if (!written) {
      CXP.log('[填空] 找到 ' + blanks.length + ' 个输入框但写入没生效', 'warn');
      return false;
    }
    return true;
  };

  /* ---------------- 答案映射 ---------------- */
  const JUDGE_TRUE = ['对', '正确', '是', '√', 'T', 'TRUE'];
  const JUDGE_FALSE = ['错', '错误', '否', '×', 'X', 'F', 'FALSE'];

  const stripLetter = (t) => String(t || '').replace(/^\s*[A-Ha-h]\s*[、.．)）:：]?\s*/, '');

  const mapAnswer = (opts, answer, type) => {
    const raw = String(answer == null ? '' : answer).trim();
    if (!raw || !opts || !opts.length) return [];

    const compact = raw.toUpperCase().replace(/[\s,，、;；]+/g, '');

    if (/^[A-H]{1,8}$/.test(compact)) {
      const byLetter = compact.split('').map((ch) => opts.find((o) => o.letter === ch)).filter(Boolean);
      if (byLetter.length === compact.length) return byLetter;
      const byIndex = compact.split('').map((ch) => opts[ch.charCodeAt(0) - 65]).filter(Boolean);
      if (byIndex.length) return byIndex;
    }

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

  /* ---------------- 解析与应用 ---------------- */
  Q.parse = (li) => {
    const rawTitle = readTitle(li);
    let title = CXP.cleanTitle(rawTitle);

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
      hasBlank: blankInputs(li).length > 0
    };
  };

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

  /* ---------------- 真实作答状态（唯一可信来源） ---------------- */
  const isAnswered = (li) => {
    const inputs = CXP.qa('input[type=radio], input[type=checkbox]', li).filter((el) => !el.disabled);
    if (inputs.length) return inputs.some((el) => el.checked);

    const blocks = readOptions(li);
    if (blocks.length) return blocks.some(isChosen);

    const blanks = resolveBlanks(li);
    if (blanks.length) return blanks.every((el) => readBlank(el).trim().length > 0);

    return false;
  };

  /**
   * 以 DOM 为准统计作答情况。
   * @returns {{total:number, answered:number, unanswered:number[]}} unanswered 是 1 基题号
   */
  Q.progress = () => {
    const list = findQuestions();
    let answered = 0;
    const unanswered = [];
    list.forEach((li, i) => {
      if (isAnswered(li)) answered++;
      else unanswered.push(i + 1);
    });
    return { total: list.length, answered: answered, unanswered: unanswered };
  };

  /* ---------------- 提交 ---------------- */
  const SUBMIT_SELECTORS = [
    '#tempsave',
    '#submitBtn',
    '.submitBtn',
    '.btnSubmit',
    '.completeBtn',
    '.Btn_blue',
    '.tiJiao',
    '#submit',
    'a[onclick*="saveWork"]',
    'a[onclick*="submit"]',
    'input[value*="提交"]',
    'input[value*="交卷"]',
    'button[type=submit]'
  ];

  const SUBMIT_TEXT = /^(提交|提交作业|提交答案|保存并提交|交卷|确认提交|立即提交|提交试卷)$/;

  const findSubmitButton = () => {
    const bySel = CXP.pickVisible(SUBMIT_SELECTORS);
    if (bySel) return bySel;

    const byText = CXP.qa('a, button, input[type=button], div, span').filter(
      (el) => CXP.isVisible(el) && SUBMIT_TEXT.test(CXP.text(el))
    );
    return byText[0] || null;
  };

  const SUBMITTED_TEXT = /(提交成功|已提交|作业已交|已交卷|答卷已提交|本次作业已完成|答题已完成|查看结果)/;

  const looksSubmitted = () => {
    const body = document.body;
    if (!body) return false;
    const text = CXP.text(body).slice(0, 6000);
    if (SUBMITTED_TEXT.test(text)) return true;
    return false;
  };

  Q.submit = async () => {
    if (looksSubmitted()) {
      CXP.log('页面已显示提交成功的状态，不再重复点击');
      return true;
    }

    const btn = findSubmitButton();
    if (!btn) {
      CXP.log('未找到提交按钮，可能需手动提交', 'warn');
      return false;
    }

    try { btn.scrollIntoView({ block: 'center' }); } catch (_) {}
    btn.click();
    await CXP.sleep(1000);
    await CXP.clickConfirm();
    await CXP.sleep(1200);

    if (looksSubmitted()) {
      CXP.log('已点击提交，页面显示提交成功');
      return true;
    }

    // 有些皮肤第一次点击只弹出确认框，确认按钮文案不在默认正则里
    await CXP.clickConfirm(/^(确定|确认|是|好的|提交|交卷)$/);
    await CXP.sleep(900);

    if (looksSubmitted()) {
      CXP.log('二次确认后提交成功');
      return true;
    }

    CXP.log('点击提交后没检测到成功标记：可能还有必填项、或有未处理的确认弹窗', 'warn');
    return false;
  };

  Q.submitNow = async () => {
    if (!findQuestions().length && !Q.total) return false;
    CXP.log('手动触发提交…');
    Q.submitAttempts = 0;
    const ok = await Q.submit();
    if (ok) Q.submitted = true;
    return ok;
  };

  /* ---------------- 提交策略：等待 + 门槛 + 重试 ---------------- */
  const planSubmit = async (exam, progress, pendingList) => {
    if (exam) {
      CXP.toTop({
        type: 'status',
        key: 'exam',
        value: { total: progress.total, answered: progress.answered, pending: (pendingList || []).slice(0, 40) }
      });
      if (CXP.cfg.exam.guard) {
        if (!Q.examNotified) {
          CXP.log('考试守卫生效：已拦截自动提交，请核对清单后手动交卷', 'warn');
          Q.examNotified = true;
        }
        return false;
      }
    }

    if (!CXP.cfg.quiz.autoSubmit) return false;
    if (Q.submitted) return false;

    let state = progress;

    // 有未答题但还有余地：等一会儿，允许晚渲染/手动补答
    const waitSeconds = Math.max(0, Number(CXP.cfg.quiz.submitWaitSeconds) || 0);
    if (state.unanswered.length && waitSeconds) {
      if (!Q.waitingSubmit) {
        CXP.log('还有 ' + state.unanswered.length + ' 题没填，最多等 ' + waitSeconds +
          ' 秒（可在面板手动补答）');
        Q.waitingSubmit = true;
      }
      const deadline = Date.now() + waitSeconds * 1000;
      while (Date.now() < deadline) {
        await CXP.sleep(1500);
        state = Q.progress();
        if (!state.unanswered.length) break;
      }
      Q.waitingSubmit = false;
      Q.total = state.total;
      Q.answered = state.answered;
    }

    if (state.unanswered.length && CXP.cfg.quiz.submitOnlyWhenSolved && !CXP.cfg.quiz.submitAnyway) {
      const head = state.unanswered.slice(0, 8).join('、');
      CXP.log('仍有 ' + state.unanswered.length + ' 题未作答（第 ' + head + ' 题），保留手动提交；' +
        '要强制提交请打开「即使有未答题目也提交」', 'warn');
      return false;
    }

    if (Q.submitting) return false;
    if (Q.submitAttempts >= MAX_SUBMIT_ATTEMPTS) return false;

    Q.submitting = true;
    try {
      await CXP.sleep(Number(CXP.cfg.quiz.submitDelayMs) || 1200);
      const ok = await Q.submit();
      if (ok) {
        Q.submitted = true;
        CXP.log('已提交，停止后续自动作答');
        return true;
      }
      Q.submitAttempts += 1;
      CXP.log('提交未成功（第 ' + Q.submitAttempts + '/' + MAX_SUBMIT_ATTEMPTS + ' 次），稍后重试', 'warn');
      return false;
    } finally {
      Q.submitting = false;
    }
  };

  /* ---------------- 考试页判定 ---------------- */
  const isExamPage = () => {
    if (/\/exam\/test|\/mooc2\/exam|\/exam-ans\/exam|\/exam\/start/i.test(location.href)) return true;
    if (CXP.pickVisible(['#examTitle', '.examTitle', '.exam-timer', '#examTime', '.examPaper', '.exam-paper', '#examPaper'])) return true;
    const txt = CXP.text(document.body).slice(0, 800);
    return /交卷/.test(txt) && !!CXP.q('.questionLi, .TiMu');
  };

  /* ---------------- 主循环 ---------------- */
  Q.tick = async () => {
    if (!CXP.cfg || !CXP.cfg.enabled) return;
    if (!CXP.cfg.quiz.autoAnswer) return;
    if (Q.running || Q.submitted) return;

    const list = findQuestions();
    if (!list.length) return;
    if (Date.now() - (Q.lastPassAt || 0) < PASS_INTERVAL) return;
    Q.lastPassAt = Date.now();

    const exam = isExamPage();
    Q.exam = exam;
    if (exam && !CXP.cfg.exam.autoAnswer) {
      if (!Q.examNotified) {
        CXP.log('考试页：按设置为只提示不作答，共 ' + list.length + ' 题', 'warn');
        Q.examNotified = true;
      }
      return;
    }

    Q.running = true;
    try {
      const before = Q.progress();
      Q.total = before.total;
      Q.answered = before.answered;

      if (!before.unanswered.length) {
        CXP.log('全部 ' + before.total + ' 题已作答，检查提交');
        await planSubmit(exam, before, []);
        return;
      }

      if (!Q.announced) {
        CXP.log((exam ? '检测到【考试】页面' : '检测到测验页面') + '，共 ' + before.total + ' 题' +
          (before.answered ? '（已有 ' + before.answered + ' 题作答）' : '') + '，开始求解');
        Q.announced = true;
      } else {
        CXP.log('继续处理剩余 ' + before.unanswered.length + ' 题');
      }

      const todo = before.unanswered.map((n) => list[n - 1]).filter(Boolean);
      const parsed = todo.map(Q.parse).filter((p) => p.title);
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
        const number = before.unanswered[i] || (i + 1);

        if (!a || !a.answer) {
          CXP.log('[' + number + '] 三通道均未解出：' + p.title.slice(0, 30), 'warn');
          pending.push({ i: number, title: p.title.slice(0, 60) });
          await CXP.bank.markPending(p.title, p.optTexts, p.type);
          continue;
        }

        if (p.type === '简答') {
          CXP.log('[' + number + '] 简答已取到参考文本，需人工确认：' + p.title.slice(0, 24), 'warn');
          pending.push({ i: number, title: p.title.slice(0, 60) });
          continue;
        }

        let ok = false;
        try { ok = Q.apply(p, a.answer); } catch (_) {}

        if (ok) {
          CXP.log('[' + a.source + '] ' + p.title.slice(0, 24) + '… → ' + a.answer);
        } else {
          CXP.log('[' + number + '] 答案写入失败：' + a.answer, 'warn');
          pending.push({ i: number, title: p.title.slice(0, 60) });
        }
        await CXP.sleep(150);
      }

      const after = Q.progress();
      Q.total = after.total;
      Q.answered = after.answered;
      CXP.log('本轮结束：' + after.answered + '/' + after.total + ' · ' + CXP.solver.summary());

      await planSubmit(exam, after, pending);
    } finally {
      Q.running = false;
    }
  };

  Q.runNow = () => {
    Q.submitted = false;
    Q.submitAttempts = 0;
    Q.lastPassAt = 0;
    Q.announced = false;
    Q.tick();
  };

  /* ---------------- 复核定位 / 标黄 ---------------- */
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
      li.dataset.cxpMarked = '1';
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

  /* 供自检与外部使用 */
  Q.isExam = isExamPage;
  Q.mapAnswer = mapAnswer;
  Q.readOptionsOf = (li) => readOptions(li);
  Q.isAnsweredOf = isAnswered;
  Q.blanksOf = resolveBlanks;
  Q.fillBlanksOf = fillBlanks;
  Q.findSubmitButton = findSubmitButton;
})();