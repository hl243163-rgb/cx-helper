/* CX Helper · Service Worker：默认配置、AI 批量代答（DeepSeek 等）、外部题库接口代理 */
importScripts('shared/defaults.js');

const PRESETS = self.CX_PROVIDERS || {};
const DEFAULT_CFG = self.CX_DEFAULTS;

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const cur = await chrome.storage.local.get(['cx_cfg']);
    if (!cur.cx_cfg) {
      await chrome.storage.local.set({ cx_cfg: JSON.parse(JSON.stringify(DEFAULT_CFG)) });
    }
  } catch (_) {}
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return;

  if (msg.type === 'cx_ai_answer') {
    handleAi(msg.payload).then(sendResponse).catch((e) => sendResponse({ error: String((e && e.message) || e) }));
    return true;
  }

  if (msg.type === 'cx_tiku_query') {
    queryTiku(msg.payload).then(sendResponse).catch((e) => sendResponse({ error: String((e && e.message) || e) }));
    return true;
  }

  if (msg.type === 'cx_open_options') {
    openOptionsWithFallback()
      .then((ok) => sendResponse({ ok: ok }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg.type === 'cx_ping') {
    const ver = (() => { try { return chrome.runtime.getManifest().version; } catch (_) { return '1.5.3'; } })();
    sendResponse({ ok: true, version: ver });
    return true;
  }
});

/* ---------------- 公共 ---------------- */
const getCfg = async () => {
  const { cx_cfg } = await chrome.storage.local.get(['cx_cfg']);
  return cx_cfg || DEFAULT_CFG;
};

const getOrigin = (url) => {
  try { return new URL(url).origin + '/*'; } catch (_) { return ''; }
};

const permitted = async (url) => {
  const pattern = getOrigin(url);
  if (!pattern) return false;
  try { return await chrome.permissions.contains({ origins: [pattern] }); } catch (_) { return false; }
};

/** 带超时（覆盖响应体读取） + 429/5xx 重试的 fetch */
const fetchWithRetry = async (url, options, timeoutMs, retries) => {
  const max = retries == null ? 1 : retries;
  let lastErr = null;

  for (let attempt = 0; attempt <= max; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || 30000);
    try {
      const res = await fetch(url, Object.assign({}, options, { signal: controller.signal }));
      const text = await res.text();
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error('HTTP ' + res.status);
        if (attempt < max) { clearTimeout(timer); await new Promise((r) => setTimeout(r, 900)); continue; }
        return { status: res.status, ok: res.ok, text: text };
      }
      return { status: res.status, ok: res.ok, text: text };
    } catch (e) {
      lastErr = e;
      if (attempt >= max) return { error: (e && e.name === 'AbortError') ? '请求超时' : ((e && e.message) || String(e)) };
      await new Promise((r) => setTimeout(r, 700));
    } finally {
      clearTimeout(timer);
    }
  }
  return { error: (lastErr && lastErr.message) || '请求失败' };
};

/* ---------------- 打开设置页 ---------------- */
async function openOptionsWithFallback() {
  try {
    await chrome.runtime.openOptionsPage();
    return true;
  } catch (_) {}
  try {
    await chrome.tabs.create({ url: chrome.runtime.getURL('src/popup/popup.html') });
    return true;
  } catch (_) {}
  return false;
}

/* ---------------- AI 代答 ---------------- */
const SYSTEM_PROMPT = [
  '你是严谨的考试答题引擎，只输出 JSON，不要 Markdown 代码块、不要任何解释。',
  '输出结构：{"answers":[{"i":1,"answer":"A"}]}',
  '规则：',
  '1) 单选题 answer 为一个选项字母，如 "C"；',
  '2) 多选题 answer 为连续字母，如 "ABD"，必须按字母升序；',
  '3) 判断题 answer 为 "对" 或 "错"；',
  '4) 填空题按空位顺序给出数组，如 ["第一空","第二空"]；多选题不要用数组。',
  '5) 必须依据给出的选项字母作答，不许自造选项；',
  '6) 不确定也要给出最可能的答案，禁止留空。'
].join('\n');

const buildUserPrompt = (questions) => {
  const lines = ['共 ' + questions.length + ' 题，请逐题作答：'];
  questions.forEach((q, i) => {
    const idx = q.i != null ? q.i : i + 1;
    lines.push('');
    lines.push('[' + idx + '] 题型：' + (q.kind || '未知'));
    lines.push('题干：' + q.question);
    if (q.options && q.options.length) {
      lines.push('选项：');
      q.options.forEach((o) => lines.push('  ' + o));
    } else {
      lines.push('选项：（无，按题型直接给答案）');
    }
  });
  return lines.join('\n');
};

