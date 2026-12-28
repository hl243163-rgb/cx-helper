/* CX Helper · Service Worker：默认配置、AI 批量代答（DeepSeek 等）、外部题库接口代理 */
importScripts('shared/defaults.js');

const PRESETS = self.CX_PROVIDERS || {};
const DEFAULT_CFG = self.CX_DEFAULTS;
const FALLBACK_VERSION = '1.5.5';
const ALLOWED_STATUS_KEYS = new Set(['video', 'exam', 'batch']);
const ALLOWED_CMDS = new Set(['next', 'scroll', 'mark', 'unmark', 'solve', 'submit', 'collect', 'scan', 'pause', 'resume']);
const MAX_QUESTIONS = 10;
const MAX_QUESTION_LEN = 1200;
const MAX_KIND_LEN = 40;
const MAX_OPTIONS = 12;
const MAX_OPTION_LEN = 300;
const MAX_PROMPT_CHARS = 12000;
const MAX_TIKU_Q_LEN = 1200;
const MAX_TIKU_TYPE_LEN = 40;

const clone = (o) => JSON.parse(JSON.stringify(o));

const deepMerge = (base, patch) => {
  if (!patch || typeof patch !== 'object') return base;
  Object.keys(patch).forEach((k) => {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
    const v = patch[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      base[k] = deepMerge(base[k] && typeof base[k] === 'object' ? base[k] : {}, v);
    } else {
      base[k] = v;
    }
  });
  return base;
};

const isLoopbackHost = (host) => {
  const h = String(host || '').toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
};

const isContentOriginHost = (host) => /(?:^|\.)chaoxing\.com$/i.test(String(host || ''));

const validateEndpointUrl = (rawUrl) => {
  let u;
  try { u = new URL(String(rawUrl || '').trim()); } catch (_) { return { ok: false, error: '接口 URL 格式无效' }; }
  if (u.username || u.password) return { ok: false, error: '接口 URL 不允许内嵌凭证' };
  if (u.protocol === 'https:') {
    if (isContentOriginHost(u.hostname)) return { ok: false, error: '禁止向课程站域名发送 API 请求' };
    return { ok: true, url: u };
  }
  if (u.protocol === 'http:' && isLoopbackHost(u.hostname)) {
    return { ok: true, url: u };
  }
  return { ok: false, error: '仅允许 HTTPS 地址或本机回环地址（127.0.0.1 / localhost），拒绝明文 HTTP 传输' };
};

/** 迁移旧版本中存放在 cx_cfg 里的明文密钥到独立键 cx_secrets */
const migrateLegacySecrets = async () => {
  try {
    const cur = await chrome.storage.local.get(['cx_cfg', 'cx_secrets']);
    if (!cur.cx_cfg) {
      const initial = clone(DEFAULT_CFG);
      initial.ai.apiKey = '';
      initial.ai.hasKey = false;
      initial.tiku.headers = '';
      await chrome.storage.local.set({ cx_cfg: initial });
      return;
    }
    const cfg = cur.cx_cfg;
    const sec = (cur.cx_secrets && typeof cur.cx_secrets === 'object') ? Object.assign({}, cur.cx_secrets) : {};
    let dirtyCfg = false;
    let dirtySec = false;

    const legacyKey = String((cfg.ai && cfg.ai.apiKey) || '').trim();
    if (legacyKey) {
      if (!sec.aiApiKey) { sec.aiApiKey = legacyKey; dirtySec = true; }
      cfg.ai.apiKey = '';
      cfg.ai.hasKey = true;
      dirtyCfg = true;
    } else if (cfg.ai && typeof cfg.ai.hasKey !== 'boolean') {
      cfg.ai.hasKey = !!String(sec.aiApiKey || '').trim();
      dirtyCfg = true;
    }

    const legacyHeaders = String((cfg.tiku && cfg.tiku.headers) || '').trim();
    if (legacyHeaders) {
      if (!sec.tikuHeaders) { sec.tikuHeaders = legacyHeaders; dirtySec = true; }
      cfg.tiku.headers = '';
      dirtyCfg = true;
    }

    if (dirtySec || dirtyCfg) {
      const update = {};
      if (dirtyCfg) update.cx_cfg = cfg;
      if (dirtySec) update.cx_secrets = sec;
      await chrome.storage.local.set(update);
    }
  } catch (_) {}
};

