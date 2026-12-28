#!/usr/bin/env node
/**
 * CX Helper 自检：在不启动浏览器的前提下，用最小 DOM 垫片加载全部 content script，
 * 验证 1) 各模块加载期不抛异常；2) 文本归一化 / 相似度 / 题库匹配 逻辑正确。
 * 用法：node tools/selftest.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));

/* ---------------- 最小 DOM 垫片 ---------------- */
const noop = () => {};

const makeEl = (tag = 'div') => {
  const el = {
    tagName: String(tag).toUpperCase(),
    style: {},
    dataset: {},
    children: [],
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    appendChild(c) { this.children.push(c); return c; },
    removeChild() {},
    addEventListener: noop,
    removeEventListener: noop,
    querySelector: () => makeEl(),
    querySelectorAll: () => [],
    getAttribute: () => null,
    setAttribute: noop,
    getClientRects: () => [{ width: 1, height: 1 }],
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 200 }),
    closest: () => null,
    contains: () => false,
    focus: noop,
    blur: noop,
    click: noop,
    scrollIntoView: noop,
    dispatchEvent: noop,
    isConnected: true,
    offsetWidth: 300,
    offsetHeight: 200,
    innerHTML: '',
    textContent: '',
    innerText: ''
  };
  return el;
};

const store = new Map();
const localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k)
};

const document = {
  documentElement: makeEl('html'),
  head: makeEl('head'),
  body: makeEl('body'),
  title: '',
  scrollingElement: makeEl('html'),
  createElement: (t) => makeEl(t),
  getElementById: () => null,
  querySelector: () => makeEl(),
  querySelectorAll: () => [],
  addEventListener: noop,
  removeEventListener: noop
};

const sandbox = {
  console: { log: noop, info: noop, warn: noop, error: noop },
  document,
  localStorage,
  location: { href: 'https://mooc1.chaoxing.com/mycourse/studentstudy?chapterId=1', pathname: '/mycourse/studentstudy', host: 'mooc1.chaoxing.com' },
  navigator: { userAgent: 'node-selftest' },
  getComputedStyle: () => ({ visibility: 'visible', display: 'block', opacity: '1' }),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (t) => clearTimeout(t),
  requestAnimationFrame: (fn) => setTimeout(() => fn(Date.now()), 16),
  cancelAnimationFrame: (t) => clearTimeout(t),
  setInterval: () => 0,
  clearInterval: noop,
  innerWidth: 1280,
  innerHeight: 800,
  addEventListener: noop,
  postMessage: noop,
  URL,
  JSON,
  Math,
  Date,
  Event: class Event { constructor(t) { this.type = t; } },
  MouseEvent: class MouseEvent { constructor(t) { this.type = t; } },
  Promise,
  Map,
  Set,
  Array,
  Object,
  String,
  Number,
  RegExp
};
sandbox.window = sandbox;
sandbox.self = sandbox;
sandbox.top = sandbox;
sandbox.globalThis = sandbox;

const ctx = vm.createContext(sandbox);

/* ---------------- 加载全部模块 ---------------- */
const files = manifest.content_scripts[0].js;
let failed = 0;
for (const f of files) {
  const code = fs.readFileSync(path.join(ROOT, f), 'utf8');
  try {
    vm.runInContext(code, ctx, { filename: f });
    console.log('LOAD  ok   ' + f);
  } catch (e) {
    failed++;
    console.log('LOAD  FAIL ' + f + ' → ' + e.message);
  }
}

const CXP = sandbox.CXP;
if (!CXP) {
  console.log('\nFATAL: window.CXP 未创建');
  process.exit(1);
}

/* 等 boot.js 的异步初始化跑完（它会 loadCfg + bank.load），否则后续断言会被覆盖 */
await new Promise((resolve) => setTimeout(resolve, 60));
console.log('boot 初始化完成，开始断言\n');

/* ---------------- 断言 ---------------- */
const results = [];
const check = (name, actual, expect) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expect);
  results.push({ name, ok, actual, expect });
  if (!ok) console.log('FAIL  ' + name + '\n      actual=' + JSON.stringify(actual) + '\n      expect=' + JSON.stringify(expect));
  else console.log('ok    ' + name);
};

check('norm 去题号/全角/标点',
  CXP.norm('1、[单选题] JavaScript 中声明常量的关键字是（ ）'),
  CXP.norm('[单选题] javascript中声明常量的关键字是'));

check('cleanTitle 去题号与题型标签',
  CXP.cleanTitle('12、【多选题】以下哪些属于 HTTP 方法？'),
  '以下哪些属于 HTTP 方法？');

check('similar 同题不同空格',
  CXP.similar(CXP.norm('OSI 参考模型共有几层'), CXP.norm('OSI参考模型 共有几层')),
  1);

const s1 = CXP.similar(CXP.norm('OSI 参考模型共有几层'), CXP.norm('TCP 三次握手的目的'));
check('similar 不同题低分', s1 < 0.5, true);

check('bank.find 精确命中', (() => {
  CXP.bank.items = [{ q: 'OSI 参考模型共有几层', answer: 'C', type: '单选' }];
  CXP.bank.stats = { hit: 0, miss: 0, ai: 0 };
  CXP.cfg = { fuzzyThreshold: 0.82 };
  const r = CXP.bank.find('1、OSI参考模型共有几层（ ）');
  return r ? r.answer : null;
})(), 'C');

check('bank.find 模糊命中', (() => {
  CXP.bank.items = [{ q: '以下哪个不是面向对象的基本特征：封装、继承、多态、编译', answer: 'D', type: '单选' }];
  const r = CXP.bank.find('以下哪个不是面向对象的基本特征 封装 继承 多态 编译');
  return r ? r.answer : null;
})(), 'D');

check('bank.find 无关题目不误命中', (() => {
  CXP.bank.items = [{ q: 'OSI 参考模型共有几层', answer: 'C', type: '单选' }];
  return CXP.bank.find('简述 TCP 三次握手的过程');
})(), null);

check('parsePlain 文本题库解析', (() => {
  const txt = '题目：HTTP 默认端口是多少\n答案：80\n类型：填空\n\n题目：二进制的基数是\n答案：B';
  return CXP.bank.parsePlain(txt).map((i) => i.q + '=' + i.answer);
})(), ['HTTP 默认端口是多少=80', '二进制的基数是=B']);

check('pageKind 识别学习页', CXP.pageKind(), 'study');

/* ---------------- 种子题库 ---------------- */
const seed = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/bank.seed.json'), 'utf8'));

check('种子题库 ≥100 条', seed.items.length >= 100, true);
check('种子题库无重复', new Set(seed.items.map((i) => CXP.norm(i.q))).size === seed.items.length, true);
check('种子题库字段完整', seed.items.every((i) => i.q && i.answer && i.type), true);
check('种子题库题型合法',
  seed.items.every((i) => ['单选', '多选', '判断', '填空'].indexOf(i.type) >= 0), true);

/* ---------------- solver 三通道优先级 ---------------- */
CXP.bank.items = seed.items.map((i) => Object.assign({}, i));
CXP.cfg = { fuzzyThreshold: 0.82, tiku: { enabled: false }, ai: { enabled: false, batchSize: 6 } };

const r1 = await CXP.solver.solveOne({ question: 'HTTP 协议默认使用的端口号是', kind: '填空' });
check('solver 走本地题库', r1 && r1.source, '本地题库');
check('solver 取到正确值', r1 && String(r1.answer), '80');

const r2 = await CXP.solver.solveOne({ question: '完全不相干的题目 XYZABC 12345', kind: '单选' });
check('solver 未命中返回 null', r2, null);

const r3 = await CXP.solver.solveOne({ question: '12、HTTP协议默认使用的端口号是（  ）', kind: '填空' });
check('solver 容错题号与空格', r3 && String(r3.answer), '80');

check('solver 统计记录本地命中', CXP.solver.stats.bank >= 1, true);
check('solver 同题复用缓存', CXP.solver.stats.bank === 1, true);

/* ---------------- 课程分库 ---------------- */
CXP.bank.items = [
  { q: 'TCP 三次握手的第二步服务器返回什么标志位', answer: 'A', type: '单选', course: '计算机网络' },
  { q: '数据库事务隔离级别中可重复读解决了什么问题', answer: 'B', type: '单选', course: '数据库原理' },
  { q: '公共题目：十六进制的基数是', answer: 'C', type: '单选', course: '' }
];
CXP.bank.disabled = [];

check('课程分组数 = 3', CXP.bank.courses().length, 3);
check('activeCount 初始 = 3', CXP.bank.activeCount(), 3);

await CXP.bank.setCourseEnabled('数据库原理', false);
check('停用课程后不匹配', CXP.bank.find('数据库事务隔离级别中可重复读解决了什么问题'), null);
check('其他课程不受影响', (CXP.bank.find('TCP 三次握手的第二步服务器返回什么标志位') || {}).answer, 'A');
check('未分类恒可用', (CXP.bank.find('公共题目：十六进制的基数是') || {}).answer, 'C');
check('activeCount 随停用下降', CXP.bank.activeCount(), 2);

