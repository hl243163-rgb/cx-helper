/* CX Helper · 配置加载 / 深度合并 / 跨 frame 热同步 */
(() => {
  const CXP = window.CXP;
  if (CXP.__cfgReady) return;
  CXP.__cfgReady = true;

  const DEFAULTS = window.CX_DEFAULTS || CXP.DEFAULTS;
  if (!DEFAULTS) {
    console.error('[CX Helper] 默认配置未加载，请检查 manifest 中 shared/defaults.js 是否排在最前');
    return;
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));

  const merge = (base, patch) => {
    if (!patch || typeof patch !== 'object') return base;
    Object.keys(patch).forEach((k) => {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
      const v = patch[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        base[k] = merge(base[k] && typeof base[k] === 'object' ? base[k] : {}, v);
      } else {
        base[k] = v;
      }
    });
    return base;
  };

  const sanitizeForContent = (c) => {
    if (!c || typeof c !== 'object') return c;
    if (CXP.hasExt) {
      if (c.ai && typeof c.ai === 'object') {
        c.ai.hasKey = !!(c.ai.hasKey || String(c.ai.apiKey || '').trim());
        c.ai.apiKey = '';
      }
      if (c.tiku && typeof c.tiku === 'object') {
        c.tiku.headers = '';
      }
    }
    return c;
  };

  CXP.deepMerge = merge;
  CXP.cfg = sanitizeForContent(merge(clone(DEFAULTS), {}));
  CXP.cfgListeners = CXP.cfgListeners || [];
  CXP.onCfgChange = (fn) => {
    if (typeof fn !== 'function') return () => {};
    CXP.cfgListeners.push(fn);
    return () => { CXP.cfgListeners = CXP.cfgListeners.filter((f) => f !== fn); };
  };
  const notifyCfg = () => {
    CXP.cfgListeners.forEach((fn) => { try { fn(CXP.cfg); } catch (_) {} });
  };

  CXP.loadCfg = async () => {
    let saved = null;
    try { saved = await CXP.store.get('cx_cfg'); } catch (_) {}
    CXP.cfg = sanitizeForContent(merge(clone(DEFAULTS), saved || {}));
    return CXP.cfg;
  };

  CXP.saveCfg = async () => {
    try {
      const toSave = sanitizeForContent(clone(CXP.cfg));
      const ok = await CXP.store.set('cx_cfg', toSave);
      if (!ok) CXP.log('保存配置失败', 'warn');
    } catch (_) {
      CXP.log('保存配置失败', 'warn');
    }
  };

  /* 配置在任意页面/弹窗改动后，其余 frame 立即生效 */
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local' || !changes.cx_cfg) return;
        CXP.cfg = sanitizeForContent(merge(clone(DEFAULTS), changes.cx_cfg.newValue || {}));
        notifyCfg();
        CXP.log('收到配置更新，已热重载');
      });
    }
  } catch (_) {}
})();
