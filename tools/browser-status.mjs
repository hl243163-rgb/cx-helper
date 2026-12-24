#!/usr/bin/env node
/**
 * CX Helper · 浏览器安装状态监控（只读）
 *
 * 能看什么：
 *   - 扩展在 Edge / Chrome 哪个 profile 里注册、是否启用、加载路径、ID 是否对应当前仓库
 *   - 授予了哪些站点权限（能反推出 AI / 外部题库是否已授权）
 *   - service worker 是否启动过、安装与更新时间
 *   - 扩展 storage 里已写入哪些键，并从日志里还原关键配置（API Key 只报"已填/未填"）
 *
 * 用法：
 *   node tools/browser-status.mjs          单次报告
 *   node tools/browser-status.mjs --json   机器可读
 *   node tools/browser-status.mjs --watch  每 5 秒轮询，只打印变化（Ctrl+C 退出）
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARGS = process.argv.slice(2);
const JSON_MODE = ARGS.includes('--json');
const WATCH = ARGS.includes('--watch');

const HOME = os.homedir();
const LOCAL = process.env.LOCALAPPDATA || path.join(HOME, 'AppData', 'Local');

const BROWSERS = [
  { key: 'edge', label: 'Microsoft Edge', dir: path.join(LOCAL, 'Microsoft', 'Edge', 'User Data') },
  { key: 'chrome', label: 'Google Chrome', dir: path.join(LOCAL, 'Google', 'Chrome', 'User Data') }
];

const KEYS = ['cx_cfg', 'cx_secrets', 'cx_bank', 'cx_bank_off', 'cx_conflicts', 'cx_pending', 'cx_todo', 'cx_batch'];

const ALPHA = 'abcdefghijklmnop';
const idFromPath = (p) => {
  const h = crypto.createHash('sha256').update(Buffer.from(p, 'utf16le')).digest();
  let s = '';
  for (let i = 0; i < 16; i++) s += ALPHA[(h[i] >> 4) & 0xf] + ALPHA[h[i] & 0xf];
  return s;
};

const readJson = (file) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return null; }
};

/** WebKit 时间戳（1601 起的微秒）→ 本地时间 */
const webkitTime = (v) => {
  const n = Number(v);
  if (!n) return '';
  const ms = n / 1000 - 11644473600000;
  return new Date(ms).toLocaleString('zh-CN');
};

/** 在 Secure Preferences / Preferences 里找本扩展 */
const findEntries = (profileDir) => {
  const files = [path.join(profileDir, 'Secure Preferences'), path.join(profileDir, 'Preferences')];
  const hits = [];

  for (const file of files) {
    const data = readJson(file);
    const settings = data && data.extensions && data.extensions.settings;
    if (!settings) continue;

    Object.keys(settings).forEach((id) => {
      const entry = settings[id] || {};
      const p = String(entry.path || '');
      const embedded = entry.manifest || {};
      const fileManifest = (p && path.isAbsolute(p)) ? readJson(path.join(p, 'manifest.json')) : null;
      const manifestGuess = Object.assign({}, embedded, fileManifest || {});
      const name = String(manifestGuess.name || '');

      /* 只认「路径指向 cx-helper 目录」：空路径 / 别的目录一律排除，避免同名幽灵条目 */
      const byPath = !!p && path.isAbsolute(p) && /[\\/]cx-helper([\\/]|$)/i.test(p);
      if (!byPath) return;
      if (!/CX Helper|学习通网课助手/i.test(name)) return;

      const disabled = Array.isArray(entry.disable_reasons) ? entry.disable_reasons : [];
      const enabled = typeof entry.state === 'number' ? entry.state === 1 : disabled.length === 0;

      hits.push({
        id,
        file: path.basename(file),
        path: p,
        name: name,
        version: manifestGuess.version || '',
        author: manifestGuess.author || '',
        enabled,
        disable_reasons: disabled,
        from_webstore: entry.from_webstore === true,
        location: entry.location,
        installed: webkitTime(entry.first_install_time),
        updated: webkitTime(entry.last_update_time),
        service_worker_started: entry.has_started_service_worker === true,
        hosts: (entry.active_permissions && entry.active_permissions.explicit_host) || []
      });
    });
  }
  return hits;
};