await CXP.bank.setCourseEnabled('数据库原理', true);
check('重新启用后命中', (CXP.bank.find('数据库事务隔离级别中可重复读解决了什么问题') || {}).answer, 'B');
check('按课程导出只含该课', JSON.parse(CXP.bank.exportJson('数据库原理')).items.length, 1);

CXP.bank.items.push({ q: '本课程同名题目内容', answer: 'X', type: '单选', course: '计算机网络' });
CXP.bank.items.push({ q: '本课程同名题目内容', answer: 'Y', type: '单选', course: '数据库原理' });
check('优先取当前课程答案', (CXP.bank.find('本课程同名题目内容', '数据库原理') || {}).answer, 'Y');
check('不指定课程时命中任意一条',
  ['X', 'Y'].indexOf((CXP.bank.find('本课程同名题目内容') || {}).answer) >= 0, true);

/* ---------------- 考试页判定 ---------------- */
const sLoc = sandbox.location;
sLoc.href = 'https://mooc1.chaoxing.com/exam/test?courseId=1';
check('exam 页面识别', CXP.quiz.isExam(), true);
sLoc.href = 'https://mooc1.chaoxing.com/work/doHomeWorkNew?workId=1';
check('作业页不误判为考试', CXP.quiz.isExam(), false);
sLoc.href = 'https://mooc1.chaoxing.com/mycourse/studentstudy?chapterId=1';

/* ---------------- 题库冲突（版本 diff） ---------------- */
CXP.bank.conflicts = [];
const rAdd = await CXP.bank.record('冲突测试题：HTTP 端口是多少', '80', '填空', '计算机网络', { source: 'test' });
check('record 新增返回 added', rAdd, 'added');

const rSame = await CXP.bank.record('冲突测试题：HTTP 端口是多少', '80', '填空');
check('相同答案不算冲突', rSame, 'same');

const rConf = await CXP.bank.record('冲突测试题：HTTP 端口是多少', '8080', '填空');
check('不同答案记为冲突', rConf, 'conflict');
check('冲突进入清单', CXP.bank.conflicts.length, 1);
check('旧答案未被静默覆盖', (CXP.bank.find('冲突测试题：HTTP 端口是多少') || {}).answer, '80');

await CXP.bank.resolveConflict(0, true);
check('采用新答案后题库更新', (CXP.bank.find('冲突测试题：HTTP 端口是多少') || {}).answer, '8080');
check('冲突清单清空', CXP.bank.conflicts.length, 0);

const rForce = await CXP.bank.record('冲突测试题：HTTP 端口是多少', '443', '填空', '', { force: true, source: 'collect' });
check('force 直接覆盖（采集器权威）', rForce, 'updated');
check('force 后答案已变', (CXP.bank.find('冲突测试题：HTTP 端口是多少') || {}).answer, '443');

await CXP.bank.import(JSON.stringify({ course: '测试课', items: [{ q: '冲突测试题：HTTP 端口是多少', answer: '22' }] }));
check('导入冲突保留旧答案', (CXP.bank.find('冲突测试题：HTTP 端口是多少') || {}).answer, '443');
check('导入冲突进入清单', CXP.bank.conflicts.length, 1);

await CXP.bank.import(JSON.stringify({ items: [{ q: '冲突测试题：HTTP 端口是多少', answer: '22' }] }), { preferNew: true });
check('preferNew 覆盖旧答案', (CXP.bank.find('冲突测试题：HTTP 端口是多少') || {}).answer, '22');

/* ---------------- 采集待办 ---------------- */
await CXP.collector.todo.load();
await CXP.collector.todo.clear();

const t1 = await CXP.collector.todo.add('https://mooc1.chaoxing.com/work/doHomeWorkNew?workId=111', { title: '作业一', course: '计算机网络' });
const t2 = await CXP.collector.todo.add('https://mooc1.chaoxing.com/work/doHomeWorkNew?workId=111', { title: '作业一' });
check('待办首次写入', t1, true);
check('同页重复写入被去重', t2, false);
check('待办条数 = 1', CXP.collector.todo.list.length, 1);

await CXP.collector.todo.add('https://mooc1.chaoxing.com/work/doHomeWorkNew?workId=222&from=list', { title: 'A' });
await CXP.collector.todo.add('https://mooc1.chaoxing.com/work/doHomeWorkNew?workId=222&x=2', { title: 'B' });
check('按 workId 去重（query 不同仍算同页）', CXP.collector.todo.list.length, 2);

await CXP.collector.todo.remove('https://mooc1.chaoxing.com/work/doHomeWorkNew?workId=111&other=1');
check('采集成功移出待办', CXP.collector.todo.list.length, 1);

await CXP.collector.todo.clear();
check('清空待办', CXP.collector.todo.list.length, 0);

/* ---------------- 选项映射（v1.4.1 修复：无字母皮肤 + 文本兜底） ---------------- */
const OPTS = [
  { letter: 'A', text: 'A. 油液粘度不适应' },
  { letter: 'B', text: 'B. 油温过高' },
  { letter: 'C', text: 'C. 油液污染' },
  { letter: 'D', text: 'D. 系统漏油' }
];

check('mapAnswer 按字母命中 D', CXP.quiz.mapAnswer(OPTS, 'D', '单选').map((o) => o.letter), ['D']);
check('mapAnswer 按选项文本命中', CXP.quiz.mapAnswer(OPTS, '油温过高', '单选').map((o) => o.letter), ['B']);
check('mapAnswer 多选 AB', CXP.quiz.mapAnswer(OPTS, 'AB', '多选').map((o) => o.letter), ['A', 'B']);

const FLAT = OPTS.map((o, i) => ({ letter: 'A', text: 'A. ' + ['油液粘度不适应', '油温过高', '油液污染', '系统漏油'][i] }));
check('mapAnswer 皮肤无字母时按位置兜底',
  CXP.quiz.mapAnswer(FLAT, 'D', '单选').map((o) => o.text), ['A. 系统漏油']);

check('mapAnswer 判断题按语义',
  CXP.quiz.mapAnswer([{ letter: 'A', text: 'A、正确' }, { letter: 'B', text: 'B、错误' }], '错', '判断').map((o) => o.letter), ['B']);

check('mapAnswer 选项为空时返回空', CXP.quiz.mapAnswer([], 'A', '单选'), []);

/* ---------------- v1.4.2：导航重试状态机 + 提交策略 ---------------- */
const DEF = sandbox.CX_DEFAULTS;
check('nav.maxRetries 默认 4', DEF.nav.maxRetries, 4);
check('nav.retryDelayMs 默认 5000', DEF.nav.retryDelayMs, 5000);
check('quiz.submitWaitSeconds 默认 20', DEF.quiz.submitWaitSeconds, 20);

CXP.cfg = Object.assign({}, CXP.cfg, {
  enabled: true,
  nav: Object.assign({}, CXP.cfg.nav, { autoNext: true, maxRetries: 4, retryDelayMs: 5000, maxPerHour: 60 })
});
CXP.nav.clear();

const req1 = CXP.nav.request('单元测试');
const req2 = CXP.nav.request('重复登记');
check('nav 首次登记成功', req1, true);
check('nav 重复登记被拒（幂等，不会叠加）', req2, false);

const navState = CXP.nav.state();
check('nav 状态带重试上限', navState && navState.max, 4);
check('nav 状态初始尝试次数为 0', navState && navState.attempts, 0);

CXP.nav.clear();
check('nav 清空后无待处理', CXP.nav.state(), null);

CXP.cfg.enabled = false;
check('总开关关闭时拒绝登记', CXP.nav.request('关闭状态'), false);
CXP.cfg.enabled = true;

CXP.cfg.nav.autoNext = false;
check('自动下一节关闭时拒绝登记', CXP.nav.request('开关关闭'), false);
CXP.cfg.nav.autoNext = true;

/* 作答状态以 DOM 为准：桩环境没有题目，应返回空进度而不是报错 */
const progress = CXP.quiz.progress();
check('quiz.progress 无题时 total=0', progress.total, 0);
check('quiz.progress 无题时未答为空', progress.unanswered.length, 0);

/* 没有提交按钮时不能假装成功 */
const submitResult = await CXP.quiz.submit();
check('无提交按钮时 submit 返回 false', submitResult, false);
check('submit 未把页面误判为已提交', CXP.quiz.submitted, false);

/* ---------------- v1.4.3：扩展上下文健康度 ---------------- */
check('非扩展环境 hasExt 为 false', CXP.hasExt, false);
check('非扩展环境 ensureFresh 不误报失效', CXP.ensureFresh().stale, false);
check('非扩展环境 settingsUrl 为空', CXP.settingsUrl(), '');
check('markStale 记录原因', (() => {
  CXP.health = { stale: false, reason: '' };
  CXP.markStale('Extension context invalidated');
  const r = CXP.health.stale && /invalidated/.test(CXP.health.reason);
  CXP.health = { stale: false, reason: '' };
  return r;
})(), true);
check('markStale 只记第一次（不刷屏）', (() => {
  CXP.health = { stale: false, reason: '' };
  CXP.markStale('第一次');
  CXP.markStale('第二次');
  const r = CXP.health.reason === '第一次';
  CXP.health = { stale: false, reason: '' };
  return r;
})(), true);
check('settingsUrl 在无 extId 时不抛异常', typeof CXP.settingsUrl(), 'string');

