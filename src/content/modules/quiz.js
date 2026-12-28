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
    lastAllDoneSig: '',
    tried: new Set(),
    triedRev: -1,
    total: 0,
    answered: 0,
    exam: false
  });

  if (CXP.onCfgChange) {
    CXP.onCfgChange(() => {
      Q.tried.clear();
      Q.lastAllDoneSig = '';
    });
  }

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
      const list = CXP.qa(Q_SELECTORS[i]).filter((el) => !CXP.inPanel(el));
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
    if (CXP.qa('input[type=text], textarea', li).length || blankInputs(li).length || richEditors(li).length) return '填空';
    return '未知';
  };

  /* ---------------- 选项识别：兼容 input / div 两种皮肤 ---------------- */
  const letterOf = (el, fallbackIndex) => {
    const fallback = String.fromCharCode(65 + fallbackIndex);
    if (!el) return fallback;
    const marker = el.querySelector('.num_option, .num_option_dx, .circle, .opt-letter, .num, i, em, b');
    const dataAttr = (marker && marker.getAttribute && marker.getAttribute('data')) ||
      (el.getAttribute && el.getAttribute('data')) || '';
    const cands = [dataAttr, CXP.text(marker), CXP.text(el).slice(0, 4)];
    for (let i = 0; i < cands.length; i++) {
      const m = String(cands[i] || '').match(/^\s*([A-Ha-h])(?=[、.．)）:：\s]|$)/);
      if (m) return m[1].toUpperCase();
    }
    return fallback;
  };

  const fromInputs = (li) => {
    const inputs = CXP.qa('input[type=radio], input[type=checkbox]', li).filter((i) => !i.disabled && !CXP.inPanel(i));
    if (!inputs.length) return [];
    return inputs.map((input, i) => {
      const holder = input.closest('.answerBg') || input.closest('li') || input.closest('label') || input.parentElement;
      return { input: input, el: holder || input, letter: letterOf(holder, i), text: CXP.text(holder) };
    });
  };

  const fromBlocks = (li, sel) => {
    const nodes = CXP.qa(sel, li).filter((el) => !CXP.inPanel(el) && CXP.isVisible(el) && CXP.text(el).length >= 1);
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

  const CHOSEN_CLS = /(^|\s)(active|on|selected|checked|cur|current|check_answer|check_answer_dx)(\s|$)/i;

  const isChosen = (opt) => {
    if (opt.input && opt.input.checked) return true;
    const el = opt.el;
    if (!el) return false;
    if (CXP.attr(el, 'aria-checked') === 'true' || CXP.attr(el, 'aria-selected') === 'true') return true;
    const cls = String(el.className || '') + ' ' + String((el.parentElement && el.parentElement.className) || '');
    if (CHOSEN_CLS.test(cls)) return true;
    // 学习通 mooc2 新皮肤把选中类 check_answer / check_answer_dx 加在子元素 .num_option 上
    const inner = CXP.qa('.num_option, .num_option_dx, .choice, [class*="check_answer"], [aria-checked="true"], [aria-selected="true"]', el);
    for (let i = 0; i < inner.length; i++) {
      const node = inner[i];
      if (CXP.attr(node, 'aria-checked') === 'true' || CXP.attr(node, 'aria-selected') === 'true') return true;
      if (CHOSEN_CLS.test(String(node.className || ''))) return true;
    }
    return false;
  };

  const selectOption = (opt) => {
    if (isChosen(opt)) return true;
    const targets = [];
    if (opt.el) targets.push(opt.el);
    if (opt.input && opt.input !== opt.el) targets.push(opt.input);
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

  /* ---------------- 填空框识别与写入 ----------------
       社区实现（学习通回填助手、chaoxing-ai-assistant 等）的经验：
         1) 受控组件（React/Vue）不认 el.value = x，必须用原型链上的原生 value setter；
         2) 事件序列要 input → change → keyup → blur，少一个都可能不触发保存；
         3) 空位选择器不止 input/textarea，还有 .fillAnswer input、.blankList2、[data-editorindex]；
         4) 富文本（UEditor 等）要用 document.execCommand('insertText')，并处理 iframe 内文档。 */
    const BLANK_SELECTORS = [
      'input[type=text]',
      'input:not([type])',
      'input[type=number]',
      'input[type=search]',
      'input[type=tel]',
      'textarea',
      '.fillAnswer input',
      '.fillAnswer textarea',
      '.blankList2 input',
      '.blankList2 textarea',
      '[data-editorindex]',
      '.tkInput',
      '.blankItem input',
      '.inputWrap input'
    ];

    const NON_BLANK_TYPES = ['hidden', 'radio', 'checkbox', 'submit', 'button', 'file', 'image', 'reset'];

    const isBlank = (el) => {
      if (!el || !el.tagName) return false;
      if (el.isContentEditable) return true;
      const tag = el.tagName.toUpperCase();
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') return false;
      if (el.disabled || el.readOnly) return false;
      const type = String(el.type || 'text').toLowerCase();
      return NON_BLANK_TYPES.indexOf(type) < 0;
    };

    const collectBlanks = (root) => {
      if (!root) return [];
      const found = [];
      const add = (el) => { if (isBlank(el) && found.indexOf(el) < 0) found.push(el); };

      BLANK_SELECTORS.forEach((sel) => CXP.qa(sel, root).forEach(add));
      CXP.qa('[contenteditable="true"], [contenteditable=""]', root).forEach(add);
      return found;
    };

    const blankInputs = (root) => {
      const all = collectBlanks(root);
      if (!all.length) return [];
      const visible = all.filter((el) => CXP.isVisible(el));
      return visible.length ? visible : all;
    };

    /** 富文本编辑器：题目容器里的 iframe（UEditor 等），需要进 contentDocument 写 */
    const richEditors = (root) => {
      if (!root) return [];
      return CXP.qa('iframe', root).filter((frame) => {
        try {
          const doc = frame.contentDocument;
          if (!doc || !doc.body) return false;
          return doc.designMode === 'on' || doc.body.isContentEditable ||
            String(doc.body.getAttribute('contenteditable')) === 'true';
        } catch (_) {
          return false;
        }
      });
    };

    const countBlanks = (root) => {
      if (!root) return { input: 0, textarea: 0, editable: 0, iframe: 0 };
      const list = CXP.qa('input, textarea, [contenteditable="true"], [contenteditable=""]', root);
      const acc = list.reduce((out, el) => {
        const tag = String(el.tagName || '').toUpperCase();
        if (el.isContentEditable) out.editable++;
        else if (tag === 'TEXTAREA') out.textarea++;
        else if (tag === 'INPUT') out.input++;
        return out;
      }, { input: 0, textarea: 0, editable: 0, iframe: 0 });
      acc.iframe = richEditors(root).length;
      return acc;
    };

    const readBlank = (el) => {
    if (!el) return '';
    if (el.isContentEditable) return String(el.textContent || '');

    const direct = String(el.value || '');
    if (direct) return direct;

    // 有些框架用自己的 getter 吞掉原生 setter 写入的值，退到原型 getter 再读一次
    try {
      const tag = String(el.tagName || '').toUpperCase();
      const proto = tag === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      const desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && typeof desc.get === 'function') return String(desc.get.call(el) || '');
    } catch (_) {}
    return direct;
  };

    /** 原生 value setter：绕过框架对 value 的拦截，让 input 事件真正生效 */
    const setNativeValue = (el, value) => {
      const tag = String(el.tagName || '').toUpperCase();
      try {
        const proto = tag === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
        const desc = Object.getOwnPropertyDescriptor(proto, 'value');
        if (desc && typeof desc.set === 'function') {
          desc.set.call(el, value);
          return true;
        }
      } catch (_) {}
      try { el.value = value; return true; } catch (_) { return false; }
    };

    const fireEvents = (el) => {
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      try { el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'a' })); } catch (_) {}
      try { el.blur(); } catch (_) {}
    };

    const writeRichText = (el, value) => {
      try { el.focus(); } catch (_) {}
      let ok = false;
      try {
        const doc = el.ownerDocument || document;
        const range = doc.createRange();
        range.selectNodeContents(el);
        const sel = doc.getSelection ? doc.getSelection() : window.getSelection();
        if (sel) { sel.removeAllRanges(); sel.addRange(range); }
        ok = doc.execCommand('insertText', false, value);
      } catch (_) {}
      if (!ok) {
        try { el.textContent = value; ok = true; } catch (_) {}
      }
      fireEvents(el);
      return ok && readBlank(el).trim().length > 0;
    };

    const writeIframeEditor = (frame, value) => {
      try {
        const doc = frame.contentDocument;
        const body = doc && doc.body;
        if (!body) return false;
        body.focus();
        try { doc.execCommand('selectAll'); doc.execCommand('delete'); } catch (_) {}
        let ok = false;
        try { ok = doc.execCommand('insertText', false, value); } catch (_) {}
        if (!ok) body.textContent = value;
        body.dispatchEvent(new Event('input', { bubbles: true }));
        body.dispatchEvent(new Event('change', { bubbles: true }));
        try { body.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'a' })); } catch (_) {}
        try { body.blur(); } catch (_) {}
        return String(body.textContent || '').trim().length > 0;
      } catch (_) {
        return false;
      }
    };

    const writeBlank = (el, value) => {
      try { el.focus(); } catch (_) {}
      if (el.isContentEditable) return writeRichText(el, value);

      setNativeValue(el, value);
      fireEvents(el);
      return readBlank(el).trim().length > 0;
    };

    /** 统一入口：容器里找不到就向外扩，但父层出现第二个题目标题就停，避免灌进别题 */
    const QUESTION_TITLE_SEL = '.Zy_TItle, .mark_name, .timu, h3';

    const resolveRoot = (li) => {
      if (!li) return null;
      if (blankInputs(li).length || richEditors(li).length) return li;

      let node = li;
      for (let depth = 0; depth < 2 && node && node.parentElement; depth++) {
        const parent = node.parentElement;
        const titles = CXP.qa(QUESTION_TITLE_SEL, parent);
        if (titles.length > 1) break;
        if (blankInputs(parent).length || richEditors(parent).length) return parent;
        node = parent;
      }
      return li;
    };

    const describeStructure = (el) => {
      if (!el) return '（无元素）';
      const name = (node) => {
        if (!node || !node.tagName) return '?';
        const cls = typeof node.className === 'string' && node.className.trim()
          ? '.' + node.className.trim().split(/\s+/).slice(0, 3).join('.')
          : '';
        return node.tagName.toLowerCase() + cls;
      };
      const kids = Array.prototype.slice.call(el.children || []).slice(0, 6).map(name).join(', ');
      return name(el) + ' 子节点[' + (kids || '无') + ']';
    };

    const fillBlanks = (li, answer) => {
      const root = resolveRoot(li);
      const blanks = blankInputs(root);
      const rich = richEditors(root);

      if (!blanks.length && !rich.length) {
        const c = countBlanks(li);
        CXP.log('[填空] 容器内没有可写入的输入框（input=' + c.input + ' textarea=' + c.textarea +
          ' contenteditable=' + c.editable + ' iframe=' + c.iframe + '）', 'warn');
        const page = countBlanks(document.body);
        CXP.log('[填空] 整页：input=' + page.input + ' textarea=' + page.textarea +
          ' contenteditable=' + page.editable + ' iframe=' + page.iframe, 'warn');
        CXP.log('[填空] 结构：' + describeStructure(root), 'warn');
        return false;
      }

      const parts = String(answer).split(/[|｜;；\n]+/).map((s) => s.trim()).filter(Boolean);
      let written = 0;

      blanks.forEach((el, i) => {
        const val = parts[i] != null ? parts[i] : (parts[0] || '');
        if (writeBlank(el, val)) written++;
      });

      rich.forEach((frame, i) => {
        const val = parts[i] != null ? parts[i] : (parts[0] || '');
        if (writeIframeEditor(frame, val)) written++;
      });

      if (!written) {
        CXP.log('[填空] 找到 ' + (blanks.length + rich.length) + ' 个输入位置但写入没生效（可能被前端拦截）', 'warn');
        return false;
      }
      return true;
    };
  /* ---------------- 答案映射 ---------------- */
  const JUDGE_TRUE = ['对', '正确', '是', '√', 'T', 'TRUE', 'Y', 'YES', 'RIGHT'];
  const JUDGE_FALSE = ['错', '错误', '否', '×', 'X', 'F', 'FALSE', 'N', 'NO', 'WRONG'];
  const JUDGE_OPT_FALSE_RE = /不正确|不对|错误|错|否|×|\b(?:FALSE|WRONG|NO|F|X)\b/i;
  const JUDGE_OPT_TRUE_RE = /正确|对|是|√|\b(?:TRUE|RIGHT|YES|T)\b/i;

  const stripLetter = (t) => String(t || '').replace(/^\s*[A-Ha-h]\s*[、.．)）:：]?\s*/, '');

  const matchOneText = (opts, rawPart) => {
    const target = CXP.norm(rawPart);
    if (!target) return null;
    let hit = opts.find((o) => CXP.norm(stripLetter(o.text)) === target);
    if (!hit && target.length >= 2) {
      hit = opts.find((o) => {
        const t = CXP.norm(stripLetter(o.text));
        return t && t.length >= 2 && (t.indexOf(target) >= 0 || target.indexOf(t) >= 0);
      });
    }
    if (!hit && target.length >= 2) {
      hit = opts.find((o) => {
        const t = CXP.norm(o.text);
        return t && t.length >= 2 && (t.indexOf(target) >= 0 || target.indexOf(t) >= 0);
      });
    }
    return hit || null;
  };

  const mapAnswer = (opts, answer, type) => {
    const raw = String(answer == null ? '' : answer).trim();
    if (!raw || !opts || !opts.length) return [];

    const compact = raw.toUpperCase().replace(/[\s,，、;；|｜]+/g, '');

    if (/^[A-H]{1,8}$/.test(compact)) {
      const byLetter = compact.split('').map((ch) => opts.find((o) => o.letter === ch)).filter(Boolean);
      if (byLetter.length === compact.length) return byLetter;
      const byIndex = compact.split('').map((ch) => opts[ch.charCodeAt(0) - 65]).filter(Boolean);
      if (byIndex.length) return byIndex;
    }

    const up = raw.toUpperCase();
    if (type === '判断' || JUDGE_TRUE.indexOf(up) >= 0 || JUDGE_FALSE.indexOf(up) >= 0) {
      const wantTrue = JUDGE_TRUE.indexOf(up) >= 0;
      const hit = opts.find((o) => {
        const clean = stripLetter(o.text).trim();
        if (JUDGE_OPT_FALSE_RE.test(clean)) return !wantTrue;
        if (JUDGE_OPT_TRUE_RE.test(clean)) return wantTrue;
        return false;
      });
      if (hit) return [hit];
      return opts.length ? [opts[wantTrue ? 0 : Math.min(1, opts.length - 1)]] : [];
    }

    // 优先整串精确匹配单个选项（防止含顿号的单个选项被拆分）
    const fullTarget = CXP.norm(raw);
    if (!fullTarget) return [];
    const exactSingle = opts.find((o) => CXP.norm(stripLetter(o.text)) === fullTarget);
    if (exactSingle) return [exactSingle];

    // 多选或分隔文本答案（如 "HTTP、FTP、SMTP" / "封装|继承|多态"）逐项匹配
    const parts = raw.split(/[|｜#＃、,，;；\n]+/).map((s) => s.trim()).filter(Boolean);
    if (parts.length > 1) {
      const matched = [];
      parts.forEach((part) => {
        const hit = matchOneText(opts, part);
        if (hit && matched.indexOf(hit) < 0) matched.push(hit);
      });
      if (matched.length) return matched;
    }

    const single = matchOneText(opts, raw);
    return single ? [single] : [];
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
    const root = resolveRoot(li);

    return {
      li: li,
      title: title,
      type: type,
      opts: opts,
      optTexts: opts.map((o) => o.letter + '. ' + o.text),
      hasBlank: blankInputs(root).length > 0 || richEditors(root).length > 0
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

    const root = resolveRoot(li);
    const blanks = blankInputs(root);
    const rich = richEditors(root);
    const blanksOk = blanks.length > 0 && blanks.every((el) => readBlank(el).trim().length > 0);
    const richOk = rich.length > 0 && rich.every((frame) => {
      try { return String(frame.contentDocument.body.textContent || '').trim().length > 0; }
      catch (_) { return false; }
    });
    if (blanks.length && rich.length) return blanksOk || richOk;
    if (blanks.length) return blanksOk;
    if (rich.length) return richOk;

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
    '#submitBtn',
    '.submitBtn',
    '.btnSubmit',
    '.completeBtn',
    '.Btn_blue_1',
    '.Btn_blue',
    '.tiJiao',
    '#submit',
    'a[onclick*="btnBlueSubmit"]',
    'a[onclick*="submitWork"]',
    'a[onclick*="subWork"]',
    'a[onclick*="submit"]',
    'input[value*="提交"]',
    'input[value*="交卷"]',
    'button[type=submit]'
  ];

  const SUBMIT_TEXT = /^(提交|提交作业|提交答案|保存并提交|交卷|确认提交|立即提交|提交试卷)$/;
  const NON_SUBMIT_TEXT = /(暂时保存|保存草稿|暂存|取消|返回|重做|查看|上一题|下一题)/;

  const findSubmitButton = () => {
    for (let i = 0; i < SUBMIT_SELECTORS.length; i++) {
      const list = CXP.qa(SUBMIT_SELECTORS[i]);
      for (let j = 0; j < list.length; j++) {
        const el = list[j];
        if (CXP.inPanel(el) || !CXP.isVisible(el)) continue;
        const txt = CXP.btnText(el);
        if (txt && NON_SUBMIT_TEXT.test(txt)) continue;
        return el;
      }
    }

    const byText = CXP.qa('a, button, input[type=button], input[type=submit], div, span').filter(
      (el) => !CXP.inPanel(el) && CXP.isVisible(el) && el.children.length <= 2 && SUBMIT_TEXT.test(CXP.btnText(el))
    );
    return byText[0] || null;
  };

  const SUBMITTED_TEXT = /(提交成功|交卷成功|提交完成|已成功提交|已提交|作业已交|已交卷|答卷已提交|试卷已提交|本次作业已完成|答题已完成|查看结果)/;
  const SUBMIT_NOT_OK_TEXT = /(?:未|尚未)提交成功|提交未成功|提交失败，请重试/;
  const SUBMIT_FAIL_TEXT = /(?:提交|交卷)\s*(?:失败|异常|出错)|有未作答(?:的)?题|存在未作答|请完成所有题目|必填项未填|请回答所有题目|网络异常|服务器异常/;

  const detectSubmitFailure = () => {
    const body = document.body;
    if (!body) return '';
    const text = CXP.text(body);
    const m = text.match(SUBMIT_FAIL_TEXT);
    return m && m.index != null ? text.slice(Math.max(0, m.index - 16), m.index + 60).trim() : '';
  };

  const looksSubmitted = () => {
    const body = document.body;
    if (!body) return false;
    // 题目多的页面正文可能远超 6000 字，成功提示常在底部，不能截断
    const text = CXP.text(body);
    if (!text) return false;
    return SUBMITTED_TEXT.test(text) && !SUBMIT_NOT_OK_TEXT.test(text);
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
    /* 学习通的「确认提交？」弹窗挂在顶层文档，iframe 内扫不到，请顶层代点。 */
    CXP.toTop({ type: 'confirm' });

    /* 确认弹窗可能异步渲染，部分皮肤需要连续确认两次（如「确认提交」→「确认交卷」）；
       轮询等待并逐轮确认，避免固定 sleep 错过弹窗。 */
    let confirmed = 0;
    for (let i = 0; i < 8; i++) {
      await CXP.sleep(450);
      if (looksSubmitted()) {
        CXP.log(confirmed ? '已确认提交弹窗，页面显示提交成功' : '已点击提交，页面显示提交成功');
        return true;
      }
      if (i === 2) CXP.toTop({ type: 'confirm' });
      if (await CXP.clickConfirm()) confirmed++;
    }

    if (looksSubmitted()) {
      CXP.log('确认后提交成功');
      return true;
    }

    const fail = detectSubmitFailure();
    CXP.log(fail
      ? '提交被拒绝：' + fail + '（请核对未答/必填项后手动提交）'
      : '点击提交后没检测到成功标记：可能还有必填项、或有未处理的确认弹窗', 'warn');
    return false;
  };

  Q.submitNow = async () => {
    if (looksSubmitted()) {
      CXP.log('页面已显示提交成功的状态，无需重复提交');
      Q.submitted = true;
      return true;
    }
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
      const rev = CXP.bank ? CXP.bank.revision : 0;
      if (Q.triedRev !== rev) {
        Q.tried.clear();
        Q.triedRev = rev;
      }

      const before = Q.progress();
      Q.total = before.total;
      Q.answered = before.answered;

      const buildPending = (unansweredNums) => unansweredNums.map((n) => {
        const li = list[n - 1];
        const title = li ? CXP.cleanTitle(readTitle(li)) : '';
        return { i: n, title: (title || '第 ' + n + ' 题').slice(0, 60) };
      });

      if (!before.unanswered.length) {
        const doneSig = before.answered + '/' + before.total + '|' + (exam ? 1 : 0) + '|' + Q.submitAttempts;
        if (Q.lastAllDoneSig !== doneSig) {
          Q.lastAllDoneSig = doneSig;
          CXP.log('全部 ' + before.total + ' 题已作答，检查提交');
          await planSubmit(exam, before, []);
        }
        return;
      }
      Q.lastAllDoneSig = '';

      const todoRaw = before.unanswered
        .map((n) => ({ li: list[n - 1], number: n }))
        .filter((x) => x.li);
      const parsedAll = todoRaw.map((x) => Object.assign(Q.parse(x.li), { number: x.number }));
      const toSolve = parsedAll.filter((p) => {
        if (!p.title) return false;
        const tkey = p.number + '|' + CXP.norm(p.title);
        return !Q.tried.has(tkey);
      });

      if (!toSolve.length) {
        if (exam) {
          CXP.toTop({
            type: 'status',
            key: 'exam',
            value: { total: before.total, answered: before.answered, pending: buildPending(before.unanswered).slice(0, 40) }
          });
        }
        return;
      }

      if (!Q.announced) {
        CXP.log((exam ? '检测到【考试】页面' : '检测到测验页面') + '，共 ' + before.total + ' 题' +
          (before.answered ? '（已有 ' + before.answered + ' 题作答）' : '') + '，开始求解');
        Q.announced = true;
      } else {
        CXP.log('继续处理剩余 ' + toSolve.length + ' 题');
      }

      const items = toSolve.map((p, i) => ({
        idx: i,
        question: p.title,
        kind: p.type,
        options: p.optTexts
      }));

      const answers = await CXP.solver.solveMany(items);

      for (let i = 0; i < toSolve.length; i++) {
        const p = toSolve[i];
        const a = answers.get(i);
        const number = p.number;
        const tkey = number + '|' + CXP.norm(p.title);

        if (!a || !a.answer) {
          CXP.log('[' + number + '] 三通道均未解出：' + p.title.slice(0, 30), 'warn');
          Q.tried.add(tkey);
          await CXP.bank.markPending(p.title, p.optTexts, p.type);
          continue;
        }

        if (p.type === '简答') {
          CXP.log('[' + number + '] 简答已取到参考文本，需人工确认：' + p.title.slice(0, 24), 'warn');
          Q.tried.add(tkey);
          continue;
        }

        let ok = false;
        try { ok = Q.apply(p, a.answer); } catch (_) {}

        if (ok) {
          CXP.log('[' + a.source + '] ' + p.title.slice(0, 24) + '… → ' + a.answer);
        } else {
          CXP.log('[' + number + '] 答案写入失败：' + a.answer, 'warn');
          Q.tried.add(tkey);
        }
        await CXP.sleep(150);
      }

      const after = Q.progress();
      Q.total = after.total;
      Q.answered = after.answered;
      CXP.log('本轮结束：' + after.answered + '/' + after.total + ' · ' + CXP.solver.summary());

      await planSubmit(exam, after, buildPending(after.unanswered));
    } finally {
      Q.running = false;
    }
  };

  Q.runNow = () => {
    Q.submitted = false;
    Q.submitAttempts = 0;
    Q.lastPassAt = 0;
    Q.lastAllDoneSig = '';
    Q.announced = false;
    Q.tried.clear();
    if (CXP.solver && CXP.solver.clearCache) CXP.solver.clearCache();
    Q.tick();
  };

  /* ---------------- 复核定位 / 标黄 ---------------- */
  Q.scrollTo = (idx) => {
    const list = findQuestions();
    const n = Number(idx);
    const li = n >= 1 ? list[n - 1] : list[0];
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
  Q.blanksOf = (li) => blankInputs(resolveRoot(li));
  Q.fillBlanksOf = fillBlanks;
  Q.findSubmitButton = findSubmitButton;
  Q.looksSubmitted = looksSubmitted;
  Q.detectSubmitFailure = detectSubmitFailure;
})();