const resolveAi = (ai) => {
  const preset = PRESETS[ai.provider] || {};
  return {
    provider: ai.provider || 'custom',
    baseUrl: String(ai.baseUrl || preset.baseUrl || '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i, ''),
    model: String(ai.model || preset.model || 'deepseek-chat').trim(),
    key: String(ai.apiKey || '').trim(),
    temperature: Number(ai.temperature) || 0,
    timeout: Number(ai.timeoutMs) || 30000,
    jsonMode: ai.jsonMode !== false
  };
};

const formatAnswerValue = (val) => {
  if (val == null) return '';
  if (Array.isArray(val)) return val.map((x) => String(x == null ? '' : x).trim()).filter(Boolean).join('|');
  return String(val).trim();
};

const extractJsonPayload = (text) => {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidates = [];
  if (fenced && fenced[1]) candidates.push(fenced[1].trim());
  candidates.push(raw);

  const objStart = raw.indexOf('{');
  const objEnd = raw.lastIndexOf('}');
  if (objStart >= 0 && objEnd > objStart) candidates.push(raw.slice(objStart, objEnd + 1));

  const arrStart = raw.indexOf('[');
  const arrEnd = raw.lastIndexOf(']');
  if (arrStart >= 0 && arrEnd > arrStart) candidates.push(raw.slice(arrStart, arrEnd + 1));

  for (let i = 0; i < candidates.length; i++) {
    try { return JSON.parse(candidates[i]); } catch (_) {}
  }
  return null;
};

const normalizeAnswerArray = (arr) => arr
  .map((a, i) => {
    if (a == null) return null;
    if (typeof a === 'object' && !Array.isArray(a)) {
      const idx = Number(a.i != null ? a.i : (a.index != null ? a.index : i + 1));
      const ans = formatAnswerValue(a.answer != null ? a.answer : a.ans);
      return ans ? { i: Number.isFinite(idx) ? idx : i + 1, answer: ans } : null;
    }
    const ans = formatAnswerValue(a);
    return ans ? { i: i + 1, answer: ans } : null;
  })
  .filter(Boolean);

const parseAnswers = (text, count) => {
  const obj = extractJsonPayload(text);
  if (obj == null) return null;

  if (Array.isArray(obj)) {
    const out = normalizeAnswerArray(obj);
    return out.length ? out : null;
  }

  if (typeof obj !== 'object') return null;

  if (Array.isArray(obj.answers)) {
    const out = normalizeAnswerArray(obj.answers);
    return out.length ? out : null;
  }

  if (obj.answer != null) {
    const ans = formatAnswerValue(obj.answer);
    return ans ? [{ i: 1, answer: ans }] : null;
  }

  // 放宽：模型可能返回 {"1":"A","2":["空1","空2"]}
  const mapped = Object.keys(obj)
    .filter((k) => /^\d+$/.test(k))
    .map((k) => ({ i: Number(k), answer: formatAnswerValue(obj[k]) }))
    .filter((x) => x.answer);
  return mapped.length ? mapped : null;
};

async function handleAi(payload) {
  if (!payload) return { error: '空请求' };

  const cfg = await getCfg();
  const ai = cfg.ai || {};
  if (!ai.enabled) return { error: 'AI 未启用' };

  const r = resolveAi(ai);
  if (!r.baseUrl) return { error: '未填写 Base URL' };
  if (!r.key) return { error: '未填写 API Key（DeepSeek 控制台可创建）' };

  const questions = Array.isArray(payload.questions) && payload.questions.length
    ? payload.questions
    : (payload.question ? [{ i: 1, question: payload.question, kind: payload.kind, options: payload.options }] : []);

  if (!questions.length) return { error: '没有题目' };
  if (questions.length > 10) return { error: '单次最多 10 题' };

  if (!(await permitted(r.baseUrl))) {
    return { error: '未授权访问 ' + r.baseUrl + '，请在设置页重新开关一次 AI 以触发授权' };
  }

  const isReasoner = /reasoner|^o1|^o3/i.test(r.model);
  const makeBody = (useJsonMode) => {
    const b = {
      model: r.model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserPrompt(questions) }
      ]
    };
    if (!isReasoner) b.temperature = r.temperature;
    if (useJsonMode && !isReasoner) b.response_format = { type: 'json_object' };
    return b;
  };

  const url = r.baseUrl + '/chat/completions';
  const sendReq = (useJsonMode) => fetchWithRetry(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + r.key },
    body: JSON.stringify(makeBody(useJsonMode))
  }, r.timeout, 1);

  let out = await sendReq(r.jsonMode);
  if (!out.error && !out.ok && out.status === 400 && r.jsonMode && /response_format|json_object/i.test(out.text || '')) {
    out = await sendReq(false);
  }

  if (out.error) return { error: out.error };

  if (!out.ok) {
    return { error: 'HTTP ' + out.status + ' ' + String(out.text || '').slice(0, 240) };
  }

  let data;
  try { data = JSON.parse(out.text || ''); } catch (_) { return { error: '响应不是 JSON' }; }

  const text = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
  const answers = parseAnswers(text, questions.length);
  if (!answers || !answers.length) return { error: 'AI 返回无法解析', raw: String(text).slice(0, 300) };

  if (questions.length === 1) {
    const first = answers.find((a) => Number(a.i) === Number(questions[0].i || 1)) || answers[0];
    if (!first || !first.answer) return { error: 'AI 返回空答案', raw: String(text).slice(0, 300) };
    return { answer: first.answer, answers: answers, model: r.model, provider: r.provider };
  }
  return { answers: answers, model: r.model, provider: r.provider };
}