/* ---------------- v1.4.4：不接管课件投屏窗口 + 切章门禁 ---------------- */
const setLocation = (host, pathname) => {
  sandbox.location.host = host;
  sandbox.location.pathname = pathname;
};

setLocation('pan-yz.chaoxing.com', '/m-screen/v2/file_9543e1');
check('课件投屏子域被识别为辅助窗口', CXP.video.isAuxFrame(), true);

setLocation('mooc1.chaoxing.com', '/m-screen/v2/file_9543e1');
check('路径含 m-screen 也识别为辅助窗口', CXP.video.isAuxFrame(), true);

setLocation('mooc1.chaoxing.com', '/mycourse/studentstudy');
check('正常章节学习页不算辅助窗口', CXP.video.isAuxFrame(), false);

setLocation('mooc1.chaoxing.com', '/mycourse/studentstudy');

CXP.video.strong = false;
CXP.video.task = false;
CXP.video.sawPlaying = false;
CXP.cfg.video = { minTaskDurationSec: 10, onlyTaskPoint: true };

check('通用视频不允许触发切章', CXP.video.canNavigate({ duration: 600, loop: false }), false);

CXP.video.strong = true;
check('非任务点视频即使强匹配也不切章', CXP.video.canNavigate({ duration: 600, loop: false }), false);

CXP.video.task = true;
check('没真正播放过就不切章（防进入已完成章节连锁跳）',
  CXP.video.canNavigate({ duration: 600, loop: false }), false);

CXP.video.sawPlaying = true;
check('任务点视频播完允许切章', CXP.video.canNavigate({ duration: 600, loop: false }), true);
check('循环播放的视频不切章', CXP.video.canNavigate({ duration: 600, loop: true }), false);
check('短于阈值的视频不切章', CXP.video.canNavigate({ duration: 5, loop: false }), false);

CXP.video.strong = false;
CXP.video.task = false;
CXP.video.sawPlaying = false;

check('video.minTaskDurationSec 默认 10', sandbox.CX_DEFAULTS.video.minTaskDurationSec, 10);
check('video.onlyTaskPoint 默认开启', sandbox.CX_DEFAULTS.video.onlyTaskPoint, true);

/* 非章节学习页上的自动切章请求应被拒绝 */
CXP.nav.clear();
CXP.cfg.enabled = true;
CXP.cfg.nav.autoNext = true;
sandbox.location.href = 'https://mooc1.chaoxing.com/exam/test?x=1';
check('考试页忽略 video-ended 自动切章', CXP.nav.request('video-ended'), false);
sandbox.location.href = 'https://mooc1.chaoxing.com/mycourse/studentstudy?chapterId=1';
check('章节学习页接受切章请求', CXP.nav.request('video-ended'), true);
CXP.nav.clear();

/* ---------------- v1.4.7：填空写入 ---------------- */
const makeBlankRoot = (makeInput) => ({
  parentElement: null,
  querySelectorAll: (sel) => (String(sel).indexOf('input') >= 0 ? [makeInput()] : [])
});

const makeInput = (extra) => Object.assign({
  tagName: 'INPUT',
  type: 'text',
  value: '',
  disabled: false,
  isContentEditable: false,
  isConnected: true,
  getClientRects: () => [{ width: 100, height: 20 }],
  focus() {},
  blur() {},
  dispatchEvent() { return true; }
}, extra || {});

check('没有输入框时 blanksOf 返回空', CXP.quiz.blanksOf(null).length, 0);
check('找不到输入框时 fillBlanks 返回 false', CXP.quiz.fillBlanksOf(null, '答案'), false);

const textInput = makeInput();
check('普通 input 能写入', CXP.quiz.fillBlanksOf(makeBlankRoot(() => textInput), '甲'), true);
check('写入后 value 正确', textInput.value, '甲');

const editable = makeInput({ tagName: 'DIV', type: undefined, isContentEditable: true, textContent: '' });
check('contenteditable 也能写入', CXP.quiz.fillBlanksOf(makeBlankRoot(() => editable), '乙'), true);
check('contenteditable 写入内容正确', editable.textContent, '乙');

const hiddenInput = makeInput({ type: 'hidden' });
check('hidden input 不被当成填空框', CXP.quiz.blanksOf(makeBlankRoot(() => hiddenInput)).length, 0);

const radioInput = makeInput({ type: 'radio' });
check('radio 不被当成填空框', CXP.quiz.blanksOf(makeBlankRoot(() => radioInput)).length, 0);

/* 受控组件：元素自身 value 赋值会抛错，只有原型上的原生 setter 能写进去 */
Object.defineProperty(sandbox, 'HTMLInputElement', {
  value: { prototype: {} },
  writable: true,
  configurable: true
});
Object.defineProperty(sandbox.HTMLInputElement.prototype, 'value', {
  configurable: true,
  get() { return this.__native || ''; },
  set(v) { this.__native = v; }
});

const controlled = makeInput();
Object.defineProperty(controlled, 'value', {
  configurable: true,
  get() { return controlled.__own || ''; },
  set() { throw new Error('framework blocked'); }
});
check('受控组件：原生 setter 能绕过拦截写入',
  CXP.quiz.fillBlanksOf(makeBlankRoot(() => controlled), '丙'), true);
check('受控组件写入后回读到值', controlled.__native, '丙');

/* ---------------- v1.4.9：本地题库总开关 ---------------- */
const QUESTION_X = '液压泵的排量是指什么';
CXP.cfg.fuzzyThreshold = 0.82;
CXP.cfg.tiku = { enabled: false };
CXP.bank.items = [{ q: QUESTION_X, answer: 'A', course: '', type: '单选' }];

CXP.cfg.bank = { enabled: false };
check('关掉本地题库后不参与匹配',
  await CXP.solver.solveOne({ question: QUESTION_X, course: '' }), null);

CXP.cfg.bank = { enabled: true };
const bankHit = await CXP.solver.solveOne({ question: QUESTION_X, course: '' });
check('打开本地题库后能命中', bankHit && bankHit.source, '本地题库');

check('bank.enabled 默认开启', sandbox.CX_DEFAULTS.bank.enabled, true);

/* ---------------- v1.5.0：文档/PPT 自动刷 + 任务点完成即切章 ---------------- */
check('reader.scan 返回诊断行', Array.isArray(CXP.reader.scan()), true);
check('reader.scan 含 iframe 行',
  CXP.reader.scan().some((l) => l.indexOf('iframe') >= 0), true);
check('reader.scan 含可滚容器行',
  CXP.reader.scan().some((l) => l.indexOf('可滚容器') >= 0), true);

check('reader.autoScroll 默认开启', sandbox.CX_DEFAULTS.reader.autoScroll, true);
check('reader.scrollStep 提高到 240', sandbox.CX_DEFAULTS.reader.scrollStep, 240);

/* 任务点完成判定：无任务点块时看页面文案 */
CXP.cfg.nav = { autoNext: true, delayMs: 6000, maxPerHour: 60, maxRetries: 4, retryDelayMs: 5000 };
check('没有「任务点已完成」时不判完成', CXP.nav.allTasksDone(), false);

/* 文档查看器 frame 识别：pan-yz / m-screen 必须被认出来，
   否则 PPT 翻页模块会在那个 frame 里直接退出 */
setLocation('pan-yz.chaoxing.com', '/m-screen/v2/file_03f8aab8822d');
check('pan-yz 文档帧被识别', CXP.reader.isDocFrame(), true);

setLocation('mooc1.chaoxing.com', '/m-screen/v2/file_03f8aab8822d');
check('路径含 m-screen 也识别为文档帧', CXP.reader.isDocFrame(), true);

setLocation('mooc1.chaoxing.com', '/mycourse/studentstudy');
check('普通章节页不是文档帧', CXP.reader.isDocFrame(), false);

/* ---------------- 回归：题库缓存与跨页面同步 ---------------- */
const cachedQuestion = '同题在不同课程使用不同答案';
CXP.bank.items = [
  { q: cachedQuestion, answer: 'A', course: '课程甲' },
  { q: cachedQuestion, answer: 'B', course: '课程乙' }
];
CXP.bank.disabled = [];
const solveIn = (course) => CXP.solver.solveOne({ question: cachedQuestion, course });
check('课程甲首次缓存自己的答案', (await solveIn('课程甲'))?.answer, 'A');
check('换课后不会复用其他课程的答案', (await solveIn('课程乙'))?.answer, 'B');
CXP.cfg.bank.enabled = false;
check('题库关闭后不复用历史命中', await solveIn('课程甲'), null);
CXP.cfg.bank.enabled = true;
await CXP.bank.setCourseEnabled('课程甲', false);
check('停用课程后缓存让位给仍启用的题库', (await solveIn('课程甲'))?.answer, 'B');
CXP.bank.items[1].answer = 'C';
await CXP.bank.persist();
check('改正题库后读到最新答案', (await solveIn('课程甲'))?.answer, 'C');

