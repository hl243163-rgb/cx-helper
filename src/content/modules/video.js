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
    task: false,
    sawPlaying: false,
    skipKey: '',
    auxLogged: false,
    busy: false,
    pausedByUs: false,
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
  /* ---------------- 任务点视频判定 ---------------- */
  /* 任务点区域的特征：图标容器，或附近文案里的"任务点/观看时长/完成条件" */
  const TASK_MARKERS = '.ans-job-icon, .ans-attach-ct, .ans-job, [class*="taskpoint"], [class*="task-point"], [class*="jobIcon"]';
  const TASK_TEXT = /任务点|观看时长|完成条件/;

  const nearTaskMarker = (el) => {
    const markers = CXP.qa(TASK_MARKERS);
    for (let i = 0; i < markers.length; i++) {
      const box = markers[i].closest('.ans-attach-ct, .ans-job, li, section') || markers[i].parentElement;
      if (box && box.contains && box.contains(el)) return true;
    }

    let node = el.parentElement;
    for (let depth = 0; depth < 6 && node; depth++) {
      const text = CXP.text(node);
      if (text && text.length < 400 && TASK_TEXT.test(text)) return true;
      node = node.parentElement;
    }
    return false;
  };

  /** 整页有没有任务点线索：没有就退化为"第一个强匹配"，避免误伤旧版页面 */
  const documentHasTaskMarkers = () => {
    if (CXP.qa(TASK_MARKERS).length) return true;
    const body = CXP.text(document.body).slice(0, 4000);
    return TASK_TEXT.test(body);
  };

  const classify = (el, strong) => {
    if (!strong) return false;
    if (nearTaskMarker(el)) return true;
    // 页面根本没有任务点标记时保持旧行为
    return !documentHasTaskMarkers();
  };

  /** 在全部强匹配里挑一个"任务点视频" */
  const findTaskVideo = () => {
    for (let i = 0; i < STRONG_VIDEO_SELECTORS.length; i++) {
      const list = CXP.qa(STRONG_VIDEO_SELECTORS[i]).filter(Boolean);
      for (let j = 0; j < list.length; j++) {
        const v = list[j];
        if (!(v.readyState > 0 || v.currentSrc || v.src)) continue;
        if (classify(v, true)) return v;
      }
    }
    return null;
  };

  const firstStrong = () => {
    for (let i = 0; i < STRONG_VIDEO_SELECTORS.length; i++) {
      const list = CXP.qa(STRONG_VIDEO_SELECTORS[i]).filter(Boolean);
      if (!list.length) continue;
      return list.find((v) => v.readyState > 0 || v.currentSrc || v.src) || list[0];
    }
    return null;
  };

  const onlyTask = () => !(CXP.cfg.video && CXP.cfg.video.onlyTaskPoint === false);

  /**
   * @returns {{el: HTMLVideoElement, strong: boolean, task: boolean}|null}
   * 粘性：选定后只要还挂在 DOM 上就不换，避免页面里两个播放器来回抢；
   * 但若当前锁定的不是任务点视频、而页面里确实有任务点视频，则切过去。
   */
  const findVideo = () => {
    const current = V.el;

    if (current && current.isConnected) {
      if (!V.task && onlyTask()) {
        const better = findTaskVideo();
        if (better && better !== current) return { el: better, strong: true, task: true };
      }
      return { el: current, strong: V.strong, task: V.task };
    }

    if (onlyTask()) {
      const taskVideo = findTaskVideo();
      if (taskVideo) return { el: taskVideo, strong: true, task: true };
    }

    const strong = firstStrong();
    if (strong) return { el: strong, strong: true, task: classify(strong, true) };

    const loose = CXP.qa('video').filter((v) => v && (v.readyState > 0 || v.currentSrc || v.src));
    if (loose.length) return { el: loose[0], strong: false, task: false };

    const any = CXP.qa('video');
    return any.length ? { el: any[0], strong: false, task: false } : null;
  };

  /** 只有任务点视频、够长、非循环播放，才允许"播完切下一节" */
  const canNavigate = (v) => {
    if (!V.strong) return false;
    if (CXP.cfg.video && CXP.cfg.video.onlyTaskPoint !== false && !V.task) return false;
    // 关键：必须真的在这里播放过。避免"进入已完成的章节 → 视频停在结尾 → 立刻又跳下一节"的连锁
    if (!V.sawPlaying) return false;
    try { if (v.loop) return false; } catch (_) {}
    const minSeconds = Number((CXP.cfg.video && CXP.cfg.video.minTaskDurationSec) || 10);
    return (Number(v.duration) || 0) >= minSeconds;
  };

  /** 是否允许驱动播放（播放/倍速）。非任务点视频只做静音，不抢焦点 */
  const canDrive = () => {
    if (CXP.cfg.video && CXP.cfg.video.onlyTaskPoint === false) return true;
    return V.task === true;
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
      await v.play();
      if (!v.paused) return true;
    } catch (_) {}

    const btn = PLAY_SELECTORS.reduce((found, sel) => {
      if (found) return found;
      return CXP.qa(sel).find((el) => !CXP.inPanel(el) && CXP.isVisible(el)) || null;
    }, null);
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

    // 静音对所有视频都做：避免两个播放器同时出声
    if (cfg.muted && !v.muted) {
      try { v.muted = true; } catch (_) {}
    }

    // 倍速与跳片头只对任务点视频生效。
    // 页面上常有第二个播放器（PPT 课件/投屏），改它的速率会跟平台抢焦点。
    if (!canDrive()) return;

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

  const stripOptLetter = (t) => String(t || '').replace(/^\s*[A-Ha-h]\s*[、.．)）:：]?\s*/, '');
  const JUDGE_OPT_FALSE_RE = /不正确|不对|错误|错|否|×|\b(?:FALSE|WRONG|NO|F|X)\b/i;
  const JUDGE_OPT_TRUE_RE = /正确|对|是|√|\b(?:TRUE|RIGHT|YES|T)\b/i;

  const matchOptText = (opts, rawPart) => {
    const target = CXP.norm(rawPart);
    if (!target) return null;
    let hit = opts.find((o) => CXP.norm(stripOptLetter(o.text)) === target);
    if (!hit && target.length >= 2) {
      hit = opts.find((o) => {
        const t = CXP.norm(stripOptLetter(o.text));
        return t && t.length >= 2 && (t.indexOf(target) >= 0 || target.indexOf(t) >= 0);
      });
    }
    return hit || null;
  };

  const pickByAnswer = (opts, answer, type) => {
    const raw = String(answer == null ? '' : answer).trim();
    if (!raw || !opts || !opts.length) return [];

    // 1) 纯选项字母
    const compact = raw.toUpperCase().replace(/[\s,，、;；|｜]+/g, '');
    if (/^[A-H]{1,8}$/.test(compact)) {
      return compact.split('').map((ch) => opts.find((o) => o.letter === ch)).filter(Boolean);
    }

    // 2) 判断题语义
    const JUDGE_TRUE = ['对', '正确', '是', '√', 'T', 'TRUE', 'Y', 'YES', 'RIGHT'];
    const JUDGE_FALSE = ['错', '错误', '否', '×', 'X', 'F', 'FALSE', 'N', 'NO', 'WRONG'];
    const up = raw.toUpperCase();
    if (type === '判断' || JUDGE_TRUE.indexOf(up) >= 0 || JUDGE_FALSE.indexOf(up) >= 0) {
      const wantTrue = JUDGE_TRUE.indexOf(up) >= 0 || /^(对|正确|是|√)$/.test(raw);
      const hit = opts.find((o) => {
        const clean = stripOptLetter(o.text).trim();
        if (JUDGE_OPT_FALSE_RE.test(clean)) return !wantTrue;
        if (JUDGE_OPT_TRUE_RE.test(clean)) return wantTrue;
        return false;
      });
      if (hit) return [hit];
      // 兜底：第一个选项为“对”，第二个为“错”
      return opts.length ? [opts[wantTrue ? 0 : Math.min(1, opts.length - 1)]] : [];
    }

    // 3) 文本匹配（支持多选分隔文本）
    const fullTarget = CXP.norm(raw);
    if (!fullTarget) return [];
    const exact = opts.find((o) => CXP.norm(stripOptLetter(o.text)) === fullTarget);
    if (exact) return [exact];

    const parts = raw.split(/[|｜#＃、,，;；\n]+/).map((s) => s.trim()).filter(Boolean);
    if (parts.length > 1) {
      const matched = [];
      parts.forEach((part) => {
        const hit = matchOptText(opts, part);
        if (hit && matched.indexOf(hit) < 0) matched.push(hit);
      });
      if (matched.length) return matched;
    }

    const single = matchOptText(opts, raw);
    return single ? [single] : [];
  };

  const answerQuiz = async (box) => {
    const titleEl = CXP.q('.ans-videoquiz-title, .ans-videoquiz-question, .videoquiz-title, h3, .title', box);
    const question = CXP.text(titleEl) || CXP.text(box).slice(0, 200);
    const opts = readQuizOptions(box);
    const isMulti = CXP.qa('input[type=checkbox]', box).length > 0;
    const isJudge = !isMulti && opts.length === 2 &&
      opts.every((o) => /^(?:对|错|正确|错误|是|否|√|×|true|false)$/i.test(stripOptLetter(o.text).trim()));
    const type = isMulti ? '多选' : (isJudge ? '判断' : '单选');

    CXP.log('视频弹窗题(' + type + ')：' + question.slice(0, 46) + (question.length > 46 ? '…' : ''));

    let answer = '';
    const packed = {
      question: question,
      kind: type,
      course: CXP.courseName ? CXP.courseName() : '',
      options: opts.map((o) => o.letter + '. ' + o.text)
    };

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
    if (!picked.length) {
      CXP.log('弹窗题答案「' + answer + '」无法匹配任何选项，已跳过并记入待补', 'warn');
      await CXP.bank.markPending(question, opts.map((o) => o.letter + '. ' + o.text), type);
      markSolved(box);
      return false;
    }
    picked.forEach(clickOption);
    await CXP.sleep(350);
    submitQuiz(box);
    markSolved(box);
    V.solved++;
    CXP.log('弹窗题已提交：' + picked.map((o) => o.letter).join(''));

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
      if (CXP.nav) CXP.nav.goNext('video-ended', { task: true });
    } else {
      CXP.toTop({ type: 'cmd', cmd: 'next', reason: 'video-ended', task: true });
    }
  };

  const bind = (v) => {
    if (v.__cxpBound) return;
    v.__cxpBound = true;

    v.addEventListener('ratechange', () => {
      if (!CXP.cfg || !CXP.cfg.enabled) return;
      // 只对任务点视频强制倍速；否则会改到页面上的课件/投屏播放器
      if (!canDrive()) return;
      const rate = Number(CXP.cfg.video.speed) || 1;
      if (Math.abs(v.playbackRate - rate) > 0.01) {
        try { v.playbackRate = rate; } catch (_) {}
      }
    });

    v.addEventListener('playing', () => { V.sawPlaying = true; });
    v.addEventListener('ended', () => onEnd(v));

    v.addEventListener('pause', () => {
      if (!CXP.cfg.enabled) return;
      if (!canDrive()) return;
      if (!CXP.cfg.video.autoPlay || !CXP.cfg.video.resumeOnPause) return;
      setTimeout(() => {
        if (!v.paused || v.ended) return;
        if (findQuizBox()) return;
        play(v);
      }, 900);
    });

    v.addEventListener('timeupdate', () => report(v));
    CXP.log('已接管 <video>（' + (V.task ? '任务点视频' : '非任务点：只静音，不驱动播放/倍速') + '）');
    v.addEventListener('loadedmetadata', () => {
      CXP.log('视频时长 ' + CXP.fmt(v.duration) + ' · ' + (V.task ? '任务点' : '非任务点'));
    }, { once: true });
  };

  /* ---------------- 主循环 ---------------- */
  V.tick = async () => {
    if (!CXP.cfg || !CXP.cfg.enabled) return;
    if (CXP.cfg.paused) return;

    // 课件投屏 / 屏幕共享窗口里的 <video> 不是任务点：不接管，也不触发切章
    if (isAuxFrame()) {
      if (!V.auxLogged) {
        V.auxLogged = true;
        CXP.log('课件/文档窗口（' + location.host + '）：不接管其中的 <video>，PPT 翻页交给文档模块');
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
        V.task = found.task;
        V.lastEndAt = 0;
        V.skipKey = '';
        V.skipNavLogged = false;
        V.sawPlaying = false;
        bind(v);
      } else {
        V.strong = found.strong;
        V.task = found.task;
      }
      apply(v);

      if (!v.paused && !v.ended) V.sawPlaying = true;

      if (CXP.cfg.video.quizAuto) {
        const box = findQuizBox();
        if (box) { await answerQuiz(box); return; }
      }

      if (v.paused && !v.ended && CXP.cfg.video.autoPlay && canDrive()) { await play(v); return; }

      report(v);

      if (v.duration > 0 && (v.ended || v.currentTime >= v.duration - 0.6)) onEnd(v);
    } finally {
      V.busy = false;
    }
  };

  /* ---------------- 暂停 / 恢复（悬浮窗暂停键广播到所有 frame） ---------------- */
  const currentVideo = () => {
    if (V.el) return V.el;
    try {
      const found = findVideo();
      return found ? found.el : null;
    } catch (_) {
      return null;
    }
  };

  V.pauseAll = () => {
    const v = currentVideo();
    if (!v) return false;
    if (!v.paused && !v.ended) {
      V.pausedByUs = true;
      try { v.pause(); } catch (_) {}
    }
    return true;
  };

  V.resumeAll = () => {
    const v = currentVideo();
    if (!v) return false;
    if (V.pausedByUs && v.paused && !v.ended) {
      V.pausedByUs = false;
      try {
        const p = v.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) {}
    }
    return true;
  };

  /* 供自检与排障使用 */
  V.isAuxFrame = isAuxFrame;
  V.canNavigate = canNavigate;
  V.pickByAnswer = pickByAnswer;
})();
