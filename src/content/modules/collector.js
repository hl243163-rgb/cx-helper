/* CX Helper · 答案采集：单页采集 + 整门课批量遍历 + 未批改页面待办 */
(() => {
  const CXP = window.CXP;
  if (CXP.__collectorReady) return;
  CXP.__collectorReady = true;

  const C = (CXP.collector = { last: 0, lastCount: 0 });

  const LIST_SELECTORS = '.questionLi, .TiMu, .mark_item, .queDetail, .subject_describe';

  const ANSWER_CHOICE_RE = /正确答案\s*[:：]?\s*([A-Ha-h](?:\s*[,，、]?\s*[A-Ha-h]){0,7}(?![A-Za-z0-9_])|对|错|正确|错误|√|×|true|false)(?![A-Za-z0-9_])/i;
  const ANSWER_TEXT_RE = /正确答案\s*[:：]\s*([^\n]+?)(?=\s*(?:我的答案|答案解析|解析|本题得分|得分|批语|评语|教师评语|学生答案)|$)/;

  const MY_ANSWER_RE = /我的答案\s*[:：]?\s*([A-Ha-h](?:\s*[,，、]?\s*[A-Ha-h]){0,7}(?![A-Za-z0-9_])|对|错|正确|错误|√|×|true|false)(?![A-Za-z0-9_])/i;

  const KEY_BATCH = 'cx_batch';
  const KEY_TODO = 'cx_todo';

  const normalizeAnswer = (raw) => {
    const v = String(raw || '').trim();
    if (!v) return '';
    const letters = v.toUpperCase().replace(/[\s,，、;；]+/g, '');
    if (/^[A-H]{1,8}$/.test(letters)) return letters;
    if (/^(?:正确|对|√|TRUE)$/i.test(v)) return '对';
    if (/^(?:错误|错|×|FALSE)$/i.test(v)) return '错';
    return v;
  };

  const extractBlankAnswer = (raw) => {
    let s = String(raw || '').trim();
    if (!s || s.length > 200) return '';
    // 多空格式：(1) 原子性 (2) 一致性 或 第一空：80 第二空：443 → 原子性|一致性
    const marked = s.split(/(?:第[一二三四五六七八九十\d]+空\s*[:：]?|\(\d+\)\s*|（\d+）\s*)/).map((x) => x.trim()).filter(Boolean);
    if (marked.length > 1) return marked.join('|');
    s = s.replace(/^(?:第[一二三四五六七八九十\d]+空\s*[:：]?|\(\d+\)\s*|（\d+）\s*)/, '').trim();
    return s;
  };

  const inferType = (rawTitle) => {
    if (/多选|不定项/.test(rawTitle)) return '多选';
    if (/判断/.test(rawTitle)) return '判断';
    if (/填空/.test(rawTitle)) return '填空';
    if (/简答|论述/.test(rawTitle)) return '简答';
    return '单选';
  };

  /** 页面唯一键：优先 workId/examId/chapterId，否则 path+search */
  const pageKey = (url) => {
    try {
      const u = new URL(url);
      const keys = ['workId', 'jobid', 'examId', 'chapterId'];
      for (let i = 0; i < keys.length; i++) {
        const v = u.searchParams.get(keys[i]);
        if (v) return keys[i] + ':' + v;
      }
      return u.pathname + u.search;
    } catch (_) {
      return String(url || '');
    }
  };

  /* ---------------- 待办（未批改页面） ---------------- */
  const todo = (C.todo = {
    list: [],
    loaded: false,

    async load() {
      const s = await CXP.store.get(KEY_TODO);
      this.list = Array.isArray(s) ? s : [];
      this.loaded = true;
      return this.list;
    },

    async save() {
      await CXP.store.set(KEY_TODO, this.list.slice(-300));
    },

    async add(url, info) {
      if (!CXP.isChaoxingUrl(url)) return false;
      await this.load();
      const key = pageKey(url);
      if (!key) return false;
      const exist = this.list.find((t) => t.key === key);
      if (exist) {
        exist.tries = (exist.tries || 0) + 1;
        await this.save();
        return false;
      }
      this.list.push({
        key: key,
        url: url,
        title: String((info && info.title) || '').slice(0, 120),
        course: String((info && info.course) || '').slice(0, 60),
        t: Date.now(),
        tries: 1
      });
      await this.save();
      CXP.log('未批改页面已记入待办：' + ((info && info.title) || url).slice(0, 40), 'warn');
      return true;
    },

    async remove(url) {
      await this.load();
      const key = pageKey(url);
      const before = this.list.length;
      this.list = this.list.filter((t) => t.key !== key);
      if (this.list.length !== before) await this.save();
      return before - this.list.length;
    },

    async clear() {
      this.list = [];
      this.loaded = true;
      await this.save();
      CXP.log('待办已清空');
    }
  });

  /* ---------------- 单页抽取 ---------------- */
  const extractFromDoc = (doc, seen, out) => {
    const nodes = CXP.qa(LIST_SELECTORS, doc).filter((el) => !CXP.inPanel(el));

    nodes.forEach((li) => {
      const titleEl = CXP.q('.Zy_TItle, .mark_name, .timu, h3', li);
      const raw = CXP.text(titleEl) || CXP.text(li).slice(0, 300);
      const title = CXP.cleanTitle(raw);
      if (!title || title.length < 4) return;

      const body = CXP.text(li);
      const type = inferType(raw);

      let answer = '';
      const mc = body.match(ANSWER_CHOICE_RE);
      if (mc && type !== '填空' && type !== '简答') {
        answer = normalizeAnswer(mc[1]);
      } else {
        const mt = body.match(ANSWER_TEXT_RE);
        if (mt && mt[1]) {
          const cleaned = extractBlankAnswer(mt[1]);
          answer = (type === '填空' || type === '简答') ? cleaned : normalizeAnswer(cleaned);
        } else if (mc) {
          answer = normalizeAnswer(mc[1]);
        }
      }
      if (!answer) return;

      const key = CXP.norm(title);
      if (seen.has(key)) return;
      seen.add(key);

      const my = body.match(MY_ANSWER_RE);

      out.push({
        q: title,
        answer: answer,
        type: type,
        mine: my ? normalizeAnswer(my[1]) : ''
      });
    });
  };

  C.extract = (rootDoc, opts) => {
    const out = [];
    const seen = new Set();
    const shallow = !!(opts && opts.shallow);
    const walk = (doc, depth) => {
      if (!doc || depth > 3) return;
      extractFromDoc(doc, seen, out);
      if (shallow || out.length) return;
      const frames = CXP.qa('iframe', doc);
      for (let i = 0; i < frames.length; i++) {
        try {
          const childDoc = frames[i].contentDocument;
          if (childDoc && childDoc !== doc) walk(childDoc, depth + 1);
        } catch (_) {}
      }
    };
    walk(rootDoc || document, 0);
    return out;
  };

  const looksLikeWorkPage = () => /workId|doHomeWork|dowork|doWork|exam|jobid/i.test(location.href);

  /**
   * 采集并入库
   * @param {{silent?:boolean, fromBroadcast?:boolean}} [opts] silent=true 时不打「没有答案」的告警（批量模式自己汇总）
   * @returns {Promise<number>} 入库条数
   */
  C.run = async (opts) => {
    const silent = !!(opts && opts.silent);
    const fromBroadcast = !!(opts && opts.fromBroadcast);
    const items = C.extract(document, { shallow: fromBroadcast });

    if (!items.length) {
      if (looksLikeWorkPage()) {
        await todo.add(location.href, { title: document.title, course: CXP.courseName() });
        if (!silent) CXP.log('本页未识别到「正确答案」，跳过（未批改页面已记入待办）', 'warn');
        return 0;
      }
      if (fromBroadcast) {
        if (window.top === window && !CXP.qa('iframe').length && !silent) {
          CXP.log('本页不是作业/测验页，也没有「正确答案」可采', 'warn');
        }
        return 0;
      }
      if (!silent) {
        CXP.log('本页不是作业/测验页，也没有「正确答案」可采', 'warn');
        CXP.log('本页未识别到「正确答案」，跳过（未批改页面已记入待办）', 'warn');
      }
      return 0;
    }

    const course = CXP.courseName();
    let changed = 0;
    let conflicted = 0;

    for (let i = 0; i < items.length; i++) {
      const r = await CXP.bank.record(items[i].q, items[i].answer, items[i].type, course, { force: true, source: 'collect', deferPersist: true });
      if (r === 'updated') conflicted++;
      changed++;
    }
    if (changed) await CXP.bank.persist();

    await todo.remove(location.href);

    C.last = Date.now();
    C.lastCount = items.length;

    const wrong = items.filter((it) => it.mine && it.mine !== it.answer).length;
    CXP.log('采集完成：入库 ' + changed + ' 条' + (course ? '（课程：' + course + '）' : '') +
      '，题库共 ' + CXP.bank.items.length + ' 条 · 待办 ' + todo.list.length);
    if (wrong) CXP.log('其中 ' + wrong + ' 题你原来答错，已按正确答案覆盖', 'warn');
    if (conflicted) CXP.log('有 ' + conflicted + ' 条与题库旧答案不一致（已按正确答案强制覆盖）', 'warn');
    return changed;
  };

  /* ---------------- 批量遍历 ---------------- */
  const batch = (C.batch = {
    KEY: KEY_BATCH,

    async state() {
      const s = await CXP.store.get(KEY_BATCH);
      return s && Array.isArray(s.urls) && s.urls.length ? s : null;
    },

    async save(s) {
      await CXP.store.set(KEY_BATCH, s);
    },

    async clear() {
      await CXP.store.set(KEY_BATCH, null);
    },

    /** 列表页上收集回看/作业/考试链接 */
    listTargets() {
      const sel = 'a[href*="doHomeWork"], a[href*="workId="], a[href*="doWork"], a[href*="exam/test"], a[href*="studentExam"], a[href*="exam-ans"]';
      const seen = new Set();
      const out = [];

      CXP.qa(sel).forEach((a) => {
        const href = a.href || '';
        if (!CXP.isChaoxingUrl(href)) return;
        if (seen.has(href)) return;
        seen.add(href);
        out.push(href);
      });

      return out.slice(0, Number(CXP.cfg.collector.batchMaxPages) || 60);
    },

    samePage(url) {
      try {
        const a = new URL(location.href);
        const b = new URL(url);
        const keys = ['workId', 'jobid', 'examId', 'chapterId'];
        for (let i = 0; i < keys.length; i++) {
          const va = a.searchParams.get(keys[i]);
          const vb = b.searchParams.get(keys[i]);
          if (va && vb) return va === vb;
        }
        return a.pathname === b.pathname;
      } catch (_) {
        return false;
      }
    },

    async start() {
      const urls = this.listTargets();
      if (!urls.length) {
        CXP.log('本页没有可采集的作业/测验链接，请先在「作业 / 考试列表」页点批量采集', 'warn');
        return 0;
      }

      await todo.load();
      await this.save({
        urls: urls,
        i: 0,
        added: 0,
        empty: 0,
        listUrl: location.href,
        startedAt: Date.now()
      });

      CXP.log('批量采集启动：' + urls.length + ' 个页面，进入第 1 个');
      CXP.toTop({ type: 'status', key: 'batch', value: { total: urls.length, i: 0, added: 0, todo: todo.list.length } });

      await CXP.sleep(500);
      location.href = urls[0];
      return urls.length;
    },

    /** 用待办列表重建队列，重跑那些没批改的页面 */
    async retryTodo() {
      await todo.load();
      if (!todo.list.length) {
        CXP.log('待办里没有页面', 'warn');
        return 0;
      }
      const urls = todo.list.map((t) => t.url).filter(CXP.isChaoxingUrl).slice(0, Number(CXP.cfg.collector.batchMaxPages) || 60);
      if (!urls.length) {
        CXP.log('待办里没有有效的学习通链接', 'warn');
        return 0;
      }
      await this.save({
        urls: urls,
        i: 0,
        added: 0,
        empty: 0,
        listUrl: location.href,
        fromTodo: true,
        startedAt: Date.now()
      });
      CXP.log('重跑待办：' + urls.length + ' 页（成功采到的会自动移出待办）');
      CXP.toTop({ type: 'status', key: 'batch', value: { total: urls.length, i: 0, added: 0, todo: todo.list.length } });
      await CXP.sleep(400);
      location.href = urls[0];
      return urls.length;
    },

    /** 每次页面加载后调用：命中队列就采集并跳下一个 */
    async resume() {
      if (window.top !== window) return;

      const st = await this.state();
      if (!st) return;

      await todo.load();

      if (st.i >= st.urls.length) { await this.finish(st); return; }

      const target = st.urls[st.i];
      if (!CXP.isChaoxingUrl(target)) {
        CXP.log('批量采集队列包含无效链接，已自动中止', 'error');
        await this.clear();
        return;
      }
      if (!this.samePage(target)) {
        if (CXP.cooldown('batch-idle', 60000)) {
          CXP.log('批量采集待续：当前页不在队列里，回到列表页重开或手动打开下一个回看页', 'warn');
        }
        return;
      }

      CXP.log('批量采集 ' + (st.i + 1) + '/' + st.urls.length + '：解析本页答案');
      CXP.toTop({ type: 'status', key: 'batch', value: { total: st.urls.length, i: st.i, added: st.added, todo: todo.list.length } });

      await CXP.sleep(1800);
      await CXP.waitFor(() => CXP.q('.questionLi, .TiMu'), { timeout: 8000 });

      let n = 0;
      try { n = await C.run({ silent: true }); } catch (e) { CXP.log('本页采集异常：' + (e && e.message), 'error'); }

      st.i += 1;
      st.added += n || 0;
      if (!n) st.empty += 1;
      await this.save(st);

      CXP.toTop({ type: 'status', key: 'batch', value: { total: st.urls.length, i: st.i, added: st.added, todo: todo.list.length } });

      if (st.i < st.urls.length) {
        const nextUrl = st.urls[st.i];
        if (!CXP.isChaoxingUrl(nextUrl)) {
          CXP.log('下一条队列链接无效，已停止批量采集', 'error');
          await this.clear();
          return;
        }
        await CXP.sleep(700);
        location.href = nextUrl;
      } else {
        await this.finish(st);
      }
    },

    async finish(st) {
      await this.clear();
      await todo.load();
      CXP.log('批量采集完成：' + st.urls.length + ' 页，入库 ' + st.added + ' 题，未批改 ' + st.empty + ' 页（已进待办 ' + todo.list.length + ' 个）');
      CXP.toTop({ type: 'status', key: 'batch', value: null });

      if (st.fromTodo) {
        CXP.log('待办重跑结束，剩余待办 ' + todo.list.length + ' 个', 'info');
        return;
      }
      if (st.listUrl && CXP.isChaoxingUrl(st.listUrl) && location.href !== st.listUrl) {
        await CXP.sleep(700);
        location.href = st.listUrl;
      }
    },

    async stop() {
      await this.clear();
      CXP.log('批量采集已停止（已入库的题目与待办都保留）', 'warn');
      CXP.toTop({ type: 'status', key: 'batch', value: null });
    }
  });
})();