CXP.bank.applyStorageChanges({ cx_bank_off: { newValue: [] } });
CXP.bank.applyStorageChanges({ cx_bank_off: { newValue: ['课程甲', '课程乙'] } });
check('连续两次设置更新均立即生效', await solveIn('课程甲'), null);
CXP.bank.applyStorageChanges({ cx_bank_off: { newValue: [] } });
CXP.bank.applyStorageChanges({ cx_bank: { newValue: { items: [null, { q: cachedQuestion, answer: 'D', course: '课程甲' }] } } });
check('收到题库变更时更新最新答案', (await solveIn('课程甲'))?.answer, 'D');
CXP.bank.applyStorageChanges({ cx_bank: {} });
check('存储中的题库被删除后清除内存中的题库', await solveIn('课程甲'), null);

const longPrefix = '具有相同前缀的题干'.repeat(18);
const questions = ['询问条件一', '询问条件二'].map((ending, i) => ({ q: longPrefix + ending, answer: String(i + 1) }));
CXP.bank.applyStorageChanges({ cx_bank: { newValue: { items: questions } } });
const answers = await Promise.all(questions.map(({ q }) => CXP.solver.solveOne({ question: q })));
check('长题干后缀不同不会命中同一个缓存条目', answers.map((r) => r?.answer), ['1', '2']);

/* ---------------- 回归：文档查看器滚动与翻页节流 ---------------- */
const realQueryAll = document.querySelectorAll;
const realReadStyle = sandbox.getComputedStyle;
const realDispatchEvent = document.dispatchEvent;
const realNow = Date.now;
const keys = [];
let clicks = 0;
let unrelatedClicks = 0;
const nextPage = Object.assign(makeEl('button'), { innerText: '下一页', click: () => { clicks++; } });
const nextChapter = Object.assign(makeEl('button'), { innerText: '下一节', click: () => { unrelatedClicks++; } });
const wrapper = makeEl();
const oldBodyQueryAll = document.body.querySelectorAll;
let hasPagingButton = true;
let now = realNow();
try {
  sandbox.KeyboardEvent = class KeyboardEvent {
    constructor(type, opts) { this.type = type; this.key = opts.key; }
  };
  document.dispatchEvent = (event) => { if (event.type === 'keydown') keys.push(event.key); };
  document.body.querySelectorAll = (selector) => selector.startsWith('a,')
    ? [nextChapter, ...(hasPagingButton ? [nextPage] : [])] : [];
  document.querySelectorAll = (selector) => selector === 'iframe' ? [] : [wrapper];
  wrapper.parentElement = document.body;
  wrapper.clientHeight = 100;
  wrapper.scrollHeight = 400;
  wrapper.scrollTop = 0;
  sandbox.getComputedStyle = (el) => ({ ...realReadStyle(el), overflowY: el === wrapper ? 'auto' : 'visible' });
  Date.now = () => now;
  CXP.cfg.reader = { autoScroll: true, scrollStep: 240 };
  setLocation('pan-yz.chaoxing.com', '/m-screen/v2/file_fixture');
  CXP.reader.tick();
  check('滚动候选包含匹配到的容器本身', wrapper.scrollTop, 240);
  check('滚动尚未完成时不点击翻页', clicks, 0);
  wrapper.scrollTop = 300;
  CXP.reader.tick();
  check('首次发现下一页立即点击', clicks, 1);
  check('翻页候选不包括下一节', unrelatedClicks, 0);
  CXP.reader.tick();
  check('翻页按钮在冷却期间不会重复点击', clicks, 1);
  check('有可用按钮时不发送翻页键', keys.length, 0);
  now += 2500;
  CXP.reader.tick();
  check('冷却到期允许再次翻页', clicks, 2);
  hasPagingButton = false;
  now += 4000;
  CXP.reader.tick();
  check('无按钮时首次只发送一种翻页键', keys.length, 1);
  CXP.reader.tick();
  check('翻页键受冷却限制', keys.length, 1);
} finally {
  Date.now = realNow;
  document.querySelectorAll = realQueryAll;
  document.body.querySelectorAll = oldBodyQueryAll;
  document.dispatchEvent = realDispatchEvent;
  sandbox.getComputedStyle = realReadStyle;
  setLocation('mooc1.chaoxing.com', '/mycourse/studentstudy');
}

/* ---------------- v1.5.3 回归：全模块关键 Bug 修复验证 ---------------- */
/* 1) 顶层窗口 toTop 不再丢弃 status（修复考试复核/视频/批量采集面板不显示） */
CXP.panel.remote = { video: null, exam: null, batch: null };
CXP.toTop({ type: 'status', key: 'exam', value: { total: 5, answered: 3, pending: [{ i: 4, title: 'T4' }] } });
check('顶层 toTop 同步 exam 状态到 panel.remote', CXP.panel.remote.exam && CXP.panel.remote.exam.total, 5);
check('顶层 toTop 同步 status 缓存', CXP.status.exam && CXP.status.exam.answered, 3);

/* 2) mooc2 题型分值标签 (单选题, 5.0分) 清理与归一化 */
check('cleanTitle 去除 mooc2 括号题型分值',
  CXP.cleanTitle('1. (单选题, 5.0分) HTTP 协议默认使用的端口号是'),
  'HTTP 协议默认使用的端口号是');
check('cleanTitle 保留题干中的正常括号内容',
  CXP.cleanTitle('2. （填空题，2分）关于 (TCP/IP) 的描述'),
  '关于 (TCP/IP) 的描述');
check('norm 归一化 mooc2 题型分值后可精确命中种子题库',
  CXP.norm('3. (填空题, 5.0分) HTTP 协议默认使用的端口号是'),
  CXP.norm('HTTP 协议默认使用的端口号是'));

/* 3) 多选题文本拆分（种子题库真实格式）与判断题精确匹配 */
const MULTI_OPTS = [
  { letter: 'A', text: 'A. HTTP' },
  { letter: 'B', text: 'B. FTP' },
  { letter: 'C', text: 'C. SMTP' },
  { letter: 'D', text: 'D. IP' }
];
check('quiz.mapAnswer 多选文本拆分命中全部选项',
  CXP.quiz.mapAnswer(MULTI_OPTS, 'HTTP、FTP、SMTP', '多选').map((o) => o.letter),
  ['A', 'B', 'C']);
check('video.pickByAnswer 多选文本拆分命中全部选项',
  CXP.video.pickByAnswer(MULTI_OPTS, 'HTTP、FTP、SMTP', '多选').map((o) => o.letter),
  ['A', 'B', 'C']);
check('quiz.mapAnswer 判断题不把「不正确」误判为「正确」',
  CXP.quiz.mapAnswer([{ letter: 'A', text: 'A. 不正确' }, { letter: 'B', text: 'B. 正确' }], '对', '判断').map((o) => o.letter),
  ['B']);

/* 4) mooc2 子元素 .num_option.check_answer 选中态识别 + 单字选项「对/错」不被过滤 */
const mooc2OptA = Object.assign(makeEl('div'), {
  className: 'clearfix answerBg',
  innerText: '对',
  querySelector: () => null,
  querySelectorAll: (sel) => String(sel).indexOf('check_answer') >= 0
    ? [Object.assign(makeEl('span'), { className: 'num_option check_answer' })] : []
});
const mooc2OptB = Object.assign(makeEl('div'), {
  className: 'clearfix answerBg',
  innerText: '错',
  querySelector: () => null,
  querySelectorAll: () => []
});
const mooc2Q = Object.assign(makeEl('div'), {
  querySelectorAll: (sel) => sel === '.answerBg' ? [mooc2OptA, mooc2OptB] : []
});
check('mooc2 单字选项「对/错」可正常识别', CXP.quiz.readOptionsOf(mooc2Q).length, 2);
check('mooc2 子元素 check_answer 识别为已作答', CXP.quiz.isAnsweredOf(mooc2Q), true);

/* 5) 提交按钮跳过 #tempsave 草稿与悬浮面板自身 #cxp-submit，导航跳过面板「下一节」chip */
{
  const prevQA = document.querySelectorAll;
  try {
    const tempSave = Object.assign(makeEl('a'), { id: 'tempsave', innerText: '暂时保存' });
    const panelSubmit = Object.assign(makeEl('button'), { id: 'cxp-submit', innerText: '立即提交', closest: (s) => s === '#cxp-panel' ? {} : null });
    const realSubmit = Object.assign(makeEl('a'), { id: 'submitBtn', innerText: '提交作业' });
    document.querySelectorAll = (sel) => {
      if (sel === '#submitBtn') return [realSubmit];
      if (sel.indexOf('a, button') === 0) return [tempSave, panelSubmit, realSubmit];
      return [];
    };
    check('findSubmitButton 跳过草稿与面板按钮并命中真提交', CXP.quiz.findSubmitButton(), realSubmit);

    const panelChip = Object.assign(makeEl('span'), { innerText: '下一节', closest: (s) => s === '#cxp-panel' ? {} : null });
    const realNext = Object.assign(makeEl('a'), { innerText: '下一节' });
    document.querySelectorAll = (sel) => sel.indexOf('a, button') === 0 ? [panelChip, realNext] : [];
    check('nav.findNext 跳过面板芯片并命中真实下一节', CXP.nav.findNext(), realNext);
  } finally {
    document.querySelectorAll = prevQA;
  }
}