/* ---------------- 外部题库接口 ---------------- */
const escapeJsonString = (s) => JSON.stringify(String(s == null ? '' : s)).slice(1, -1);

const INVALID_TIKU_TEXT = /^(?:未找到|未找到答案|暂无答案|无答案|没有找到|未收录|查无此题|查询失败|请求失败|暂无|not\s*found|null|undefined|none|error|fail|failed|success|ok)$/i;

const looksLikeAnswer = (v) => {
  const s = String(v == null ? '' : v).trim();
  if (!s || s.length > 200) return false;
  if (INVALID_TIKU_TEXT.test(s)) return false;
  return true;
};

const ANSWER_KEYS = ['answer', 'ans', 'answers', 'correct', 'correctAnswer', 'rightAnswer', 'daan', 'value'];
const CONTAINER_KEYS = ['data', 'result', 'results', 'items', 'list', 'records', 'body'];

const pickAnswer = (data, depth, inAnswerField) => {
  const d = depth || 0;
  if (d > 5 || data == null) return '';

  if (typeof data === 'string') return looksLikeAnswer(data) ? data.trim() : '';
  if (typeof data === 'number') return inAnswerField ? String(data) : '';
  if (typeof data === 'boolean') return inAnswerField ? (data ? '对' : '错') : '';

  if (Array.isArray(data)) {
    if (inAnswerField && data.length && data.every((x) => typeof x === 'string' || typeof x === 'number')) {
      const joined = data.map((x) => String(x).trim()).filter(looksLikeAnswer).join('|');
      if (joined) return joined;
    }
    for (let i = 0; i < data.length; i++) {
      const a = pickAnswer(data[i], d + 1, inAnswerField);
      if (a) return a;
    }
    return '';
  }

  if (typeof data === 'object') {
    for (let i = 0; i < ANSWER_KEYS.length; i++) {
      const k = ANSWER_KEYS[i];
      if (k in data) {
        const a = pickAnswer(data[k], d + 1, true);
        if (a) return a;
      }
    }
    for (let i = 0; i < CONTAINER_KEYS.length; i++) {
      const k = CONTAINER_KEYS[i];
      if (k in data) {
        const a = pickAnswer(data[k], d + 1, false);
        if (a) return a;
      }
    }
  }
  return '';
};

async function queryTiku(payload) {
  const cfg = await getCfg();
  const t = cfg.tiku || {};
  if (!t.enabled) return { error: '外部题库未启用' };
  if (!t.url) return { error: '未填写题库接口地址' };

  if (!(await permitted(t.url))) {
    return { error: '未授权访问 ' + t.url + '，请在设置页重新开关一次外部题库' };
  }

  let headers = {};
  try { headers = JSON.parse(t.headers || '{}'); } catch (_) {}
  if (!headers || typeof headers !== 'object' || Array.isArray(headers)) headers = {};

  const qRaw = String((payload && payload.question) || '');
  const typeRaw = String((payload && payload.type) || '');
  const method = String(t.method || 'POST').toUpperCase();
  const bodyTpl = String(t.body || '{"question":"{{q}}","type":"{{type}}"}');
  const filled = bodyTpl
    .replace(/\{\{q\}\}/g, escapeJsonString(qRaw))
    .replace(/\{\{type\}\}/g, escapeJsonString(typeRaw));

  let url = String(t.url).trim();
  const hasPlaceholderInUrl = /\{\{q\}\}|\{\{type\}\}/.test(url);
  if (hasPlaceholderInUrl) {
    url = url
      .replace(/\{\{q\}\}/g, encodeURIComponent(qRaw))
      .replace(/\{\{type\}\}/g, encodeURIComponent(typeRaw));
  }

  const options = { method: method, headers: headers };

  if (method === 'GET') {
    if (!hasPlaceholderInUrl) {
      let query = '';
      try {
        const obj = JSON.parse(filled);
        query = new URLSearchParams(obj).toString();
      } catch (_) {
        query = 'question=' + encodeURIComponent(qRaw);
      }
      url += (url.indexOf('?') >= 0 ? '&' : '?') + query;
    }
  } else {
    const hasCt = Object.keys(headers).some((k) => k.toLowerCase() === 'content-type');
    if (!hasCt && /^\s*[\[{]/.test(filled)) headers['Content-Type'] = 'application/json';
    options.body = filled;
  }

  const out = await fetchWithRetry(url, options, Number(t.timeoutMs) || 6000, 0);
  if (out.error) return { error: out.error };
  if (!out.ok) return { error: 'HTTP ' + out.status };

  let data;
  try { data = JSON.parse(out.text || ''); } catch (_) { return { error: '接口返回不是 JSON' }; }

  const answer = pickAnswer(data, 0, false);
  if (!answer) return { error: '接口无答案', raw: JSON.stringify(data).slice(0, 200) };
  return { answer: answer };
}

self.__cxBgTest = { parseAnswers, pickAnswer, looksLikeAnswer, resolveAi };