/** 从指定锚点之后切出首个平衡 JSON 对象 */
const sliceBalancedJson = (raw, fromIndex) => {
  const start = raw.indexOf('{', fromIndex);
  if (start < 0) return null;

  let depth = 0;
  let inStr = false;
  let esc = false;

  for (let i = start; i < raw.length; i++) {
    const ch = raw[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try { return JSON.parse(raw.slice(start, i + 1)); } catch (_) { return null; }
      }
    }
  }
  return null;
};

/** 从一段（可能不完整的）JSON 文本里切出 "key":{...} 对象 */
const sliceObject = (raw, key) => {
  const anchor = raw.indexOf('"' + key + '":{');
  if (anchor < 0) return null;
  return sliceBalancedJson(raw, anchor);
};

/** 读 storage 目录：体积、键命中、可还原的配置片段（raw 仅停留在局部变量，绝不挂载到返回值） */
const inspectStorage = (profileDir, id) => {
  const dir = path.join(profileDir, 'Local Extension Settings', id);
  const out = { dir, exists: fs.existsSync(dir), bytes: 0, mtime: '', keys: {}, config: null };

  if (!out.exists) return out;

  try {
    fs.readdirSync(dir).forEach((f) => {
      const st = fs.statSync(path.join(dir, f));
      out.bytes += st.size;
      if (!out.mtime || st.mtime > new Date(out.mtime)) out.mtime = st.mtime.toISOString();
    });
  } catch (_) {}

  let raw = '';
  try {
    const dataFiles = fs.readdirSync(dir)
      .filter((f) => /\.(?:log|ldb)$/i.test(f))
      .map((f) => {
        const full = path.join(dir, f);
        let mtime = 0;
        try { mtime = fs.statSync(full).mtimeMs; } catch (_) {}
        return { full, mtime };
      })
      .sort((a, b) => a.mtime - b.mtime);
    raw = dataFiles.map((f) => {
      try { return fs.readFileSync(f.full).toString('latin1'); } catch (_) { return ''; }
    }).join('\n');
  } catch (_) {}

  KEYS.forEach((k) => { out.keys[k] = raw ? raw.split(k).length - 1 : 0; });

  /* 从日志里还原配置字段（不打印敏感值；取最后一次写入） */
  const fromLast = (key) => {
    const idx = raw.lastIndexOf('"' + key + '":{');
    if (idx < 0) return null;
    return sliceObject(raw.slice(idx), key);
  };

  const fromLastStorageKey = (storageKey) => {
    const idx = raw.lastIndexOf(storageKey + '{');
    if (idx < 0) return null;
    return sliceBalancedJson(raw, idx + storageKey.length);
  };

  const ai = fromLast('ai');
  const video = fromLast('video');
  const exam = fromLast('exam');
  const sec = fromLastStorageKey('cx_secrets');

  if (ai || video || exam || sec) {
    const apiKeyFilled = !!(
      (sec && String(sec.aiApiKey || '').trim().length > 3) ||
      (ai && (ai.hasKey === true || String(ai.apiKey || '').trim().length > 3))
    );
    out.config = {
      ai_enabled: !!(ai && ai.enabled),
      provider: (ai && ai.provider) || '',
      model: (ai && ai.model) || '',
      baseUrl: (ai && ai.baseUrl) || '',
      api_key_filled: apiKeyFilled,
      video_speed: video && video.speed != null ? String(video.speed) : '',
      exam_guard: exam && typeof exam.guard === 'boolean' ? exam.guard : null
    };
  }

  return out;
};

/* ---------------- 采集 ---------------- */
const collect = () => {
  const report = { at: Date.now(), expectedId: idFromPath(ROOT), root: ROOT, installs: [] };

  BROWSERS.forEach((b) => {
    if (!fs.existsSync(b.dir)) return;

    let profiles = [];
    try {
      profiles = fs.readdirSync(b.dir).filter((d) => d === 'Default' || /^Profile \d+$/.test(d));
    } catch (_) {}

    profiles.forEach((p) => {
      const profileDir = path.join(b.dir, p);
      findEntries(profileDir).forEach((e) => {
        report.installs.push(Object.assign({ browser: b.label, profile: p }, e, {
          id_matches: e.id === report.expectedId,
          storage: inspectStorage(profileDir, e.id)
        }));
      });
    });
  });

  return report;
};

/* ---------------- 渲染 ---------------- */
const shortKeys = (s) => {
  const used = KEYS.filter((k) => s.keys[k] > 0);
  return used.length ? used.join(', ') : '（空）';
};