/* 5b) 提交确认弹窗：Element UI(.el-message-box) / 「确 定」空格文案 / 排除取消，成功态全文检测 */
{
  const prevQA = document.querySelectorAll;
  const prevBodyText = document.body.innerText;
  try {
    let clicked = '';
    const cancelBtn = Object.assign(makeEl('button'), {
      innerText: '取消',
      closest: (s) => String(s).indexOf('message-box') >= 0 ? {} : null,
      click() { clicked = 'cancel'; }
    });
    const confirmBtn = Object.assign(makeEl('button'), {
      innerText: '确 定',
      closest: (s) => String(s).indexOf('message-box') >= 0 ? {} : null,
      click() { clicked = 'confirm'; }
    });
    const submitBtn = Object.assign(makeEl('a'), {
      id: 'submitBtn',
      innerText: '提交作业',
      click() { setTimeout(() => { document.body.innerText = '提交成功'; }, 250); }
    });
    document.querySelectorAll = (sel) => {
      if (sel === '#submitBtn') return [submitBtn];
      if (String(sel).indexOf('a, button') === 0) return [cancelBtn, confirmBtn];
      return [];
    };
    document.body.innerText = '';
    check('clickConfirm 点中 Element UI「确 定」而非「取消」', await CXP.clickConfirm(), true);
    check('clickConfirm 实际点击确认按钮', clicked, 'confirm');

    document.body.innerText = '题'.repeat(4000) + '提交成功';
    check('looksSubmitted 能识别 6000 字之后的提交成功', CXP.quiz.looksSubmitted(), true);
    document.body.innerText = '题'.repeat(4000) + '提交失败，请重试';
    check('looksSubmitted 不把提交失败当成功', CXP.quiz.looksSubmitted(), false);
    check('detectSubmitFailure 提取失败提示', /提交失败/.test(CXP.quiz.detectSubmitFailure()), true);

    document.body.innerText = '';
    clicked = '';
    check('Q.submit 异步确认后可判定成功', await CXP.quiz.submit(), true);
  } finally {
    document.querySelectorAll = prevQA;
    document.body.innerText = prevBodyText;
  }
}

/* 5c) 学习通顶层原生确认框（#workpopFocus / #popok「提交」）与跨 frame 代点通道 */
{
  const prevQA = document.querySelectorAll;
  try {
    let clicked = false;
    const popOk = Object.assign(makeEl('a'), {
      innerText: '提交',
      closest: (s) => /\[class\*="pop"\]|\[id\*="pop"\]/.test(String(s)) ? {} : null,
      click() { clicked = true; }
    });
    document.querySelectorAll = (sel) => String(sel).indexOf('a, button') === 0 ? [popOk] : [];
    check('clickConfirm 点中学习通原生「确认提交？」弹窗的「提交」', await CXP.clickConfirm(), true);
    check('学习通原生确认按钮被实际点击', clicked, true);
  } finally {
    document.querySelectorAll = prevQA;
  }
  check('顶层代点通道已注册（boot 注入 _confirmTopModal）', typeof CXP._confirmTopModal, 'function');
}

/* 6) nav 任务点 .ans-job-finished 识别 + 部分未完成不误判 + delayMs 最小间隔 */
{
  const prevQA = document.querySelectorAll;
  const prevBodyText = document.body.innerText;
  try {
    const finBlock = Object.assign(makeEl('div'), {
      classList: { contains: (c) => c === 'ans-job-finished', add: noop, remove: noop, toggle: noop }
    });
    document.querySelectorAll = (sel) => sel === '.ans-attach-ct, .ans-job' ? [finBlock] : [];
    check('nav.allTasksDone 识别 mooc2 .ans-job-finished', CXP.nav.allTasksDone(), true);

    document.querySelectorAll = () => [];
    document.body.innerText = '图例：任务点已完成 / 任务点未完成';
    check('nav.allTasksDone 页面同时含「未完成」时不误判完成', CXP.nav.allTasksDone(), false);
  } finally {
    document.querySelectorAll = prevQA;
    document.body.innerText = prevBodyText;
  }

  CXP.nav.clear();
  CXP.nav.gaveUpAt = 0;
  CXP.nav.lastSwitchAt = Date.now();
  CXP.cfg.nav = { autoNext: true, delayMs: 6000, maxPerHour: 60, maxRetries: 4, retryDelayMs: 5000 };
  CXP.nav.request('test-delay');
  check('nav.request 遵守 nav.delayMs 最小切换间隔',
    CXP.nav.pending && (CXP.nav.pending.nextAt - CXP.nav.lastSwitchAt) >= 6000, true);
  CXP.nav.clear();
  CXP.nav.lastSwitchAt = 0;
}

/* 7) reader 识别 ananas/modules/pdf 文档帧 + 多容器跳过已到底容器 */
setLocation('mooc1.chaoxing.com', '/ananas/modules/pdf/index.html');
check('ananas/modules/pdf 识别为文档帧', CXP.reader.isDocFrame(), true);
setLocation('mooc1.chaoxing.com', '/mycourse/studentstudy');

/* 8) collector 填空提取不把 HTTP 截成 H、支持多空与 True 大小写 */
{
  const prevQA = document.querySelectorAll;
  try {
    const qHttp = Object.assign(makeEl('div'), {
      innerText: '1. 【填空题】万维网使用的应用层协议是 正确答案：HTTP 解析：超文本传输协议',
      querySelector: () => Object.assign(makeEl('div'), { innerText: '1. 【填空题】万维网使用的应用层协议是' })
    });
    const qMultiBlank = Object.assign(makeEl('div'), {
      innerText: '2. 【填空题】数据库事务的 ACID 特性前两项是 正确答案：(1) 原子性 (2) 一致性 我的答案：略',
      querySelector: () => Object.assign(makeEl('div'), { innerText: '2. 【填空题】数据库事务的 ACID 特性前两项是' })
    });
    const qJudge = Object.assign(makeEl('div'), {
      innerText: '3. 【判断题】TCP 是面向连接的协议 正确答案：True 我的答案：False',
      querySelector: () => Object.assign(makeEl('div'), { innerText: '3. 【判断题】TCP 是面向连接的协议' })
    });
    document.querySelectorAll = (sel) => sel.indexOf('.questionLi') >= 0 ? [qHttp, qMultiBlank, qJudge] : [];
    const extracted = CXP.collector.extract();
    check('collector 填空题不把 HTTP 误截为 H', extracted[0] && extracted[0].answer, 'HTTP');
    check('collector 填空题多空合并为 | 分隔', extracted[1] && extracted[1].answer, '原子性|一致性');
    check('collector 判断题大小写 True 识别为 对', extracted[2] && extracted[2].answer, '对');
  } finally {
    document.querySelectorAll = prevQA;
  }
}

/* 9) bank 导入课程优先级（输入框 > JSON > 文件名）+ 冲突不污染旧课程 + parsePlain 选项 A: 不串台 */
CXP.bank.items = [];
CXP.bank.conflicts = [];
await CXP.bank.import(JSON.stringify({ course: 'JSON课程', items: [{ q: '优先级测试题一', answer: 'A', course: '条目课程' }] }),
  { forceCourse: '输入框课程', course: '文件名课程' });
check('bank.import forceCourse 优先级高于 JSON/条目课程', CXP.bank.items[0] && CXP.bank.items[0].course, '输入框课程');

await CXP.bank.import(JSON.stringify({ course: '别课', items: [{ q: '优先级测试题一', answer: 'B' }] }), { preferNew: false });
check('bank.import 冲突拒收时不污染旧条目的课程归属', CXP.bank.items[0] && CXP.bank.items[0].course, '输入框课程');

check('parsePlain 选项行 A:/B: 不干扰后续明确答案行',
  CXP.bank.parsePlain('题目：Python 定义函数关键字\nA：def\nB：func\n答案：A')[0]?.answer, 'A');

/* 10) solver AI 缓存：关闭本地题库后同题不重复请求 AI */
{
  const prevSend = CXP.send;
  let aiCalls = 0;
  try {
    CXP.cfg = { fuzzyThreshold: 0.82, bank: { enabled: false }, tiku: { enabled: false }, ai: { enabled: true, batchSize: 6, provider: 'deepseek', model: 'deepseek-chat', baseUrl: 'https://api.deepseek.com/v1' } };
    CXP.solver.clearCache();
    CXP.send = async (msg) => {
      if (msg.type === 'cx_ai_answer') {
        aiCalls++;
        return { answers: [{ i: 1, answer: 'C' }] };
      }
      return null;
    };
    const a1 = await CXP.solver.solveMany([{ idx: 0, question: 'AI缓存防重放测试题', kind: '单选' }]);
    const a2 = await CXP.solver.solveMany([{ idx: 0, question: 'AI缓存防重放测试题', kind: '单选' }]);
    check('solver 关闭本地题库时 AI 结果命中', a1.get(0)?.answer, 'C');
    check('solver 关闭本地题库时同题复用 AI 缓存不重复请求', [a2.get(0)?.answer, aiCalls], ['C', 1]);
  } finally {
    CXP.send = prevSend;
  }
}

