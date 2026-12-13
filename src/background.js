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
    sendResponse({ ok: true, version: '1.1.0' });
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

/** 带超时 + 429/5xx 重试的 fetch */
const fetchWithRetry = async (url, options, timeoutMs, retries) => {
  const max = retries == null ? 1 : retries;
  let lastErr = null;

  for (let attempt = 0; attempt <= max; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || 30000);
    try {
      const res = await fetch(url, Object.assign({}, options, { signal: controller.signal }));
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error('HTTP ' + res.status);
        if (attempt < max) { clearTimeout(timer); await new Promise((r) => setTimeout(r, 900)); continue; }
        return { res: res };
      }
      return { res: res };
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
    baseUrl: String(ai.baseUrl || preset.baseUrl || '').replace(/\/+$/, ''),
    model: ai.model || preset.model || 'deepseek-chat',
    key: String(ai.apiKey || '').trim(),
    temperature: Number(ai.temperature) || 0,
    timeout: Number(ai.timeoutMs) || 30000,
    jsonMode: ai.jsonMode !== false
  };
};

const parseAnswers = (text, count) => {
  const raw = String(text || '');
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return null;

  let obj;
  try { obj = JSON.parse(raw.slice(start, end + 1)); } catch (_) { return null; }

  if (Array.isArray(obj.answers)) {
    return obj.answers.map((a, i) => ({
      i: Number(a.i != null ? a.i : i + 1),
      answer: Array.isArray(a.answer) ? a.answer.join('|') : String(a.answer == null ? '' : a.answer).trim()
    }));
  }

  if (obj.answer != null) {
    return [{ i: 1, answer: Array.isArray(obj.answer) ? obj.answer.join('|') : String(obj.answer).trim() }];
  }

  // 放宽：模型可能返回 {"1":"A","2":"B"}
  const mapped = Object.keys(obj)
    .filter((k) => /^\d+$/.test(k))
    .map((k) => ({ i: Number(k), answer: String(obj[k]).trim() }));
  return mapped.length === count ? mapped : null;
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

  const body = {
    model: r.model,
    temperature: r.temperature,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: buildUserPrompt(questions) }
    ]
  };
  if (r.jsonMode) body.response_format = { type: 'json_object' };

  const url = r.baseUrl + '/chat/completions';
  const out = await fetchWithRetry(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + r.key },
    body: JSON.stringify(body)
  }, r.timeout, 1);

  if (out.error) return { error: out.error };

  const res = out.res;
  if (!res.ok) {
    let detail = '';
    try { detail = (await res.text()).slice(0, 240); } catch (_) {}
    return { error: 'HTTP ' + res.status + ' ' + detail };
  }

  let data;
  try { data = await res.json(); } catch (_) { return { error: '响应不是 JSON' }; }

  const text = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
  const answers = parseAnswers(text, questions.length);
  if (!answers || !answers.length) return { error: 'AI 返回无法解析', raw: String(text).slice(0, 300) };

  if (questions.length === 1) {
    return { answer: answers[0].answer, answers: answers, model: r.model, provider: r.provider };
  }
  return { answers: answers, model: r.model, provider: r.provider };
}

/* ---------------- 外部题库接口 ---------------- */
const escapeJsonString = (s) => JSON.stringify(String(s == null ? '' : s)).slice(1, -1);

const looksLikeAnswer = (v) => {
  const s = String(v || '').trim();
  if (!s || s.length > 80) return false;
  if (/^[A-Ha-h]{1,8}$/.test(s)) return true;
  if (/^(对|错|正确|错误|√|×)$/.test(s)) return true;
  if (/^[\u4e00-\u9fa5A-Za-z0-9 ,.，、]{1,60}$/.test(s)) return true;
  return false;
};

const pickAnswer = (data, depth) => {
  const d = depth || 0;
  if (d > 4 || data == null) return '';
  if (typeof data === 'string') return looksLikeAnswer(data) ? data.trim() : '';
  if (typeof data === 'number') return '';
  if (Array.isArray(data)) {
    for (const it of data) {
      const a = pickAnswer(it, d + 1);
      if (a) return a;
    }
    return '';
  }
  if (typeof data === 'object') {
    const keys = ['answer', 'ans', 'result', 'data', 'answers', 'correct', 'correctAnswer', 'value'];
    for (const k of keys) {
      if (k in data) {
        const a = pickAnswer(data[k], d + 1);
        if (a) return a;
      }
    }
    for (const k of Object.keys(data)) {
      const a = pickAnswer(data[k], d + 1);
      if (a) return a;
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

  const method = String(t.method || 'POST').toUpperCase();
  const bodyTpl = String(t.body || '{"question":"{{q}}","type":"{{type}}"}');
  const filled = bodyTpl
    .replace(/\{\{q\}\}/g, escapeJsonString(payload && payload.question))
    .replace(/\{\{type\}\}/g, escapeJsonString((payload && payload.type) || ''));

  let url = t.url;
  const options = { method: method, headers: headers };

  if (method === 'GET') {
    let query = '';
    try {
      const obj = JSON.parse(filled);
      query = new URLSearchParams(obj).toString();
    } catch (_) {
      query = 'question=' + encodeURIComponent((payload && payload.question) || '');
    }
    url += (url.indexOf('?') >= 0 ? '&' : '?') + query;
  } else {
    options.body = filled;
  }

  const out = await fetchWithRetry(url, options, Number(t.timeoutMs) || 6000, 0);
  if (out.error) return { error: out.error };
  if (!out.res.ok) return { error: 'HTTP ' + out.res.status };

  let data;
  try { data = await out.res.json(); } catch (_) { return { error: '接口返回不是 JSON' }; }

  const answer = pickAnswer(data, 0);
  if (!answer) return { error: '接口无答案', raw: JSON.stringify(data).slice(0, 200) };
  return { answer: answer };
}