chrome.runtime.onInstalled.addListener(() => {
  void migrateLegacySecrets();
});
void migrateLegacySecrets();

/* ---------------- 日志看板中枢 ----------------
   汇总内容脚本与后台请求的日志，落盘 cx_logs 供设置页实时展示；
   所有文本先脱敏再存储，绝不把 API Key / Bearer 凭证写进日志。 */
const LOG_KEY = 'cx_logs';
const LOG_MAX = 400;
const LOG_FLUSH_MS = 350;
const LOG_LEVELS = new Set(['info', 'warn', 'error']);

const redactSecrets = (s) => String(s == null ? '' : s)
  .replace(/(Bearer\s+)[A-Za-z0-9._-]{8,}/gi, '$1***')
  .replace(/sk-[A-Za-z0-9._-]{6,}/gi, 'sk-***')
  .replace(/("?api[_-]?key"?\s*[:=]\s*["']?)[^"'\s,}]+/gi, '$1***');

let logLines = [];
let logFlushTimer = null;
const logReady = (async () => {
  try {
    const r = await chrome.storage.local.get([LOG_KEY]);
    logLines = Array.isArray(r && r[LOG_KEY]) ? r[LOG_KEY].slice(-LOG_MAX) : [];
  } catch (_) {
    logLines = [];
  }
})();

const flushLogs = () => new Promise((resolve) => {
  try {
    chrome.storage.local.set({ [LOG_KEY]: logLines }, () => {
      void chrome.runtime.lastError;
      resolve();
    });
  } catch (_) {
    resolve();
  }
});

const scheduleLogFlush = () => {
  if (logFlushTimer) clearTimeout(logFlushTimer);
  logFlushTimer = setTimeout(() => {
    logFlushTimer = null;
    void flushLogs();
  }, LOG_FLUSH_MS);
};

const appendLogs = async (input, defaultSrc) => {
  await logReady;
  const arr = Array.isArray(input) ? input : [input];
  let added = false;
  for (let i = 0; i < arr.length && i < 60; i++) {
    const line = arr[i];
    if (!line || typeof line !== 'object') continue;
    const msg = redactSecrets(String(line.msg == null ? '' : line.msg).slice(0, 600));
    if (!msg) continue;
    logLines.push({
      t: Number(line.t) || Date.now(),
      level: LOG_LEVELS.has(line.level) ? line.level : 'info',
      msg: msg,
      from: String(line.from == null ? '' : line.from).slice(0, 120),
      src: String(line.src || defaultSrc || 'content').slice(0, 20)
    });
    added = true;
  }
  if (!added) return;
  if (logLines.length > LOG_MAX) logLines.splice(0, logLines.length - LOG_MAX);
  scheduleLogFlush();
};

const bgLog = (msg, level = 'info', from = 'background.js') => {
  void appendLogs([{ t: Date.now(), level, msg, from, src: 'background' }], 'background');
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return;
  if (!sender || sender.id !== chrome.runtime.id) {
    sendResponse({ error: '未授权的调用来源' });
    return;
  }

  if (msg.type === 'cx_ai_answer') {
    handleAi(msg.payload).then(sendResponse).catch((e) => sendResponse({ error: String((e && e.message) || e) }));
    return true;
  }

  if (msg.type === 'cx_ai_models') {
    fetchAiModels().then(sendResponse).catch((e) => sendResponse({ error: String((e && e.message) || e) }));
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

  if (msg.type === 'cx_frame_to_top') {
    const tabId = sender.tab && sender.tab.id;
    const payload = msg.payload;
    if (tabId == null || !payload || typeof payload !== 'object') {
      sendResponse({ ok: false });
      return;
    }
    const okType =
      (payload.type === 'status' && ALLOWED_STATUS_KEYS.has(payload.key)) ||
      (payload.type === 'log' && payload.line && typeof payload.line === 'object') ||
      (payload.type === 'cmd' && payload.cmd === 'next') ||
      payload.type === 'confirm';
    if (!okType) {
      sendResponse({ ok: false });
      return;
    }
    try {
      chrome.tabs.sendMessage(tabId, { type: 'cx_top_relay', payload }, { frameId: 0 }, () => {
        void chrome.runtime.lastError;
        sendResponse({ ok: true });
      });
    } catch (_) {
      sendResponse({ ok: false });
    }
    return true;
  }

  if (msg.type === 'cx_frame_broadcast') {
    const tabId = sender.tab && sender.tab.id;
    const payload = msg.payload;
    if (tabId == null || sender.frameId !== 0 || !payload || payload.type !== 'cmd' || !ALLOWED_CMDS.has(payload.cmd)) {
      sendResponse({ ok: false });
      return;
    }
    try {
      chrome.tabs.sendMessage(tabId, { type: 'cx_cmd_relay', payload }, () => {
        void chrome.runtime.lastError;
        sendResponse({ ok: true });
      });
    } catch (_) {
      sendResponse({ ok: false });
    }
    return true;
  }

  if (msg.type === 'cx_ping') {
    const ver = (() => { try { return chrome.runtime.getManifest().version; } catch (_) { return FALLBACK_VERSION; } })();
    sendResponse({ ok: true, version: ver });
    return true;
  }

  if (msg.type === 'cx_log_push') {
    appendLogs(msg.payload && msg.payload.lines, sender.tab ? 'content' : 'popup')
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (msg.type === 'cx_log_read') {
    logReady.then(() => sendResponse({ ok: true, lines: logLines.slice() }))
      .catch(() => sendResponse({ ok: false, lines: [] }));
    return true;
  }

  if (msg.type === 'cx_log_clear') {
    (async () => {
      await logReady;
      logLines = [];
      if (logFlushTimer) {
        clearTimeout(logFlushTimer);
        logFlushTimer = null;
      }
      try { chrome.storage.local.remove(LOG_KEY); } catch (_) {}
      sendResponse({ ok: true });
    })();
    return true;
  }
});

/* ---------------- 公共 ---------------- */
const getCfg = async () => {
  const data = await chrome.storage.local.get(['cx_cfg', 'cx_secrets']);
  const cfg = deepMerge(clone(DEFAULT_CFG), (data && data.cx_cfg) || {});
  const sec = (data && data.cx_secrets && typeof data.cx_secrets === 'object') ? data.cx_secrets : {};
  const secretKey = String(sec.aiApiKey || '').trim();
  if (secretKey) cfg.ai.apiKey = secretKey;
  const secretHeaders = String(sec.tikuHeaders || '').trim();
  if (secretHeaders) cfg.tiku.headers = secretHeaders;
  else if (!String(cfg.tiku.headers || '').trim()) cfg.tiku.headers = DEFAULT_CFG.tiku.headers;
  return cfg;
};

const getOrigin = (url) => {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    return u.protocol + '//' + u.hostname + '/*';
  } catch (_) {
    return '';
  }
};

const permitted = async (url) => {
  const pattern = getOrigin(url);
  if (!pattern) return false;
  try { return await chrome.permissions.contains({ origins: [pattern] }); } catch (_) { return false; }
};

/** 带超时（覆盖响应体读取） + 429/5xx 重试与总预算控制的 fetch */
const fetchWithRetry = async (url, options, timeoutMs, retries, budget) => {
  const max = Math.max(0, retries == null ? 1 : retries);
  const perAttemptMs = Math.min(60000, Math.max(1000, Number(timeoutMs) || 30000));
  let lastErr = null;

  for (let attempt = 0; attempt <= max; attempt++) {
    if (budget) {
      if (budget.remaining <= 0) return { error: '请求重试预算已耗尽' };
      const leftMs = budget.deadline - Date.now();
      if (leftMs <= 500) return { error: '请求总超时' };
      budget.remaining -= 1;
    }
    const waitMs = budget ? Math.min(perAttemptMs, Math.max(500, budget.deadline - Date.now())) : perAttemptMs;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), waitMs);
    try {
      const res = await fetch(url, Object.assign({}, options, { signal: controller.signal }));
      const text = await res.text();
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error('HTTP ' + res.status);
        if (attempt < max && (!budget || (budget.remaining > 0 && budget.deadline - Date.now() > 1500))) {
          clearTimeout(timer);
          await new Promise((r) => setTimeout(r, 900));
          continue;
        }
        return { status: res.status, ok: res.ok, text: text };
      }
      return { status: res.status, ok: res.ok, text: text };
    } catch (e) {
      lastErr = e;
      if (attempt >= max || (budget && (budget.remaining <= 0 || budget.deadline - Date.now() <= 1500))) {
        return { error: (e && e.name === 'AbortError') ? '请求超时' : ((e && e.message) || String(e)) };
      }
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

const clampText = (v, max) => String(v == null ? '' : v).trim().slice(0, max);

const buildUserPrompt = (questions) => {
  const list = Array.isArray(questions) ? questions.slice(0, MAX_QUESTIONS) : [];
  const lines = ['共 ' + list.length + ' 题，请逐题作答：'];
  list.forEach((q, i) => {
    const idx = q && q.i != null ? q.i : i + 1;
    const kind = clampText(q && q.kind, MAX_KIND_LEN) || '未知';
    const stem = clampText(q && q.question, MAX_QUESTION_LEN);
    const opts = Array.isArray(q && q.options)
      ? q.options.slice(0, MAX_OPTIONS).map((o) => clampText(o, MAX_OPTION_LEN)).filter(Boolean)
      : [];
    lines.push('');
    lines.push('[' + idx + '] 题型：' + kind);
    lines.push('题干：' + stem);
    if (opts.length) {
      lines.push('选项：');
      opts.forEach((o) => lines.push('  ' + o));
    } else {
      lines.push('选项：（无，按题型直接给答案）');
    }
  });
  return lines.join('\n').slice(0, MAX_PROMPT_CHARS);
};

const resolveAi = (ai) => {
  const preset = PRESETS[ai.provider] || {};
  return {
    provider: ai.provider || 'custom',
    baseUrl: String(ai.baseUrl || preset.baseUrl || '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i, ''),
    model: String(ai.model || preset.model || 'deepseek-chat').trim(),
    key: String(ai.apiKey || '').trim(),
    temperature: Number(ai.temperature) || 0,
    timeout: Math.min(60000, Math.max(3000, Number(ai.timeoutMs) || 30000)),
    jsonMode: ai.jsonMode !== false
  };
};

/* ---------------- 拉取可用模型列表（OpenAI 兼容 /models） ---------------- */
const MAX_MODELS = 300;

/** 兼容 {data:[{id}]} / {data:{data:[...]}} / {models:[...]} / 字符串数组等多种返回体 */
const extractModelIds = (data) => {
  let raw = null;
  if (Array.isArray(data)) raw = data;
  else if (data && typeof data === 'object') {
    if (Array.isArray(data.data)) raw = data.data;
    else if (data.data && Array.isArray(data.data.data)) raw = data.data.data;
    else if (Array.isArray(data.models)) raw = data.models;
    else if (Array.isArray(data.result)) raw = data.result;
  }
  if (!raw) return [];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    const id = typeof item === 'string' ? item : (item && (item.id || item.name || item.model));
    if (typeof id !== 'string') continue;
    const v = id.trim().slice(0, 120);
    if (!v || seen.has(v)) continue;
    seen.add(v);
    out.push(v);
    if (out.length >= MAX_MODELS) break;
  }
  return out.sort((a, b) => a.localeCompare(b));
};

async function fetchAiModels() {
  const cfg = await getCfg();
  const ai = cfg.ai || {};
  const r = resolveAi(ai);
  if (!r.baseUrl) return { error: '未填写 Base URL' };
  const check = validateEndpointUrl(r.baseUrl);
  if (!check.ok) return { error: check.error };
  if (!r.key) return { error: '未填写 API Key' };
  if (!(await permitted(r.baseUrl))) {
    return { error: '未授权访问 ' + r.baseUrl + '，请在设置页重新开关一次 AI 以触发授权' };
  }

  const url = r.baseUrl + '/models';
  const out = await fetchWithRetry(url, {
    method: 'GET',
    headers: { Authorization: 'Bearer ' + r.key }
  }, Math.min(15000, Math.max(3000, Number(r.timeout) || 30000)), 0);

  if (out.error) {
    bgLog('拉取模型列表失败：' + out.error, 'error');
    return { error: out.error };
  }
  if (!out.ok) {
    bgLog('拉取模型列表失败：HTTP ' + out.status, 'error');
    return { error: 'HTTP ' + out.status + '（该服务商可能不支持 /models 接口）' };
  }

  let data;
  try { data = JSON.parse(out.text || ''); } catch (_) {
    bgLog('拉取模型列表失败：响应不是 JSON', 'error');
    return { error: '响应不是 JSON' };
  }
  const models = extractModelIds(data);
  if (!models.length) {
    bgLog('拉取模型列表：接口未返回可用模型', 'warn');
    return { error: '接口未返回可用模型（可继续手动填写模型名）' };
  }
  bgLog('拉取模型列表：' + models.length + ' 个 · ' + r.provider);
  return { ok: true, models, provider: r.provider, baseUrl: r.baseUrl };
}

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
  const urlCheck = validateEndpointUrl(r.baseUrl);
  if (!urlCheck.ok) return { error: urlCheck.error };
  if (!r.key) return { error: '未填写 API Key（DeepSeek 控制台可创建）' };

  const questions = Array.isArray(payload.questions) && payload.questions.length
    ? payload.questions
    : (payload.question ? [{ i: 1, question: payload.question, kind: payload.kind, options: payload.options }] : []);

  if (!questions.length) return { error: '没有题目' };
  if (questions.length > MAX_QUESTIONS) return { error: '单次最多 10 题' };

  /* 注意：这行日志必须排在 questions 声明之后，否则会触发 TDZ：
     ReferenceError: Cannot access 'questions' before initialization */
  bgLog('AI 请求：' + r.provider + ' / ' + r.model + ' · ' + questions.length + ' 题');

  if (!(await permitted(r.baseUrl))) {
    return { error: '未授权访问 ' + r.baseUrl + '，请在设置页重新开关一次 AI 以触发授权' };
  }

  const isReasoner = /reasoner|^o1|^o3/i.test(r.model);
  const userPrompt = buildUserPrompt(questions);
  /* 部分服务商/模型（尤其是翻译类、中转站）只接受 role=user|assistant，不接受 system。
     降级时把系统提示词并入用户消息，而不是直接丢掉，否则模型会失去输出格式约束。 */
  const makeBody = (useJsonMode, useSystem) => {
    const messages = useSystem
      ? [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: userPrompt }]
      : [{ role: 'user', content: SYSTEM_PROMPT + '\n\n' + userPrompt }];
    const b = { model: r.model, messages: messages };
    if (!isReasoner) b.temperature = r.temperature;
    if (useJsonMode && !isReasoner) b.response_format = { type: 'json_object' };
    return b;
  };

  const url = r.baseUrl + '/chat/completions';
  const budget = { remaining: 4, deadline: Date.now() + Math.min(r.timeout * 3, 90000) };
  const sendReq = (useJsonMode, useSystem, maxRetries) => fetchWithRetry(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + r.key },
    body: JSON.stringify(makeBody(useJsonMode, useSystem))
  }, r.timeout, maxRetries, budget);

  const errBlob = (res) => String((res && res.text) || '') + ' ' + String((res && res.error) || '');
  const wantsNoJson = (res) => /response_format|json_object|json mode/i.test(errBlob(res));
  const wantsNoSystem = (res) => /role must be in|role .*(not allowed|invalid|unsupported)|system role/i.test(errBlob(res));

  /* 服务商兼容性问题逐级降级：先去 jsonMode，再去 system 角色，最后两者都去 */
  let out = await sendReq(r.jsonMode, true, 1);
  if (!out.error && !out.ok && out.status === 400) {
    const noJson = wantsNoJson(out);
    const noSys = wantsNoSystem(out);
    if (noJson || noSys) {
      bgLog('AI 请求降级：' + (noSys ? '去掉 system 角色' : '') + (noJson && noSys ? ' + ' : '') + (noJson ? '去掉 json 模式' : ''));
      out = await sendReq(noJson ? false : r.jsonMode, noSys ? false : true, 0);
      if (!out.error && !out.ok && out.status === 400 && (wantsNoJson(out) || wantsNoSystem(out))) {
        bgLog('AI 请求再次降级：同时去掉 system 角色与 json 模式');
        out = await sendReq(false, false, 0);
      }
    }
  }

  if (out.error) {
    bgLog('AI 请求失败：' + out.error, 'error');
    return { error: out.error };
  }

  if (!out.ok) {
    const err = 'HTTP ' + out.status + ' ' + String(out.text || '').slice(0, 240);
    bgLog('AI 请求失败：' + err, 'error');
    return { error: err };
  }

  let data;
  try { data = JSON.parse(out.text || ''); } catch (_) {
    bgLog('AI 响应不是 JSON', 'error');
    return { error: '响应不是 JSON' };
  }

  const text = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
  const answers = parseAnswers(text, questions.length);
  if (!answers || !answers.length) {
    bgLog('AI 返回无法解析：' + String(text).slice(0, 160), 'warn');
    return { error: 'AI 返回无法解析', raw: String(text).slice(0, 300) };
  }

  bgLog('AI 返回 ' + answers.length + ' 条答案 · ' + r.model);
  if (questions.length === 1) {
    const first = answers.find((a) => Number(a.i) === Number(questions[0].i || 1)) || answers[0];
    if (!first || !first.answer) {
      bgLog('AI 返回空答案', 'warn');
      return { error: 'AI 返回空答案', raw: String(text).slice(0, 300) };
    }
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
  const urlCheck = validateEndpointUrl(t.url);
  if (!urlCheck.ok) return { error: urlCheck.error };

  if (!(await permitted(t.url))) {
    return { error: '未授权访问 ' + t.url + '，请在设置页重新开关一次外部题库' };
  }

  let headers = {};
  try { headers = JSON.parse(t.headers || '{}'); } catch (_) {}
  if (!headers || typeof headers !== 'object' || Array.isArray(headers)) headers = {};

  const qRaw = clampText(payload && payload.question, MAX_TIKU_Q_LEN);
  const typeRaw = clampText(payload && payload.type, MAX_TIKU_TYPE_LEN);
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

  let safeUrl = url;
  try { const u = new URL(url); safeUrl = u.origin + u.pathname; } catch (_) {}
  bgLog('外部题库查询：' + method + ' ' + safeUrl.slice(0, 120));

  const timeoutMs = Math.min(30000, Math.max(1000, Number(t.timeoutMs) || 6000));
  const out = await fetchWithRetry(url, options, timeoutMs, 0);
  if (out.error) {
    bgLog('外部题库查询失败：' + out.error, 'error');
    return { error: out.error };
  }
  if (!out.ok) {
    bgLog('外部题库查询失败：HTTP ' + out.status, 'error');
    return { error: 'HTTP ' + out.status };
  }

  let data;
  try { data = JSON.parse(out.text || ''); } catch (_) {
    bgLog('外部题库返回不是 JSON', 'error');
    return { error: '接口返回不是 JSON' };
  }

  const answer = pickAnswer(data, 0, false);
  if (!answer) {
    bgLog('外部题库无答案', 'warn');
    return { error: '接口无答案', raw: JSON.stringify(data).slice(0, 200) };
  }
  bgLog('外部题库命中：' + String(answer).slice(0, 40));
  return { answer: answer };
}

if (typeof self.__cxBgTestHook === 'function') {
  self.__cxBgTestHook({
    parseAnswers,
    pickAnswer,
    looksLikeAnswer,
    resolveAi,
    validateEndpointUrl,
    buildUserPrompt,
    deepMerge,
    getOrigin,
    handleAi,
    queryTiku,
    extractModelIds,
    fetchAiModels
  });
}