/* 11) background.js 独立 VM 自检：AI 响应解析 + 外部题库提取 + baseUrl 规范化 + 安全守卫 */
{
  let bg = null;
  let onMessageCb = null;
  let bgFetchHandler = null;
  const bgStorage = new Map();
  const bgSandbox = {
    __cxBgTestHook: (api) => { bg = api; },
    importScripts: (rel) => {
      const p = path.join(ROOT, 'src', rel);
      vm.runInContext(fs.readFileSync(p, 'utf8'), bgCtx, { filename: 'src/' + rel });
    },
    chrome: {
      runtime: {
        id: 'cx-self-ext-id',
        onInstalled: { addListener: noop },
        onMessage: { addListener: (cb) => { onMessageCb = cb; } },
        getManifest: () => ({ version: manifest.version })
      },
      storage: {
        local: {
          get: async (keys) => {
            const out = {};
            (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (bgStorage.has(k)) out[k] = bgStorage.get(k); });
            return out;
          },
          set: async (obj, cb) => {
            Object.keys(obj).forEach((k) => bgStorage.set(k, obj[k]));
            if (typeof cb === 'function') cb();
          },
          remove: async (keys, cb) => {
            (Array.isArray(keys) ? keys : [keys]).forEach((k) => bgStorage.delete(k));
            if (typeof cb === 'function') cb();
          }
        }
      },
      permissions: { contains: async () => true },
      tabs: { create: async () => {}, sendMessage: noop }
    },
    URL, URLSearchParams, JSON, Math, Date, Number, String, Array, Object, RegExp, Error, Promise, Set, setTimeout, clearTimeout,
    AbortController,
    fetch: async (url, opts) => {
      if (typeof bgFetchHandler === 'function') return bgFetchHandler(url, opts);
      return {
        status: 200,
        ok: true,
        text: async () => (String(url || '').indexOf('/chat/completions') >= 0
          ? JSON.stringify({ choices: [{ message: { content: '{"answers":[{"i":1,"answer":"B"}]}' } }] })
          : JSON.stringify({ data: [{ id: 'qwen-plus' }, { id: 'qwen3.5-ocr' }] }))
      };
    }
  };
  bgSandbox.self = bgSandbox;
  bgSandbox.globalThis = bgSandbox;
  const bgCtx = vm.createContext(bgSandbox);
  const bgSrc = fs.readFileSync(path.join(ROOT, 'src/background.js'), 'utf8');
  vm.runInContext(bgSrc, bgCtx, { filename: 'src/background.js' });

  check('background 生产环境不暴露全局 self.__cxBgTest', bgSandbox.__cxBgTest, undefined);

  /* 源码级守卫：questions 的声明必须早于它的首次使用（防止 TDZ 崩溃复发） */
  check('background 源码中 questions 声明先于首次使用（防 TDZ 回归）',
    bgSrc.indexOf('const questions =') >= 0 &&
    bgSrc.indexOf('const questions =') < bgSrc.indexOf("bgLog('AI 请求"), true);

  check('background resolveAi 自动去除误粘贴的 /chat/completions',
    bg.resolveAi({ provider: 'deepseek', baseUrl: 'https://api.deepseek.com/v1/chat/completions/' }).baseUrl,
    'https://api.deepseek.com/v1');

  check('background validateEndpointUrl 允许远程 HTTPS',
    bg.validateEndpointUrl('https://api.deepseek.com/v1').ok, true);

  check('background validateEndpointUrl 允许本机回环 HTTP',
    bg.validateEndpointUrl('http://127.0.0.1:8060/adapter-service/search').ok &&
    bg.validateEndpointUrl('http://localhost:11434/v1').ok, true);

  check('background validateEndpointUrl 拒绝远程明文 HTTP',
    bg.validateEndpointUrl('http://api.deepseek.com/v1').ok, false);

  check('background validateEndpointUrl 拒绝课程站域名',
    bg.validateEndpointUrl('https://mooc1.chaoxing.com/v1').ok, false);

  check('background validateEndpointUrl 拒绝内嵌凭证 URL',
    bg.validateEndpointUrl('https://user:pass@api.deepseek.com/v1').ok, false);

  check('background getOrigin 去除端口生成合法 match pattern',
    bg.getOrigin('http://127.0.0.1:8060/adapter-service/search'),
    'http://127.0.0.1/*');

  check('background buildUserPrompt 限制单题与总字数上限', (() => {
    const huge = '题'.repeat(5000);
    const prompt = bg.buildUserPrompt(Array.from({ length: 12 }, (_, i) => ({
      i: i + 1,
      question: huge,
      kind: '单选'.repeat(50),
      options: Array.from({ length: 20 }, (__, j) => 'A. ' + '选'.repeat(1000) + j)
    })));
    return prompt.length <= 12000;
  })(), true);

  check('background onMessage 拒绝非本扩展 sender.id', (() => {
    let resp = null;
    onMessageCb({ type: 'cx_ping' }, { id: 'evil-ext-id' }, (r) => { resp = r; });
    return !!(resp && resp.error);
  })(), true);

  check('background deepMerge 合并默认项并阻断 __proto__ 污染', (() => {
    const merged = bg.deepMerge({ a: { x: 1, y: 2 } }, JSON.parse('{"a":{"y":9},"__proto__":{"polluted":true}}'));
    return merged.a.x === 1 && merged.a.y === 9 && !({}).polluted;
  })(), true);

  check('background parseAnswers 支持 Markdown 代码块包裹的 JSON',
    bg.parseAnswers('```json\n{"answers":[{"i":1,"answer":"B"}]}\n```', 1),
    [{ i: 1, answer: 'B' }]);

  check('background parseAnswers 兼容字符串数组 answers 与 null 项不崩',
    bg.parseAnswers('{"answers":["A", null, ["空1","空2"]]}', 3),
    [{ i: 1, answer: 'A' }, { i: 3, answer: '空1|空2' }]);

  check('background parseAnswers 支持部分数字键映射与填空数组',
    bg.parseAnswers('{"1":"D","2":["原子性","一致性"]}', 3),
    [{ i: 1, answer: 'D' }, { i: 2, answer: '原子性|一致性' }]);

  check('background pickAnswer 不把 msg=未找到答案 误当答案',
    bg.pickAnswer({ code: 0, msg: '未找到答案', data: null }, 0, false), '');

  check('background pickAnswer 不把 message=success/question 误当答案',
    bg.pickAnswer({ code: 1, message: 'success', question: 'HTTP默认端口', data: { answer: '' } }, 0, false), '');

  check('background pickAnswer 支持数字型答案如 80',
    bg.pickAnswer({ code: 1, data: { answer: 80 } }, 0, false), '80');

  check('background pickAnswer 支持技术符号答案如 C++ / TCP/IP',
    bg.pickAnswer({ data: { ans: 'C++' } }, 0, false), 'C++');

  check('background pickAnswer 支持数组多空答案合并',
    bg.pickAnswer({ data: { answers: ['原子性', '一致性'] } }, 0, false), '原子性|一致性');

  const bgCall = (msg) => new Promise((resolve) => { onMessageCb(msg, { id: 'cx-self-ext-id' }, resolve); });
  const pushResp = await bgCall({ type: 'cx_log_push', payload: { lines: [
    { t: 1700000000000, level: 'warn', msg: '请求 Authorization: Bearer sk-abcdefghijklmnop 失败', from: 'quiz.js', src: 'content' },
    { t: 1700000000001, level: 'error', msg: '提交未成功', from: 'quiz.js', src: 'content' },
    { t: 1700000000002, level: 'bogus', msg: '', from: 'x.js' }
  ] } });
  const readResp = await bgCall({ type: 'cx_log_read' });
  check('background 日志看板接收并过滤空/非法级别日志', pushResp.ok && readResp.lines.length === 2, true);
  check('background 日志脱敏 Bearer 与 sk- 密钥',
    readResp.lines[0].msg.indexOf('sk-abcdefghijklmnop') < 0 && readResp.lines[0].msg.indexOf('Bearer ***') >= 0, true);
  const clearResp = await bgCall({ type: 'cx_log_clear' });
  const afterClear = await bgCall({ type: 'cx_log_read' });
  check('background 日志清空后读回为空',
    clearResp.ok && afterClear.lines.length === 0 && !bgStorage.has('cx_logs'), true);

  /* 拉取模型列表 */
  check('background extractModelIds 兼容 OpenAI /models 对象数组并去重排序',
    bg.extractModelIds({ data: [{ id: 'zz' }, { name: 'aa' }, { id: 'zz' }] }), ['aa', 'zz']);
  check('background extractModelIds 兼容嵌套 data 与字符串数组',
    bg.extractModelIds({ data: { data: ['x', 'y'] } }), ['x', 'y']);
  check('background extractModelIds 过滤非法项并兼容 models 字段',
    bg.extractModelIds({ models: [null, 42, {}, 'ok', 'ok'] }), ['ok']);
  check('background extractModelIds 超长列表截断到 300',
    bg.extractModelIds(Array.from({ length: 320 }, (_, i) => 'm' + i)).length, 300);
  bgStorage.set('cx_secrets', { aiApiKey: 'sk-selftest' });
  const modelsResp = await bg.fetchAiModels();
  check('background fetchAiModels 走 /models 且响应不含密钥',
    modelsResp.ok === true && modelsResp.models.includes('qwen3.5-ocr') &&
    !JSON.stringify(modelsResp).includes('sk-selftest'), true);

  /* AI 答题链路端到端：回归「Cannot access 'questions' before initialization」这类 TDZ 崩溃 */
  bgStorage.set('cx_cfg', {
    ai: { enabled: true, provider: 'deepseek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', temperature: 0 }
  });
  let aiResp = null;
  try {
    aiResp = await bg.handleAi({
      questions: [{ i: 1, question: '1+1=?', kind: 'choice', options: ['A. 1', 'B. 2'] }]
    });
  } catch (e) {
    aiResp = { error: String((e && e.message) || e) };
  }
  check('background handleAi 端到端返回答案而非 TDZ 崩溃',
    !!(aiResp && !aiResp.error && aiResp.answers && aiResp.answers[0] &&
      aiResp.answers[0].answer === 'B'), true);
  check('background handleAi 响应不含 API Key',
    JSON.stringify(aiResp || {}).indexOf('sk-selftest') < 0, true);

  let aiEmpty = null;
  try {
    aiEmpty = await bg.handleAi({});
  } catch (e) {
    aiEmpty = { error: String((e && e.message) || e) };
  }
  check('background handleAi 空题目返回「没有题目」而非 TDZ',
    !!(aiEmpty && aiEmpty.error === '没有题目'), true);

  /* 服务商只接受 role=user|assistant（翻译类模型/部分中转）→ 自动去掉 system 角色重试 */
  const seenBodies = [];
  bgFetchHandler = async (url, opts) => {
    let body = null;
    try { body = JSON.parse(String((opts && opts.body) || '')); } catch (_) {}
    seenBodies.push(body);
    if (seenBodies.length === 1) {
      return {
        status: 400,
        ok: false,
        text: async () => JSON.stringify({ error: { code: 'invalid_parameter_error', message: 'Role must be in [user, assistant].' } })
      };
    }
    return {
      status: 200,
      ok: true,
      text: async () => JSON.stringify({ choices: [{ message: { content: '{"answers":[{"i":1,"answer":"B"}]}' } }] })
    };
  };
  let aiRoleResp = null;
  try {
    aiRoleResp = await bg.handleAi({ questions: [{ i: 1, question: '1+1=?', kind: 'choice', options: ['A. 1', 'B. 2'] }] });
  } catch (e) {
    aiRoleResp = { error: String((e && e.message) || e) };
  }
  bgFetchHandler = null;
  check('background 遇「Role must be in」400 自动去掉 system 角色重试并拿到答案',
    !!(aiRoleResp && !aiRoleResp.error && aiRoleResp.answers && aiRoleResp.answers[0] &&
      aiRoleResp.answers[0].answer === 'B'), true);
  check('background 降级重试只用 user 角色且系统提示词并入用户消息',
    seenBodies.length === 2 &&
    !!(seenBodies[0].messages || []).some((m) => m.role === 'system') &&
    !!(seenBodies[1].messages || []).length &&
    (seenBodies[1].messages || []).every((m) => m.role === 'user') &&
    String((seenBodies[1].messages || [])[0].content).indexOf('考试答题引擎') >= 0, true);

  /* 服务商不支持 response_format=json_object → 自动去掉 json 模式重试 */
  const seenBodies2 = [];
  bgFetchHandler = async (url, opts) => {
    let body = null;
    try { body = JSON.parse(String((opts && opts.body) || '')); } catch (_) {}
    seenBodies2.push(body);
    if (seenBodies2.length === 1) {
      return {
        status: 400,
        ok: false,
        text: async () => JSON.stringify({ error: { message: "response_format json_object is not supported" } })
      };
    }
    return {
      status: 200,
      ok: true,
      text: async () => JSON.stringify({ choices: [{ message: { content: '{"answers":[{"i":1,"answer":"B"}]}' } }] })
    };
  };
  let aiJsonResp = null;
  try {
    aiJsonResp = await bg.handleAi({ questions: [{ i: 1, question: '1+1=?', kind: 'choice', options: ['A. 1', 'B. 2'] }] });
  } catch (e) {
    aiJsonResp = { error: String((e && e.message) || e) };
  }
  bgFetchHandler = null;
  check('background 遇 json_object 不支持 400 自动去掉 json 模式重试并拿到答案',
    !!(aiJsonResp && !aiJsonResp.error && aiJsonResp.answers && aiJsonResp.answers[0] &&
      aiJsonResp.answers[0].answer === 'B'), true);
  check('background 降级重试的首请求带 response_format、次请求不带',
    seenBodies2.length === 2 &&
    !!(seenBodies2[0].response_format) &&
    !seenBodies2[1].response_format, true);
}

