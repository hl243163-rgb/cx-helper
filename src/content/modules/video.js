/* CX Helper · 视频模块：接管 <video>、自动播放/静音/倍速/续播、弹窗题作答、结束切章 */
(() => {
  const CXP = window.CXP;
  if (CXP.__videoReady) return;
  CXP.__videoReady = true;

  /* 只在"像任务点播放器"的地方接管；泛型 <video> 只做播放控制，不触发切章 */
  const STRONG_VIDEO_SELECTORS = [
    'video#video_html5_api',
    'video.vjs-tech',
    '#video video',
    '.video-js video',
    '.ans-video video',
    '.ans-videoquiz video',
    '#videoContainer video',
    '.videoArea video'
  ];

  /* 学习通把课件投屏、屏幕共享放在独立子域，这些窗口里的 <video> 不是任务点 */
  const AUX_FRAME = /(^|\.)pan-yz\.chaoxing\.com$|(^|\.)pan-yz\.com$|screenshot|screen-?shot|m-screen|screen-share/i;

  const isAuxFrame = () => {
    try {
      const host = location.host || '';
      const path = location.pathname || '';
      return AUX_FRAME.test(host) || /m-screen|screen-?shot|screenshot/i.test(path);
    } catch (_) {
      return false;
    }
  };

  const PLAY_SELECTORS = [
    '.vjs-big-play-button',
    'button.vjs-play-control',
    '.vjs-play-control',
    '.ans-video-play',
    '.playButton',
    '#video .play-btn'
  ];

  const QUIZ_SELECTORS = [
    '.ans-videoquiz',
    '#ans-videoquiz',
    '.videoquiz',
    '#videoquiz',
    '.ans-videoquiz-box'
  ];

  const V = (CXP.video = {
    el: null,
    strong: false,
    skipKey: '',
    auxLogged: false,
    busy: false,
    lastEndAt: 0,
    lastReport: 0,
    solved: 0,
    missed: 0
  });

  /* ---------------- 元素发现 ---------------- */
  /**
   * @returns {{el: HTMLVideoElement, strong: boolean}|null}
   * strong=true 表示命中任务点播放器的特征选择器，只有这种视频播完才允许切章。
   */
  const findVideo = () => {
    for (let i = 0; i < STRONG_VIDEO_SELECTORS.length; i++) {
      const list = CXP.qa(STRONG_VIDEO_SELECTORS[i]);
      for (let j = 0; j < list.length; j++) {
        const v = list[j];
        if (!v) continue;
        if (v.readyState > 0 || v.currentSrc || v.src) return { el: v, strong: true };
      }
      if (list.length) return { el: list[0], strong: true };
    }

    const loose = CXP.qa('video').filter((v) => v && (v.readyState > 0 || v.currentSrc || v.src));
    if (loose.length) return { el: loose[0], strong: false };
    const any = CXP.qa('video');
    return any.length ? { el: any[0], strong: false } : null;
  };

  /** 只有任务点视频、够长、非循环播放，才允许"播完切下一节" */
  const canNavigate = (v) => {
    if (!V.strong) return false;
    try { if (v.loop) return false; } catch (_) {}
    const minSeconds = Number((CXP.cfg.video && CXP.cfg.video.minTaskDurationSec) || 10);
    return (Number(v.duration) || 0) >= minSeconds;
  };

  const RESULT_TEXT = /(回答正确|回答错误|你的答案|正确答案\s*[:：])/;

  const quizKey = (box) => CXP.norm(CXP.text(box)).slice(0, 80);

  const markSolved = (box) => {
    box.__cxpKey = quizKey(box);
    box.__cxpAt = Date.now();
  };

  const findQuizBox = () => {
    for (let i = 0; i < QUIZ_SELECTORS.length; i++) {
      const list = CXP.qa(QUIZ_SELECTORS[i]);
      for (let j = 0; j < list.length; j++) {
        const box = list[j];
        if (!CXP.isVisible(box)) continue;

        const hasInput = CXP.qa('input[type=radio],input[type=checkbox]', box).length > 0;
        const hasOpts = CXP.qa('.ans-videoquiz-opt, .ans-videoquiz-opt-con li', box).length >= 2;
        if (!hasInput && !hasOpts) continue;

        // 已出结果的回显框不再作答
        if (RESULT_TEXT.test(CXP.text(box))) continue;

        // 同一道题刚答过（节点被复用的情况）跳过，换题则重新作答
        if (box.__cxpKey === quizKey(box) && Date.now() - (box.__cxpAt || 0) < 25000) continue;

        return box;
      }
    }
    return null;
  };

  /* ---------------- 播放控制 ---------------- */
  const play = async (v) => {
    try {
      const p = v.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
      if (!v.paused) return true;
    } catch (_) {}

    const btn = CXP.pickVisible(PLAY_SELECTORS);
    if (btn) {
      btn.click();
      CXP.log('点击播放按钮');
      return true;
    }
    try { v.click(); } catch (_) {}
    return false;
  };

  const apply = (v) => {
    const cfg = CXP.cfg.video;

    if (cfg.muted && !v.muted) {
      try { v.muted = true; } catch (_) {}
    }

    const rate = Number(cfg.speed) || 1;
    if (Math.abs((v.playbackRate || 1) - rate) > 0.01) {
      try { v.playbackRate = rate; } catch (_) {}
    }

    const skip = Number(cfg.skipIntroSec) || 0;
    if (skip > 0 && v.currentTime > 0 && v.currentTime < skip - 1 && v.duration > skip + 5) {
      // 每个视频只跳一次片头：反复 seek 会让播放进度来回蹦
      const key = (v.currentSrc || v.src || '') + '|' + skip;
      if (V.skipKey !== key) {
        V.skipKey = key;
        try { v.currentTime = skip; } catch (_) {}
      }
    }
  };

  /* ---------------- 弹窗题 ---------------- */
  const readQuizOptions = (box) => {
    let nodes = CXP.qa('.ans-videoquiz-opt', box);
    if (!nodes.length) {
      nodes = CXP.qa('.ans-videoquiz-opt-con > li, ul > li', box).filter((el) => CXP.text(el));
    }
    return nodes.map((el, i) => {
      const input = el.querySelector('input[type=radio],input[type=checkbox]');
      const numEl = el.querySelector('.ans-videoquiz-opt-num, .num_option, i, em');
      const numText = CXP.text(numEl);
      const m = numText.match(/^([A-Ha-h])/);
      const letter = (m ? m[1] : String.fromCharCode(65 + i)).toUpperCase();
      return { el, input, letter, text: CXP.text(el) };
    });
  };

  const clickOption = (opt) => {
    try {
      if (opt.input) {
        if (!opt.input.checked) {
          opt.input.click();
          opt.input.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } else {
        opt.el.click();
      }
    } catch (_) {}
  };

  const submitQuiz = (box) => {
    const byClass = CXP.pickVisible(
      ['.ans-videoquiz-submit', '.ans-videoquiz-btn', '.ans-videoquiz-opt-submit', '.ans-videoquiz-btncon'],
      box
    );
    if (byClass) { byClass.click(); return true; }

    const byText = CXP.qa('button, a, div, span, input[type=button]', box).filter(
      (el) => CXP.isVisible(el) && /^(确定|提交|确认|我知道了|继续学习)$/.test(CXP.text(el))
    );
    if (byText.length) { byText[0].click(); return true; }
    return false;
  };

  const pickByAnswer = (opts, answer, type) => {
    const raw = String(answer == null ? '' : answer).trim();
    if (!raw) return [];

    // 1) 纯选项字母
    const compact = raw.toUpperCase().replace(/[\s,，、;；]+/g, '');
    if (/^[A-H]{1,8}$/.test(compact)) {
      return compact.split('').map((ch) => opts.find((o) => o.letter === ch)).filter(Boolean);
    }

    // 2) 判断题语义
    const JUDGE_TRUE = ['对', '正确', '是', '√', 'T', 'TRUE', 'Y', 'YES'];
    const JUDGE_FALSE = ['错', '错误', '否', '×', 'X', 'F', 'FALSE', 'N', 'NO'];
    const up = raw.toUpperCase();
    if (type === '判断' || JUDGE_TRUE.indexOf(up) >= 0 || JUDGE_FALSE.indexOf(up) >= 0) {
      const wantTrue = JUDGE_TRUE.indexOf(up) >= 0 || /^(对|正确|是|√)$/.test(raw);
      const pool = wantTrue ? JUDGE_TRUE : JUDGE_FALSE;
      const hit = opts.find((o) => {
        const t = o.text.toUpperCase();
        return pool.some((w) => t.indexOf(w) >= 0);
      });
      if (hit) return [hit];
      // 兜底：第一个选项为“对”，第二个为“错”
      return opts.length ? [opts[wantTrue ? 0 : Math.min(1, opts.length - 1)]] : [];
    }

    // 3) 文本匹配
    const target = CXP.norm(raw);
    if (!target) return [];
    const exact = opts.find((o) => CXP.norm(o.text) === target);
    if (exact) return [exact];
    const loose = opts.find((o) => {
      const t = CXP.norm(o.text).replace(/^[a-h]/, '');
      return t && (t.indexOf(target) >= 0 || target.indexOf(t) >= 0);
    });
    return loose ? [loose] : [];
  };

  const answerQuiz = async (box) => {
    const titleEl = CXP.q('.ans-videoquiz-title, .ans-videoquiz-question, .videoquiz-title, h3, .title', box);
    const question = CXP.text(titleEl) || CXP.text(box).slice(0, 200);
    const opts = readQuizOptions(box);
    const isMulti = CXP.qa('input[type=checkbox]', box).length > 0;
    const type = isMulti ? '多选' : (/^[对错]|正确|错误/.test(opts.map((o) => o.text).join('')) && opts.length === 2 ? '判断' : '单选');

    CXP.log('视频弹窗题(' + type + ')：' + question.slice(0, 46) + (question.length > 46 ? '…' : ''));

    let answer = '';
    const packed = { question: question, kind: type, options: opts.map((o) => o.letter + '. ' + o.text) };

    const solved = await CXP.solver.solveSingle(packed);
    if (solved && solved.answer) {
      answer = solved.answer;
      CXP.log(solved.source + ' 命中：' + answer + (solved.score ? '（' + Math.round(solved.score * 100) + '%）' : ''));
    }

    if (!answer && CXP.cfg.video.guessOnMiss && opts.length) {
      const pick = opts[Math.floor(Math.random() * opts.length)];
      answer = pick.letter;
      V.missed++;
      CXP.log('题库未命中，盲猜 ' + answer, 'warn');
      await CXP.bank.markPending(question, opts.map((o) => o.letter + '. ' + o.text), type);
    }

    if (!answer) {
      CXP.log('无可用答案，跳过并继续播放（题目已记入待补清单）', 'warn');
      await CXP.bank.markPending(question, opts.map((o) => o.letter + '. ' + o.text), type);
      markSolved(box);
      const v0 = V.el;
      if (v0 && v0.paused) play(v0);
      return false;
    }

    const picked = pickByAnswer(opts, answer, type);
    picked.forEach(clickOption);
    await CXP.sleep(350);
    submitQuiz(box);
    markSolved(box);
    V.solved++;
    CXP.log('弹窗题已提交：' + (picked.map((o) => o.letter).join('') || answer));

    await CXP.sleep(1200);
    const v = V.el;
    if (v && v.paused) play(v);
    return true;
  };

  /* ---------------- 状态上报 / 完成切换 ---------------- */
  const report = (v) => {
    const now = Date.now();
    if (now - V.lastReport < 900) return;
    V.lastReport = now;
    const payload = {
      time: v.currentTime || 0,
      dur: v.duration || 0,
      rate: v.playbackRate || 1,
      paused: !!v.paused,
      muted: !!v.muted
    };
    CXP.status.video = payload;
    CXP.toTop({ type: 'status', key: 'video', value: payload });
  };

  /* 视频停在结尾时 tick 每 1.5s 都会进来，这里做节流而不是一次性锁死：
     失败后 nav 自己会重试，重试期间 request 幂等；等 nav 放弃后 60s 再来一轮。 */
  const onEnd = (v) => {
    if (!canNavigate(v)) {
      if (!V.skipNavLogged) {
        V.skipNavLogged = true;
        CXP.log('这个 <video> 不是任务点播放器或时长过短（' + CXP.fmt(v.duration) + '），不触发切章');
      }
      return;
    }

    const now = Date.now();
    if (now - (V.lastEndAt || 0) < 60000) return;
    V.lastEndAt = now;

    CXP.log('任务点视频播放完成（' + CXP.fmt(v.duration) + '），请求切换下一节');

    if (window.top === window) {
      if (CXP.nav) CXP.nav.goNext('video-ended');
    } else {
      CXP.toTop({ type: 'cmd', cmd: 'next', reason: 'video-ended' });
    }
  };

  const bind = (v) => {
    if (v.__cxpBound) return;
    v.__cxpBound = true;

    v.addEventListener('ratechange', () => {
      const rate = Number(CXP.cfg.video.speed) || 1;
      if (Math.abs(v.playbackRate - rate) > 0.01) {
        try { v.playbackRate = rate; } catch (_) {}
      }
    });

    v.addEventListener('ended', () => onEnd(v));

    v.addEventListener('pause', () => {
      if (!CXP.cfg.enabled) return;
      if (!CXP.cfg.video.autoPlay || !CXP.cfg.video.resumeOnPause) return;
      setTimeout(() => {
        if (!v.paused || v.ended) return;
        if (findQuizBox()) return;
        play(v);
      }, 900);
    });

    v.addEventListener('timeupdate', () => report(v));
    CXP.log('已接管 <video> 元素（' + (V.strong ? '任务点播放器' : '通用视频，不触发切章') +
      '，时长 ' + CXP.fmt(v.duration) + '）');
  };

  /* ---------------- 主循环 ---------------- */
  V.tick = async () => {
    if (!CXP.cfg || !CXP.cfg.enabled) return;

    // 课件投屏 / 屏幕共享窗口里的 <video> 不是任务点：不接管，也不触发切章
    if (isAuxFrame()) {
      if (!V.auxLogged) {
        V.auxLogged = true;
        CXP.log('跳过课件投屏窗口（' + location.host + '），这里的视频不参与任务点控制');
      }
      return;
    }

    if (V.busy) return;
    V.busy = true;

    try {
      const found = findVideo();
      if (!found) return;
      const v = found.el;

      if (v !== V.el) {
        V.el = v;
        V.strong = found.strong;
        V.lastEndAt = 0;
        V.skipKey = '';
        V.skipNavLogged = false;
        bind(v);
      } else {
        V.strong = found.strong;
      }
      apply(v);

      if (CXP.cfg.video.quizAuto) {
        const box = findQuizBox();
        if (box) { await answerQuiz(box); return; }
      }

      if (v.paused && !v.ended && CXP.cfg.video.autoPlay) { await play(v); return; }

      report(v);

      if (v.duration > 0 && (v.ended || v.currentTime >= v.duration - 0.6)) onEnd(v);
    } finally {
      V.busy = false;
    }
  };

  /* 供自检与排障使用 */
  V.isAuxFrame = isAuxFrame;
  V.canNavigate = canNavigate;
})();
