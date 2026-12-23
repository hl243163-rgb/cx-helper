/* CX Helper · 三通道答题调度：本地题库 → 外部题库接口 → AI 批量兜底 */
(() => {
  const CXP = window.CXP;
  if (CXP.__solverReady) return;
  CXP.__solverReady = true;

  const cache = new Map();
  const aiCache = new Map();
  const CACHE_LIMIT = 512;
  let cacheConfig = null;
  let cacheRevision = -1;
  let cacheSettings = '';
  let aiSig = '';

  const putLru = (map, key, result) => {
    map.set(key, result);
    if (map.size > CACHE_LIMIT) map.delete(map.keys().next().value);
  };

  const cacheResult = (key, result) => putLru(cache, key, result);

  const aiSignature = (cfg) => {
    const ai = (cfg && cfg.ai) || {};
    return JSON.stringify([!!ai.enabled, ai.provider || '', ai.baseUrl || '', ai.model || '']);
  };

  const syncAiCache = () => {
    const sig = aiSignature(CXP.cfg);
    if (sig !== aiSig) {
      aiCache.clear();
      aiSig = sig;
    }
  };

  const aiKeyOf = (item) => JSON.stringify([
    String((item && item.course) || '').trim(),
    CXP.norm((item && item.question) || ''),
    (item && item.kind) || ''
  ]);

  const S = (CXP.solver = {
    stats: { bank: 0, tiku: 0, ai: 0, miss: 0 }
  });

  S.resetStats = () => {
    S.stats = { bank: 0, tiku: 0, ai: 0, miss: 0 };
  };

  S.clearCache = () => {
    cache.clear();
    aiCache.clear();
  };

  S.sourceName = { bank: '本地题库', tiku: '外部题库', ai: 'AI' };

  /**
   * 单题求解：只走本地题库 + 外部题库，未命中返回 null（留给批量 AI）
   * @param {{question:string, kind?:string, options?:string[]}} item
   */
  /** 本地题库是否参与匹配：关掉后整条链路直接走外部题库 / AI */
  const bankOn = () => !(CXP.cfg && CXP.cfg.bank && CXP.cfg.bank.enabled === false);

  S.solveOne = async (item) => {
    const question = item.question || '';
    const normalized = CXP.norm(question);
    if (!normalized) return null;
    const course = String(item.course || '').trim();
    const cfg = CXP.cfg;
    const useBank = bankOn();
    const revision = useBank ? CXP.bank.revision : -1;
    const useTiku = !!(cfg.tiku && cfg.tiku.enabled);
    const settings = JSON.stringify([useBank, useTiku, cfg.fuzzyThreshold]);
    if (cacheConfig !== cfg || cacheRevision !== revision || cacheSettings !== settings) {
      cache.clear();
      cacheConfig = cfg;
      cacheRevision = revision;
      cacheSettings = settings;
    }
    const key = JSON.stringify([course, normalized, item.kind || '']);
    if (cache.has(key)) return cache.get(key);

    if (useBank) {
      const hit = CXP.bank.find(question, course);
      if (hit && hit.answer) {
        S.stats.bank++;
        const r = { answer: hit.answer, source: '本地题库', score: hit.score, course: hit.course };
        cacheResult(key, r);
        return r;
      }
    }

    if (useTiku) {
      const res = await CXP.send({ type: 'cx_tiku_query', payload: { question: question, type: item.kind || '' } });
      if (res && res.answer) {
        S.stats.tiku++;
        CXP.log('外部题库命中：' + String(res.answer).slice(0, 24));
        const r = { answer: res.answer, source: '外部题库' };
        if (cacheConfig === cfg && cacheRevision === revision && cacheSettings === settings) cacheResult(key, r);
        await CXP.bank.record(question, res.answer, item.kind || '', course);
        return r;
      }
      if (res && res.error) CXP.log('外部题库查询失败：' + res.error, 'warn');
    }

    return null;
  };

  /**
   * 单题完整链路：本地题库 → 外部题库 → AI（单题即时请求）
   * 视频弹窗题这种一次只有一题的场景用这个。
   */
  S.solveSingle = async (item) => {
    const r = await S.solveOne(item);
    if (r) return r;
    if (CXP.cfg.ai && CXP.cfg.ai.enabled) {
      const arr = await S.askAi([item]);
      if (arr[0]) return arr[0];
    }
    S.stats.miss++;
    return null;
  };

  /**
   * 批量求解：先逐题查本地/外部题库，剩下的合并成几次 AI 请求
   * @param {Array<{idx:any, question:string, kind?:string, options?:string[]}>} list
   * @returns {Promise<Map<any, {answer:string, source:string}>>}
   */
  S.solveMany = async (list) => {
    const out = new Map();
    const misses = [];
    const course = CXP.courseName();

    for (let i = 0; i < list.length; i++) {
      const item = Object.assign({}, list[i], { course: list[i].course || course });
      let r = null;
      try { r = await S.solveOne(item); } catch (_) {}
      if (r) out.set(item.idx, r);
      else misses.push(item);
    }

    if (misses.length && CXP.cfg.ai && CXP.cfg.ai.enabled) {
      CXP.log('未命中 ' + misses.length + ' 题，转 AI 批量作答');
      const aiResults = await S.askAi(misses);
      misses.forEach((item, i) => {
        const r = aiResults[i];
        if (r) out.set(item.idx, r);
        else S.stats.miss++;
      });
    } else {
      S.stats.miss += misses.length;
    }

    return out;
  };

  /** 分批请求 AI，返回与 items 等长的数组，未命中为 null */
  S.askAi = async (items) => {
    syncAiCache();
    const size = Math.max(1, Math.min(10, Number(CXP.cfg.ai.batchSize) || 5));
    const results = new Array(items.length).fill(null);
    const toAsk = [];

    for (let i = 0; i < items.length; i++) {
      const k = aiKeyOf(items[i]);
      if (aiCache.has(k)) {
        results[i] = aiCache.get(k);
      } else {
        toAsk.push({ index: i, item: items[i], key: k });
      }
    }

    for (let i = 0; i < toAsk.length; i += size) {
      const chunk = toAsk.slice(i, i + size);
      const payload = {
        questions: chunk.map((entry, j) => ({
          i: j + 1,
          question: entry.item.question,
          kind: entry.item.kind || '',
          options: entry.item.options || []
        }))
      };

      const res = await CXP.send({ type: 'cx_ai_answer', payload: payload });

      if (!res || res.error) {
        if (res && res.error) CXP.log('AI 请求失败：' + res.error, 'warn');
        continue;
      }

      const answers = res.answers || (res.answer ? [{ i: 1, answer: res.answer }] : []);
      for (let j = 0; j < chunk.length; j++) {
        const entry = chunk[j];
        const c = entry.item;
        const found = answers.find((a) => Number(a.i) === j + 1);
        if (found && found.answer) {
          S.stats.ai++;
          const r = { answer: found.answer, source: 'AI' };
          putLru(aiCache, entry.key, r);
          try { await CXP.bank.record(c.question, found.answer, c.kind || '', c.course || '', { source: 'ai' }); } catch (_) {}
          results[entry.index] = r;
        }
      }

      await CXP.sleep(150);
    }

    return results;
  };

  /** 面板用：一次问答的总结文本 */
  S.summary = () => {
    const s = S.stats;
    return '本地 ' + s.bank + ' · 外部 ' + s.tiku + ' · AI ' + s.ai + ' · 未解 ' + s.miss;
  };
})();