/* 12) v1.5.4 防御性安全与稳定性回归：存储隔离 / URL 校验 / 状态白名单 / 题库落盘去 _k / 稳定冲突键 */
{
  /* 严格 URL 与 Origin 校验 */
  check('isChaoxingUrl 允许合法超星域名',
    CXP.isChaoxingUrl('https://mooc1.chaoxing.com/work/doHomeWorkNew?workId=1') &&
    CXP.isChaoxingUrl('http://fanya.chaoxing.com/course'), true);
  check('isChaoxingUrl 拒绝查询串伪造与后缀冒充',
    CXP.isChaoxingUrl('https://evil.com/?r=chaoxing.com') ||
    CXP.isChaoxingUrl('https://chaoxing.com.evil.com/x') ||
    CXP.isChaoxingUrl('javascript:alert("chaoxing.com")') ||
    CXP.isChaoxingUrl('https://portal.example.edu.cn/login'), false);
  check('isTrustedOrigin 仅信任 chaoxing.com 合法 origin',
    CXP.isTrustedOrigin('https://mooc1.chaoxing.com') &&
    !CXP.isTrustedOrigin('https://evil.com') &&
    !CXP.isTrustedOrigin('null'), true);

  /* 待办拒绝写入非学习通链接 */
  await CXP.collector.todo.clear();
  check('todo.add 拦截非法钓鱼/javascript URL',
    await CXP.collector.todo.add('https://evil.com/?r=chaoxing.com', { title: 'x' }), false);

  /* 面板 remote 状态键白名单 */
  CXP.panel.remote = { video: null, exam: null, batch: null };
  CXP.panel.setStatus('evilKey', 'injected');
  CXP.panel.setStatus('__proto__', { polluted: true });
  CXP.toTop({ type: 'status', key: 'evilKey', value: 123 });
  check('panel.setStatus 拒绝白名单之外的键',
    !('evilKey' in CXP.panel.remote) && !('evilKey' in CXP.status) && !({}).polluted, true);

  /* 扩展模式存储失败绝不降级写入宿主 localStorage */
  const prevHasExt = CXP.hasExt;
  const prevChrome = sandbox.chrome;
  const prevHealth = CXP.health;
  store.delete('cx_leak_probe');
  try {
    CXP.hasExt = true;
    CXP.health = { stale: false, reason: '' };
    sandbox.chrome = {
      runtime: { lastError: null, getManifest: () => { throw new Error('Extension context invalidated'); } },
      storage: { local: { set: () => { throw new Error('Extension context invalidated'); } } }
    };
    const okSet = await CXP.store.set('cx_leak_probe', { secret: 'sk-test' });
    check('扩展上下文失效时 store.set 返回 false 且标记 stale', okSet === false && CXP.health.stale === true, true);
    check('扩展上下文失效时绝不降级写入宿主 localStorage', store.has('cx_leak_probe'), false);
  } finally {
    CXP.hasExt = prevHasExt;
    sandbox.chrome = prevChrome;
    CXP.health = prevHealth;
    store.delete('cx_leak_probe');
  }

  /* 油猴沙箱 GM_getValue / GM_setValue 存储隔离 */
  const gmMap = new Map();
  const prevGmGet = sandbox.GM_getValue;
  const prevGmSet = sandbox.GM_setValue;
  store.delete('cx_gm_probe');
  try {
    sandbox.GM_getValue = (k, def) => (gmMap.has(k) ? gmMap.get(k) : def);
    sandbox.GM_setValue = (k, v) => gmMap.set(k, v);
    await CXP.store.set('cx_gm_probe', { v: 42 });
    const gmRead = await CXP.store.get('cx_gm_probe');
    check('userscript 模式优先走 GM_setValue/GM_getValue 且不写 localStorage',
      gmRead && gmRead.v === 42 && !store.has('cx_gm_probe'), true);
  } finally {
    sandbox.GM_getValue = prevGmGet;
    sandbox.GM_setValue = prevGmSet;
  }

  /* bank 落盘剥离 _k + 导入批次 Map 去重 + 稳定冲突键裁决 */
  CXP.bank.items = [];
  CXP.bank.conflicts = [];
  await CXP.bank.import(JSON.stringify({
    items: [
      { q: '落盘去缓存键测试题', answer: 'A' },
      { q: '落盘去缓存键测试题', answer: 'A' }
    ]
  }));
  const rawSavedBank = JSON.parse(store.get('cx_bank') || '{}');
  check('bank.import 批内重复题目被去重', CXP.bank.items.length, 1);
  check('bank.persist 落盘不包含运行期 _k 字段',
    Array.isArray(rawSavedBank.items) && rawSavedBank.items.length === 1 && !('_k' in rawSavedBank.items[0]), true);
  check('bank.exportJson 导出不包含运行期 _k 字段',
    !('_k' in JSON.parse(CXP.bank.exportJson()).items[0]), true);

  await CXP.bank.record('冲突键测试一', 'A', '单选');
  await CXP.bank.record('冲突键测试一', 'B', '单选');
  await CXP.bank.record('冲突键测试二', 'C', '单选');
  await CXP.bank.record('冲突键测试二', 'D', '单选');
  const targetKey = CXP.bank.conflictKey(CXP.bank.conflicts[1]);
  CXP.bank.conflicts.unshift({ q: '前置插入的干扰冲突', oldAnswer: 'X', newAnswer: 'Y', source: 'test', t: Date.now() });
  await CXP.bank.resolveConflict(targetKey, true);
  check('resolveConflict 按稳定规范化键裁决不受数组位移影响',
    (CXP.bank.find('冲突键测试二') || {}).answer, 'D');
}

