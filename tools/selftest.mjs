#!/usr/bin/env node
/**
 * CX Helper 自检：在不启动浏览器的前提下，用最小 DOM 垫片加载全部 content script，
 * 验证 1) 各模块加载期不抛异常；2) 文本归一化 / 相似度 / 题库匹配 逻辑正确。
 * 用法：node tools/selftest.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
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

/* ---------------- 汇总 ---------------- */
const okCount = results.filter((r) => r.ok).length;
console.log('\n──── 结果 ────');
console.log('模块加载：' + (files.length - failed) + '/' + files.length);
console.log('断言通过：' + okCount + '/' + results.length);
process.exit(failed || okCount !== results.length ? 1 : 0);
