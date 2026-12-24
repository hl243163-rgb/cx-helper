/* CX Helper · 题库：按课程分库 / 版本冲突检测 / 精确+模糊匹配 / 导入导出 / 待补清单 */
(() => {
  const CXP = window.CXP;
  if (CXP.__bankReady) return;
  CXP.__bankReady = true;

  const KEY_BANK = 'cx_bank';
  const KEY_PENDING = 'cx_pending';
  const KEY_OFF = 'cx_bank_off';
  const KEY_CONFLICT = 'cx_conflicts';

  const keyOf = (it) => it._k || (it._k = CXP.norm(it.q));

  /** 答案归一：字母类去掉分隔符与大写化，判断/文本去空白 */
  const canon = (v) => String(v == null ? '' : v).toUpperCase().replace(/[\s,，、;；|｜]+/g, '');
  const sameAnswer = (a, b) => canon(a) === canon(b);

  const normalize = (it) => ({
    q: String(it.q || it.question || it.title || '').trim(),
    answer: String(it.answer == null ? '' : it.answer).trim(),
    type: String(it.type || '').trim(),
    course: String(it.course || '').trim(),
    source: it.source || 'import',
    t: it.t || Date.now()
  });

  /** 落盘/导出时剥离运行期缓存字段 _k，显著节省存储空间 */
  const serializeItem = (it) => ({
    q: it.q,
    answer: it.answer,
    type: it.type || '',
    course: it.course || '',
    source: it.source || 'import',
    t: it.t || 0
  });

  const bank = (CXP.bank = {
    items: [],
    pending: [],
    conflicts: [],
    disabled: [],
    ready: false,
    revision: 0,
    stats: { hit: 0, miss: 0, ai: 0 },

    applyStorageChanges(changes) {
      if (changes[KEY_BANK]) {
        const saved = changes[KEY_BANK].newValue;
        const raw = saved && Array.isArray(saved.items) ? saved.items : [];
        this.items = raw.filter((it) => it && typeof it === 'object').map(normalize).filter((it) => it.q);
        this.items.forEach(keyOf);
      }
      if (changes[KEY_PENDING]) {
        const pending = changes[KEY_PENDING].newValue;
        this.pending = Array.isArray(pending) ? pending : [];
      }
      if (changes[KEY_CONFLICT]) {
        const conflicts = changes[KEY_CONFLICT].newValue;
        this.conflicts = Array.isArray(conflicts) ? conflicts : [];
      }
      if (changes[KEY_OFF]) {
        const disabled = changes[KEY_OFF].newValue;
        this.disabled = Array.isArray(disabled) ? disabled.filter(Boolean) : [];
      }
      if (changes[KEY_BANK] || changes[KEY_OFF]) this.revision++;
      return !!(changes[KEY_BANK] || changes[KEY_OFF] || changes[KEY_PENDING] || changes[KEY_CONFLICT]);
    },

    async load() {
      const keys = [KEY_BANK, KEY_PENDING, KEY_OFF, KEY_CONFLICT];
      const values = await CXP.store.getMany(keys);
      this.applyStorageChanges(Object.fromEntries(keys.map((key) => [key, { newValue: values[key] }])));
      this.ready = true;

      CXP.log('题库就绪：' + this.items.length + ' 条 / ' + this.courses().length + ' 门课 · 冲突 ' + this.conflicts.length + ' · 待补 ' + this.pending.length);
      return this.items.length;
    },

    async persist() {
      this.revision++;
      const ok = await CXP.store.set(KEY_BANK, {
        version: 3,
        updated: Date.now(),
        items: this.items.map(serializeItem)
      });
      if (!ok) CXP.log('题库落盘失败（可能超出存储配额或扩展上下文失效）', 'error');
      return ok;
    },

    async persistPending() {
      const ok = await CXP.store.set(KEY_PENDING, this.pending.slice(-500));
      if (!ok) CXP.log('待补清单落盘失败', 'warn');
      return ok;
    },

    async persistDisabled() {
      this.revision++;
      const ok = await CXP.store.set(KEY_OFF, this.disabled);
      if (!ok) CXP.log('课程停用状态落盘失败', 'warn');
      return ok;
    },

    async persistConflicts() {
      const ok = await CXP.store.set(KEY_CONFLICT, this.conflicts.slice(-300));
      if (!ok) CXP.log('冲突清单落盘失败', 'warn');
      return ok;
    },

    /* ---------------- 课程维度 ---------------- */
    courses() {
      const map = new Map();
      this.items.forEach((it) => {
        const name = it.course || '';
        map.set(name, (map.get(name) || 0) + 1);
      });
      return Array.from(map.entries()).map(([name, count]) => ({
        name: name,
        label: name || '未分类',
        count: count,
        enabled: !(name && this.disabled.indexOf(name) >= 0)
      })).sort((a, b) => b.count - a.count);
    },

    async setCourseEnabled(name, on) {
      if (!name) return;
      this.disabled = this.disabled.filter((n) => n !== name);
      if (!on) this.disabled.push(name);
      await this.persistDisabled();
      CXP.log((on ? '启用' : '停用') + '课程题库：' + name);
    },

    activeCount() {
      let n = 0;
      for (let i = 0; i < this.items.length; i++) {
        const c = this.items[i].course;
        if (c && this.disabled.indexOf(c) >= 0) continue;
        n++;
      }
      return n;
    },

    async removeCourse(name) {
      const before = this.items.length;
      this.items = this.items.filter((it) => (it.course || '') !== name);
      await this.persist();
      this.disabled = this.disabled.filter((n) => n !== name);
      await this.persistDisabled();
      CXP.log('已删除课程题库「' + (name || '未分类') + '」' + (before - this.items.length) + ' 条');
    },

    /* ---------------- 匹配 ---------------- */
    /**
     * @param {string} question 题干
     * @param {string} [preferCourse] 当前课程名：先在本课程里找，再全局兜底
     */
    find(question, preferCourse) {
      const key = CXP.norm(question);
      if (!key || !this.items.length) return null;

      const offSet = this.disabled.length ? new Set(this.disabled) : null;
      const pc = String(preferCourse || '').trim();
      const threshold = Number(CXP.cfg.fuzzyThreshold) || 0.82;

      const scan = (onlyCourse) => {
        let best = null;
        let bestScore = 0;

        for (let i = 0; i < this.items.length; i++) {
          const it = this.items[i];
          if (offSet && it.course && offSet.has(it.course)) continue;
          if (onlyCourse && it.course !== onlyCourse) continue;

          const k = keyOf(it);
          if (!k) continue;

          if (k === key) return { answer: it.answer, type: it.type, score: 1, q: it.q, course: it.course };

          if (Math.abs(k.length - key.length) > Math.max(10, Math.floor(key.length * 0.45))) continue;

          const s = CXP.similar(key, k);
          if (s > bestScore) { bestScore = s; best = it; }
        }

        if (best && bestScore >= threshold) {
          return { answer: best.answer, type: best.type, score: bestScore, q: best.q, course: best.course };
        }
        return null;
      };

      const hit = (pc ? scan(pc) : null) || scan('');
      if (hit) this.stats.hit++;
      else this.stats.miss++;
      return hit;
    },

    /* ---------------- 冲突 ---------------- */
    async pushConflict(entry) {
      const q = String(entry.q || '').trim();
      if (!q) return;
      const dup = this.conflicts.some((c) => CXP.norm(c.q) === CXP.norm(q) && canon(c.newAnswer) === canon(entry.newAnswer));
      if (dup) return;
      this.conflicts.push({
        q: q,
        course: entry.course || '',
        oldAnswer: String(entry.oldAnswer == null ? '' : entry.oldAnswer),
        newAnswer: String(entry.newAnswer == null ? '' : entry.newAnswer),
        source: entry.source || '',
        t: Date.now()
      });
      if (this.conflicts.length > 300) this.conflicts = this.conflicts.slice(-300);
      await this.persistConflicts();
      CXP.log('题库冲突：' + q.slice(0, 24) + '… 旧「' + entry.oldAnswer + '」新「' + entry.newAnswer + '」', 'warn');
    },

    conflictKey(c) {
      if (!c) return '';
      return CXP.norm(c.q) + '\0' + canon(c.newAnswer);
    },

    async resolveConflict(target, useNew) {
      let index = -1;
      if (typeof target === 'number') {
        index = target;
      } else if (typeof target === 'string') {
        index = this.conflicts.findIndex((c) => this.conflictKey(c) === target);
      } else if (target && typeof target === 'object') {
        const want = this.conflictKey(target);
        index = this.conflicts.findIndex((c) => this.conflictKey(c) === want);
      }
      const c = this.conflicts[index];
      if (!c) return false;
      if (useNew) {
        const key = CXP.norm(c.q);
        const item = this.items.find((it) => keyOf(it) === key);
        if (item) {
          item.answer = c.newAnswer;
          await this.persist();
        }
      }
      this.conflicts.splice(index, 1);
      await this.persistConflicts();
      return true;
    },

    async resolveAllConflicts(useNew) {
      let n = 0;
      if (useNew) {
        const map = new Map();
        this.conflicts.forEach((c) => map.set(CXP.norm(c.q), c.newAnswer));
        this.items.forEach((it) => {
          const v = map.get(keyOf(it));
          if (v != null) it.answer = v;
        });
        await this.persist();
        n = this.conflicts.length;
      }
      this.conflicts = [];
      await this.persistConflicts();
      CXP.log(useNew ? '已把 ' + n + ' 条冲突改用新答案' : '已丢弃全部冲突，保留旧答案');
      return n;
    },

    exportConflicts() {
      return JSON.stringify({ version: 1, updated: Date.now(), conflicts: this.conflicts }, null, 2);
    },

    /* ---------------- 写入 ---------------- */
    /**
     * @param {{force?:boolean, source?:string}} [opts] force=true 直接覆盖（采集器/人工），否则答案不一致只记冲突
     * @returns {Promise<'added'|'updated'|'same'|'conflict'>}
     */
    async record(question, answer, type, course, opts) {
      const key = CXP.norm(question);
      if (!key) return 'same';
      const defer = !!(opts && opts.deferPersist);
      const exist = this.items.find((it) => keyOf(it) === key);

      if (exist) {
        if (type) exist.type = type;
        if (course && !exist.course) exist.course = course;

        if (sameAnswer(exist.answer, answer)) {
          exist.answer = String(answer);
          if (!defer) await this.persist();
          return 'same';
        }

        if (opts && opts.force) {
          exist.answer = String(answer);
          if (!defer) await this.persist();
          return 'updated';
        }

        await this.pushConflict({
          q: exist.q,
          course: exist.course || course || '',
          oldAnswer: exist.answer,
          newAnswer: answer,
          source: (opts && opts.source) || 'auto'
        });
        return 'conflict';
      }

      const item = normalize({ q: question, answer: answer, type: type || '', course: course || '', source: (opts && opts.source) || 'auto' });
      keyOf(item);
      this.items.push(item);
      if (!defer) await this.persist();
      return 'added';
    },

    async markPending(question, options, type) {
      const key = CXP.norm(question);
      if (!key) return;
      if (this.pending.some((p) => CXP.norm(p.q) === key)) return;
      this.pending.push({ q: String(question).trim(), type: type || '', options: options || [], t: Date.now() });
      await this.persistPending();
    },

    /* ---------------- 导入 / 导出 ---------------- */
    parsePlain(text) {
      const out = [];
      let cur = null;
      const flush = () => {
        if (cur && cur.q && cur.answer) out.push({ q: cur.q.trim(), answer: cur.answer.trim(), type: cur.type || '' });
        cur = null;
      };
      String(text).split(/\r?\n/).forEach((line) => {
        const t = line.trim();
        if (!t) return;
        const qm = t.match(/^(?:题目|问题|题干|Q)\s*[:：]\s*(.+)$/i);
        const amExplicit = t.match(/^(?:答案|正确答案|ANSWER)\s*[:：]\s*(.+)$/i);
        const amShort = t.match(/^A\s*[:：]\s*(.+)$/i);
        const optNext = /^[B-Hb-h]\s*[:：]\s*.+/.test(t);
        const tm = t.match(/^(?:类型|题型|TYPE|T)\s*[:：]\s*(.+)$/i);
        if (qm) { flush(); cur = { q: qm[1], answer: '', type: '', _explicit: false }; return; }
        if (!cur) return;
        if (amExplicit) { cur.answer = amExplicit[1]; cur._explicit = true; return; }
        if (amShort && !cur._explicit && !cur.answer) { cur.answer = amShort[1]; return; }
        if (optNext && !cur._explicit && cur.answer) { cur.answer = ''; return; }
        if (tm) { cur.type = tm[1]; return; }
        if (!cur.answer && /^[A-Ha-h][A-Ha-h\s、,，]*$/.test(t) && t.length <= 10) {
          cur.answer = t.toUpperCase().replace(/[^A-H]/g, '');
        }
      });
      flush();
      return out;
    },

    /**
     * @param {string} text JSON 或文本
     * @param {{course?:string, preferNew?:boolean}} opts
     */
    async import(text, opts) {
      const raw = String(text || '').trim();
      if (!raw) return 0;

      let items = [];
      const forceCourse = String((opts && opts.forceCourse) || '').trim();
      const fallbackCourse = String((opts && opts.course) || '').trim();
      let course = forceCourse || fallbackCourse;

      if (raw[0] === '[' || raw[0] === '{') {
        let data;
        try { data = JSON.parse(raw); } catch (_) { CXP.log('题库 JSON 解析失败', 'error'); return 0; }
        const fileCourse = (!Array.isArray(data) && data.course) ? String(data.course).trim() : '';
        course = forceCourse || fileCourse || fallbackCourse;
        const arr = Array.isArray(data) ? data : (data.items || []);
        items = arr.map((it) => ({
          q: it.q || it.question || it.title || '',
          answer: it.answer == null ? '' : it.answer,
          type: it.type || '',
          course: forceCourse || String(it.course || '').trim() || fileCourse || fallbackCourse
        })).filter((it) => it.q && String(it.answer) !== '');
      } else {
        items = bank.parsePlain(raw).map((it) => Object.assign({ course: course }, it));
      }

      const preferNew = !!(opts && opts.preferNew);
      let added = 0;
      let updated = 0;
      let same = 0;
      let conflicts = 0;
      const newConflicts = [];

      const byKey = new Map();
      for (let i = 0; i < bank.items.length; i++) {
        const k = keyOf(bank.items[i]);
        if (k && !byKey.has(k)) byKey.set(k, bank.items[i]);
      }
      const conflictKeys = new Set();
      for (let i = 0; i < bank.conflicts.length; i++) {
        conflictKeys.add(bank.conflictKey(bank.conflicts[i]));
      }

      items.forEach((it) => {
        const key = CXP.norm(it.q);
        if (!key) return;
        const exist = byKey.get(key);

        if (exist) {
          const newAnswer = String(it.answer).trim();
          if (sameAnswer(exist.answer, newAnswer)) {
            if (it.type && !exist.type) exist.type = it.type;
            if (it.course && !exist.course) exist.course = it.course;
            same++;
            return;
          }
          if (preferNew) {
            if (it.type) exist.type = it.type;
            if (it.course) exist.course = it.course;
            exist.answer = newAnswer;
            updated++;
            return;
          }

          const ck = key + '\0' + canon(newAnswer);
          if (!conflictKeys.has(ck)) {
            conflictKeys.add(ck);
            newConflicts.push({
              q: exist.q || it.q,
              course: exist.course || it.course || '',
              oldAnswer: exist.answer,
              newAnswer: newAnswer,
              source: 'import',
              t: Date.now()
            });
          }
          conflicts++;
          return;
        }

        const item = normalize(it);
        keyOf(item);
        bank.items.push(item);
        byKey.set(key, item);
        added++;
      });

      if (newConflicts.length) {
        bank.conflicts = bank.conflicts.concat(newConflicts).slice(-300);
        await bank.persistConflicts();
      }
      await bank.persist();

      CXP.log('导入完成：新增 ' + added + ' · 覆盖 ' + updated + ' · 冲突 ' + conflicts + ' · 相同 ' + same +
        '，课程「' + (course || '未分类') + '」，题库共 ' + bank.items.length + ' 条');

      if (conflicts && !preferNew) {
        CXP.log('有 ' + conflicts + ' 条答案与旧题库不一致，已保留旧答案并记入「题库冲突」，可在设置页一键改用新答案', 'warn');
      }
      return added + updated;
    },

    exportJson(course) {
      const items = (course === undefined
        ? this.items
        : this.items.filter((it) => (it.course || '') === course)).map(serializeItem);
      return JSON.stringify({
        version: 3,
        course: course === undefined ? undefined : (course || '未分类'),
        updated: Date.now(),
        items: items
      }, null, 2);
    },

    exportPendingText() {
      return this.pending.map((p, i) => `#${i + 1} [${p.type || '未知'}]\n题目：${p.q}\n选项：${(p.options || []).join(' / ') || '无'}\n答案：`).join('\n\n');
    },

    async clear() {
      this.items = [];
      this.pending = [];
      this.conflicts = [];
      this.disabled = [];
      await this.persist();
      await this.persistPending();
      await this.persistDisabled();
      await this.persistConflicts();
      CXP.log('题库已清空');
    }
  });

  CXP.bankKeys = { KEY_BANK, KEY_PENDING, KEY_OFF, KEY_CONFLICT };
})();