const render = (r) => {
  const L = [];
  L.push('CX Helper · 安装状态监控');
  L.push('仓库目录 : ' + r.root);
  L.push('预期 ID  : ' + r.expectedId);
  L.push('扫描时间 : ' + new Date(r.at).toLocaleString('zh-CN'));
  L.push('');

  if (!r.installs.length) {
    L.push('✗ 没在 Edge / Chrome 配置里找到本扩展。');
    L.push('  → edge://extensions 确认卡片存在；刚装的先完全退出浏览器再跑一次。');
    return L.join('\n');
  }

  r.installs.forEach((x) => {
    L.push('浏览器   : ' + x.browser + ' / ' + x.profile);
    L.push('名称     : ' + (x.name || '（未知）') + '  v' + (x.version || '?') + (x.author ? '  by ' + x.author : ''));
    L.push('状态     : ' + (x.enabled ? '✓ 已启用' : '✗ 已停用 ' + (x.disable_reasons.length ? '原因 ' + x.disable_reasons.join(',') : '')));
    L.push('ID       : ' + x.id + (x.id_matches ? '  （与本仓库路径一致）' : '  （来自另一份副本）'));
    L.push('加载路径 : ' + x.path);
    L.push('注册位置 : ' + x.file + ' · 安装 ' + (x.installed || '?') + (x.updated ? ' · 更新 ' + x.updated : ''));
    L.push('后台     : service worker ' + (x.service_worker_started ? '已启动过' : '还没启动过'));
    L.push('站点权限 : ' + (x.hosts.length ? x.hosts.join('  ') : '（无）'));
    L.push('');

    const s = x.storage;
    L.push('配置存储 : ' + (s.exists ? s.dir : '尚未创建'));
    if (s.exists) {
      L.push('  体积   : ' + s.bytes + ' 字节 · 最后写入 ' + (s.mtime ? new Date(s.mtime).toLocaleString('zh-CN') : '—'));
      L.push('  已写入 : ' + shortKeys(s));
      if (s.config) {
        const c = s.config;
        L.push('  关键项 : AI ' + (c.ai_enabled ? '已启用' : '未启用') +
          (c.provider ? ' · ' + c.provider + '/' + (c.model || '?') : '') +
          ' · Key ' + (c.api_key_filled ? '已填' : '未填'));
        if (c.video_speed) L.push('           倍速 ' + c.video_speed + 'x' + (c.exam_guard === null ? '' : ' · 考试守卫 ' + (c.exam_guard ? '开' : '关')));
      }
    }
    L.push('');

    /* 还差什么 */
    const gaps = [];
    if (!s.exists || !s.keys.cx_bank) gaps.push('题库未导入（设置页「导入文件」选 data/bank.seed.json）');
    if (s.config && !s.config.api_key_filled) gaps.push('DeepSeek Key 未填（不填只走本地题库 + 外部题库）');
    if (!s.keys.cx_cfg) gaps.push('设置页还没动过，用的全是默认值');

    if (gaps.length) {
      L.push('待完善   :');
      gaps.forEach((g) => L.push('  · ' + g));
    } else {
      L.push('待完善   : 无，打开学习通课程页刷新即可开始工作');
    }
    L.push('');
  });

  L.push('说明：浏览器运行时部分状态在内存里，本脚本读的是落盘配置；完全退出浏览器后看最准。');
  return L.join('\n');
};

/* ---------------- 主流程 ---------------- */
if (JSON_MODE) {
  console.log(JSON.stringify(collect(), null, 2));
  process.exit(0);
}

if (!WATCH) {
  const r = collect();
  console.log(render(r));
  process.exit(r.installs.length ? 0 : 1);
}

/* --watch：只在状态变化时打印 */
let last = '';
let lastSig = '';
const sig = (r) => JSON.stringify(r.installs.map((x) => [x.id, x.enabled, x.storage.bytes, x.storage.mtime, x.storage.keys]));

console.log('监控中，每 5 秒检查一次（Ctrl+C 退出）…\n');
const loop = () => {
  const r = collect();
  const s = sig(r);
  if (s !== lastSig) {
    const text = render(r);
    if (text !== last) {
      console.log('──── ' + new Date().toLocaleTimeString('zh-CN') + ' ────');
      console.log(text);
      console.log('');
      last = text;
    }
    lastSig = s;
  }
};

loop();
setInterval(loop, 5000);