/* 字体反爬还原：参考表完整性 + CXP.text 同步替换 */
{
  const tbl = sandbox.CXP_FONT_TABLE;
  check('字体参考表含 GB2312 全部 6763 汉字', tbl && tbl.chars.length, 6763);
  check('字体参考表位图解压后长度 = 汉字数 × 32',
    zlib.inflateSync(Buffer.from(tbl.b64, 'base64')).length, tbl.chars.length * 32);
  check('CXP.fontDecode 解码入口已注册', typeof CXP.fontDecode, 'function');
  const prev = CXP._fontMap;
  try {
    CXP._fontMap = { '墌': '会', '墎': '经', '墒': '济', '墐': '第', '墏': '二', '墍': '标' };
    check('CXP.text 还原学习通混淆题干',
      CXP.text({ innerText: '企业社墌责任的"社墌墎墒观"，利润最大化是公司的墐墏位目墍' }),
      '企业社会责任的"社会经济观"，利润最大化是公司的第二位目标');
    check('CXP.text 不误伤正常中文', CXP.text({ innerText: '正常题干与选项 A' }), '正常题干与选项 A');
  } finally {
    CXP._fontMap = prev;
  }
}

/* 13) 日志看板：内容脚本批量上报 + 设置页 DOM 与消息协议 */
{
  const msgs = [];
  const prevHasExt = CXP.hasExt;
  const prevChrome = sandbox.chrome;
  const prevHealth = CXP.health;
  const prevSend = CXP.send;
  try {
    CXP.hasExt = true;
    CXP.health = { stale: false, reason: '' };
    sandbox.chrome = { runtime: { lastError: null, sendMessage: (m, cb) => { msgs.push(m); if (cb) cb({ ok: true }); } } };
    CXP.send = (m) => { msgs.push(m); return Promise.resolve({ ok: true }); };
    CXP.log('看板上报测试', 'warn');
    await new Promise((r) => setTimeout(r, 650));
    check('CXP.log 扩展模式批量上报 cx_log_push',
      msgs.length === 1 && msgs[0].type === 'cx_log_push' &&
      msgs[0].payload.lines.some((l) => l.msg === '看板上报测试' && l.level === 'warn' && l.src === 'content'), true);
  } finally {
    CXP.hasExt = prevHasExt;
    CXP.health = prevHealth;
    sandbox.chrome = prevChrome;
    CXP.send = prevSend;
    CXP._logQueue = [];
  }

  const popupHtml = fs.readFileSync(path.join(ROOT, 'src/popup/popup.html'), 'utf8');
  const popupJs = fs.readFileSync(path.join(ROOT, 'src/popup/popup.js'), 'utf8');
  check('设置页含日志看板区块与控件',
    ['id="logBoard"', 'id="logList"', 'id="logStat"', 'id="logSearch"', 'id="logLevels"', 'id="logClear"']
      .every((k) => popupHtml.includes(k)), true);
  check('设置页接入日志读取/清空/实时刷新协议',
    ['cx_log_read', 'cx_log_clear', 'changes.cx_logs'].every((k) => popupJs.includes(k)), true);
  check('AI 区块含拉取模型控件与缓存协议',
    ['id="aiFetchModels"', 'id="aiModelList"'].every((k) => popupHtml.includes(k)) &&
    ['cx_ai_models', 'cx_ai_models_cache', 'fillModelList'].every((k) => popupJs.includes(k)), true);

  check('模型下拉标注不可用于答题的模型（翻译/向量/语音/审核）',
    ['modelTag', '不适合答题', 'translat', 'embed', 'speech'].every((k) => popupJs.includes(k)), true);
}

/* ---------------- 悬浮面板尺寸 ---------------- */
{
  const panelJs = fs.readFileSync(path.join(ROOT, 'src/content/ui/panel.js'), 'utf8');
  const panelCss = fs.readFileSync(path.join(ROOT, 'src/content/ui/panel.css'), 'utf8');

  check('默认配置含面板尺寸字段（0 = 用样式表默认）',
    sandbox.CX_DEFAULTS.panel.width === 0 && sandbox.CX_DEFAULTS.panel.height === 0, true);

  check('panel.clampSize 夹紧到最小尺寸',
    CXP.panel.clampSize(100, 100), { w: 240, h: 160 });

  check('panel.clampSize 夹紧到视口内上限',
    CXP.panel.clampSize(5000, 5000), { w: 760, h: 788 });

  check('面板提供八向手柄 + 尺寸持久化 + 双击还原',
    ['cxp-rs-', 'RESIZE_DIRS', 'persistSize', 'resetSize', 'dblclick', 'cxp-sized']
      .every((k) => panelJs.includes(k)) &&
    CXP.panel.RESIZE_DIRS.length === 8, true);

  check('面板样式含手柄与定高自适应布局',
    ['.cxp-rs-se', '.cxp-rs-nw', '.cxp-sized', 'nwse-resize', 'ns-resize', 'ew-resize']
      .every((k) => panelCss.includes(k)), true);

  check('面板拖动走 rAF 节流并在交互期降级渲染',
    ['requestAnimationFrame', 'schedulePointer', 'cxp-dragging', 'applyPointer']
      .every((k) => panelJs.includes(k)) &&
    panelCss.includes('.cxp-dragging') &&
    panelCss.includes('backdrop-filter: none'), true);
}

/* ---------------- 悬浮窗暂停键 ---------------- */
{
  const panelJs = fs.readFileSync(path.join(ROOT, 'src/content/ui/panel.js'), 'utf8');
  const panelCss = fs.readFileSync(path.join(ROOT, 'src/content/ui/panel.css'), 'utf8');
  const bootJs = fs.readFileSync(path.join(ROOT, 'src/content/boot.js'), 'utf8');
  const bgJs = fs.readFileSync(path.join(ROOT, 'src/background.js'), 'utf8');
  const videoJs = fs.readFileSync(path.join(ROOT, 'src/content/modules/video.js'), 'utf8');

  check('默认配置含暂停开关（默认不暂停）',
    sandbox.CX_DEFAULTS.paused === false, true);

  check('暂停键在面板头栏且可切换',
    panelJs.includes('class="cxp-pause"') &&
    panelJs.includes('togglePause') &&
    panelJs.includes("cmd: next ? 'pause' : 'resume'"), true);

  check('暂停态样式存在（警示色 + 按钮高亮）',
    panelCss.includes('.cxp-pause.on') && panelCss.includes('#cxp-panel.cxp-paused'), true);

  check('自动化循环在暂停时全部停摆',
    /cfg\.paused\)\s*return false/.test(bootJs) && videoJs.includes('if (CXP.cfg.paused) return;'), true);

  check('暂停/恢复命令在内容脚本与后台白名单里对齐',
    bootJs.includes("'pause', 'resume'") && bgJs.includes("'pause', 'resume'"), true);

  check('视频支持暂停与恢复（记住是谁暂停的）',
    videoJs.includes('V.pauseAll') && videoJs.includes('V.resumeAll') && videoJs.includes('pausedByUs'), true);

  check('面板已移除「抓答案」与「批量采集」按钮',
    !panelJs.includes('cxp-collect') && !panelJs.includes('cxp-batch') &&
    !panelJs.includes('updateBatchLabel'), true);
}

/* ---------------- 汇总 ---------------- */
const okCount = results.filter((r) => r.ok).length;
console.log('\n──── 结果 ────');
console.log('模块加载：' + (files.length - failed) + '/' + files.length);
console.log('断言通过：' + okCount + '/' + results.length);
process.exit(failed || okCount !== results.length ? 1 : 0);
