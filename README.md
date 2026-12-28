# CX Helper · 学习通网课助手

> **xeit 出品** · 原生自研的 Chrome / Edge MV3 扩展 + Tampermonkey 单文件脚本
> 零依赖、无第三方 CDN、无远程脚本、无遥测，全部逻辑手写。

[![Manifest V3](https://img.shields.io/badge/manifest-v3-4f9dff)](https://developer.chrome.com/docs/extensions/mv3/)
[![Version](https://img.shields.io/badge/version-1.5.5-46d17f)](CHANGELOG.md)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Selftest](https://img.shields.io/badge/selftest-183%2F183-46d17f)](tools/selftest.mjs)
[![Deps](https://img.shields.io/badge/dependencies-0-lightgrey)](package.json)
[![ci](https://github.com/hl243163-rgb/cx-helper/actions/workflows/ci.yml/badge.svg)](https://github.com/hl243163-rgb/cx-helper/actions/workflows/ci.yml)

**直接下载**：[Releases → cx-helper.user.js](https://github.com/hl243163-rgb/cx-helper/releases/latest)（Tampermonkey 用户拖进去即用）· 扩展用户走下文「安装」，选中本仓库根目录加载即可。

一个把「刷课、答题、攒题库」三件事做成闭环的学习通（超星/泛雅）网页助手：

- **刷课**：自动播放 / 静音 / 倍速 / 断点续播 / 播完自动下一节；
- **答题**：视频弹窗题 + 章节测验 + 作业，走 **本地题库 → 外部题库接口 → DeepSeek 批量** 三通道，答完可自动提交；
- **考试**：照样作答，但**绝不自动交卷**，面板弹出复核清单（依次跳转 / 全部标黄），由你手动交卷；
- **攒题库**：回看页答案一键采集、整门课批量遍历、未批改页面进待办、答案冲突版本对比裁决、按课程分文件管理。

> 一句话：看得见的操作全部自动，需要负责的那一步（交卷）永远留给人。

## 目录

- [功能一览](#功能一览)
- [安装](#安装)
- [三条答题通道](#三条答题通道)
- [考试守卫 · 课程题库 · 批量采集](#考试守卫--课程题库--批量采集)
- [题库格式](#题库格式)
- [目录结构](#目录结构)
- [自检与开发](#自检)
- [调参与排障](#调参建议)
- [安装状态监控](#安装状态监控)
- [版本记录](#版本记录)
- [License](#license)

## 截图

![设置页](docs/popup.png)

![悬浮面板](docs/panel.png)

## 功能一览

| 模块 | 能力 |
| --- | --- |
| 视频 | 接管 `<video>`：自动播放、自动静音、1.0–3.0x 倍速（被播放器重置时自动拉回）、误暂停自动续播、跳过片头、播放完成判定 |
| 视频弹窗题 | 识别 `.ans-videoquiz` / `#videoquiz`，读题干选项，三通道求解后自动勾选并点确定，答完恢复播放 |
| 章节测验 / 作业 | 两遍求解：先整页过题库/外部接口，剩余题目按批打包问 AI（默认 6 题/次），再统一勾选、填空、提交 |
| **考试守卫** | 考试页照样作答，但**拦截自动交卷**；面板弹「考试复核」清单（已答 x/y · 未答 N），支持**逐条点击定位**、**依次跳下一个**、**全部标黄** |
| **课程题库** | 每题带 `course` 字段：按课程分组、单独启用/停用、单独导出/删除；匹配时先在本课程内找，再全局兜底 |
| **答案版本冲突** | 同一题出现不同答案不静默覆盖：写入 `cx_conflicts`，设置页逐条「用新/留旧」或一键裁决，可导出核对；采集器属权威来源，直接覆盖 |
| **批量采集** | 列表页一键启动，导航队列逐页打开回看页抽答案，跨子域可用（队列存 storage），完成后自动回列表页 |
| **采集待办** | 批量遇到「未批改 / 没有正确答案」的页面自动记入待办，老师批改后一键「重跑待办」补采，成功的自动移出 |
| 答案采集 | 单页采集：抽取「题干 + 正确答案」入库，原答错的按正确答案覆盖 |
| 章节导航 | 视频结束自动下一节：四级选择器兜底 + 冷却 + 生效校验 |
| 阅读任务点 | PDF/PPT/文档阅读器自动滚动与翻页（默认开启） |
| 题库 | 精确 + Dice 二元组模糊匹配；JSON / 文本导入导出；未命中进「待补清单」 |
| 外部题库 | 兼容 TikuAdapter / 8060 适配器：`{{q}}` 占位、POST/GET、返回体自动挖 `answer/ans/data` |
| AI 兜底 | DeepSeek / OpenAI / 智谱 / Kimi / 通义 / 自定义中转，JSON 模式 + 超时 + 429/5xx 重试，答案回写题库 |
| 面板 | 视频进度、题库与三通道统计、考试复核、批量采集进度、五个快捷开关、倍速滑杆、实时日志；`Alt+X` 显隐 |

跨 iframe：学习通把播放器、章节内容、测验分装在多层 iframe。扩展 `all_frames: true` 注入，扩展模式下子 frame 与顶层通过隔离世界 `chrome.runtime` / `chrome.tabs` 经由后台中继通信（油猴模式下使用严格校验 origin 与窗口关系的 `postMessage`）。

---

## 安装

### 方式 A：加载扩展（推荐）

1. `chrome://extensions`（Edge 为 `edge://extensions`）→ 右上角开「开发者模式」。
2. 「加载已解压的扩展程序」→ 选本目录 `cx-helper`（如需最小化分发包，可只保留 `manifest.json`、`src/`、`icons/`、`data/`，排除 `tools/`、`docs/`、`dist/`）。
3. 进课程页面，右下角出现 `CX Helper` 面板即成功。

### 方式 B：Tampermonkey

```bash
node tools/build-userscript.mjs      # 生成 dist/cx-helper.user.js
```

拖进 Tampermonkey 保存即可。脚本版使用油猴沙箱 `GM_getValue / GM_setValue` 存储（与宿主页面 `localStorage` 隔离）；AI 与外部题库需要扩展的 service worker 代理（绕页面 CSP），脚本版自动跳过，只保留本地题库通道。

需要 crx 自己打一个即可（产物落在上级目录）：

```bash
chrome --pack-extension="<abs path>/cx-helper"
```

---

## 三条答题通道

### 本地题库（最快、零成本）

设置页「题库」导入 `data/bank.seed.json`（100 条高频通识/计算机题），或自己的 JSON/文本题库。

### DeepSeek 兜底（覆盖没见过的题）

1. DeepSeek 控制台创建 API Key；
2. 设置页「AI 兜底答题」→ 服务商选 **DeepSeek**（自动填 `https://api.deepseek.com/v1` + `deepseek-chat`）；
3. 粘 Key → 打开「启用」→「测试连通」看到 `成功 · deepseek-chat → A` 即可；
4. 首次启用会弹一次域名授权（`optional_host_permissions`），允许后 service worker 才能直连。

要点：只有本地题库没命中的题才走 AI；`每批合并题数` 默认 6，一页 20 题约 3–4 次请求；带 `response_format: json_object` + `temperature: 0`；返回答案自动回写题库。

### 外部题库接口

| 字段 | 示例 |
| --- | --- |
| 接口地址 | `http://127.0.0.1:8060/adapter-service/search` |
| 请求方法 | `POST` |
| 请求体模板 | `{"question":"{{q}}","type":"{{type}}"}` |

返回 `{"answer":"A"}`、`{"data":{"answer":"A"}}`、`[{"ans":"A"}]` 都能自动挖出。GET 模式会把请求体 JSON 转成 query string。

---

## 考试守卫 · 课程题库 · 批量采集

### 考试页只作答不交卷

设置页「考试页」两个开关：

- **只作答、拦截自动交卷**（默认开）：识别考试页（URL 含 `/exam/test`、`/mooc2/exam`，或页面有交卷按钮/考试计时器）后，即使「答完自动提交」是开的也不提交。
- **考试页也自动作答**（默认开）：关掉则考试页完全不动手，只提示题量。

答完后顶层面板出现红框「考试复核 · 已答 5/8 · 未答 3」，右侧两个小按钮：

- **依次 1/3**：每点一次跳到下一个未答题目并高亮，循环轮转，适合从头扫一遍；
- **全部标黄**：把所有未答题一次性打成橙色虚线框，整页扫一眼就知道哪还空着，再点一次取消。

清单里每条也能单独点，`scrollIntoView` + 红框高亮 2 秒；定位靠 `CXP.broadcast` 递归 postMessage 广播到所有 iframe，题目在子 frame 也能命中。

判定逻辑在 `quiz.isExamPage()`，拦截在 `Q.tick` 收尾：`exam && cfg.exam.guard` 时只写状态、不调 `Q.submit()`。

### 题库按课程分文件

每个题目带 `course` 字段；导入时课程名取三级优先级：**输入框「本次导入归入课程」→ JSON 内的 `course` 字段 → 文件名**。

设置页「课程题库」列出每门课的条数、复选框、导出、删除：

- 取消勾选 = 该课程题库暂不参与匹配（同时刷两门课时很有用）；
- 导出 = 只导出这门课的 JSON，天然形成「一课一 JSON」；
- 匹配时先在本课程内找，找不到再全局兜底，避免两门课同名题串答案（`bank.find(question, preferCourse)`）。

### 整门课批量采集

在「作业 / 考试列表」页点面板「批量采集」（或设置页「启动批量采集」）：

1. 扫描本页所有回看/作业/考试链接，写成导航队列存进 `chrome.storage`（上限 `collector.batchMaxPages`，默认 60）；
2. 逐页跳转，每次加载后等题目渲染 → 抽「正确答案」→ 按课程入库 → 跳下一页；
3. 全部跑完自动回列表页；中途随时「停止采集」，已入库的保留。

队列按 `workId / examId / chapterId` 比对当前页，跨子域（mooc1 / mooc2 / i.chaoxing）照样续跑；用户自己跳到别处时只提示「待续」，不会乱跳。

### 未批改页面进待办

批量采集时如果某页**没有「正确答案」**（老师还没批改 / 只是答题记录），不会算白跑：

- 记入 `cx_todo`：`{key, url, title, course, tries}`，按 `workId` 去重，同一页重复遇到只加 `tries`；
- 面板状态栏多一段 `待办 N`；设置页「采集待办」列出标题、所属课程，可**打开**或**删**；
- 老师批改后点「重跑待办」：以待办列表重建队列逐页重采，采到答案的自动移出，仍没批改的保留并累加尝试次数。

入库成功后 `C.todo.remove(location.href)` 会自动清掉对应待办，不需要手动维护。

### 题库答案冲突（版本 diff）

任何一次写入只要命中同一道题但答案不同，都不再静默覆盖：

| 来源 | 行为 |
| --- | --- |
| 采集器（`force: true`） | 正确答案权威，直接覆盖，日志提示覆盖了几条 |
| AI / 外部题库回写 | 不覆盖，记入 `cx_conflicts`（旧答案 vs 新答案 + 来源） |
| 导入 JSON / 文本（默认） | 不覆盖，记冲突；设置页勾「答案冲突时采用新答案」则改为覆盖 |

设置页「题库冲突」逐条显示 `题干 旧 A → 新 B`，两个按钮 **用新 / 留旧**；也可以「全部采用新答案」「全部保留旧答案」「导出冲突」存档后再决定。冲突上限 300 条，超了自动丢最旧。

---

## 题库格式

**JSON**（`data/bank.seed.json` 同构）：

```json
{
  "version": 2,
  "course": "计算机网络",
  "items": [
    { "q": "OSI 参考模型共分为几层", "answer": "7", "type": "填空", "course": "计算机网络" },
    { "q": "以下哪些属于面向对象的三大基本特征", "answer": "ABC", "type": "多选" },
    { "q": "线程是 CPU 调度的最小单位", "answer": "对", "type": "判断" }
  ]
}
```

**文本**：

```
题目：二进制的基数是
答案：B

题目：HTTP 默认端口是
答案：80
类型：填空
```

答案宽容：`A` / `ABC` / `A,C` / `对` / `正确` / `T` / 选项原文 / 填空多空 `原子性|一致性`。

匹配流程：归一化（全角转半角、去题号、去 `【单选题】`、去标点空格）→ 先本课程、再全局 → 精确命中 → Dice 二元组相似度（阈值 `0.82` 可调）→ 长度差超 45% 剪枝。

---

## 目录结构

```
cx-helper/
├── manifest.json                  MV3 清单（v1.5.5）
├── icons/
├── data/
│   ├── bank.seed.json             种子题库（100 条）
│   └── bank.sample.json           格式示例
├── dist/cx-helper.user.js         Tampermonkey 单文件
├── src/
│   ├── background.js              AI 批量代答、外部题库代理、隔离世界跨帧中继
│   ├── shared/defaults.js         默认配置 + 六家服务商预设
│   ├── content/
│   │   ├── boot.js                入口、指令总线、批量采集续跑
│   │   ├── core/util.js           DOM/归一化/相似度/存储/URL 校验/跨 frame 通信
│   │   ├── core/config.js         深度合并 + 热同步（内容脚本剥离明文密钥）
│   │   ├── core/bank.js           课程分库 + 匹配 + 导入导出
│   │   ├── core/solver.js         三通道调度（题库 → 外部 → AI 批量）
│   │   ├── modules/video.js       视频与弹窗题
│   │   ├── modules/quiz.js        测验/作业/考试（两遍求解 + 考试守卫 + 复核定位）
│   │   ├── modules/collector.js   单页采集 + 整门课批量队列
│   │   ├── modules/nav.js         自动下一节
│   │   ├── modules/reader.js      阅读任务点
│   │   └── ui/panel.js|panel.css  悬浮面板（含复核清单）
│   └── popup/                     设置页（popup + options 同页）
└── tools/
    ├── build-userscript.mjs       构建/校验 dist/cx-helper.user.js
    ├── make_icons.mjs
    ├── selftest.mjs               DOM 垫片自检 + 183 条断言
    ├── validate.mjs               manifest 与引用文件安全校验
    ├── preview-popup.html         设置页 400px 预览
    ├── preview-popup-seeded.html  带示例题库的截图版
    └── preview-panel.html         面板预览（含考试复核）
```

---

## 自检

```bash
node tools/validate.mjs && node tools/selftest.mjs
```

```
manifest 校验通过：0 error / 0 warn
LOAD  ok   …12 个模块全部加载
ok    种子题库 ≥100 条 / 无重复 / 字段完整 / 题型合法
ok    solver 走本地题库 → 80 / 容错题号 / 未命中 null / 缓存复用
ok    课程分组数 = 3 / activeCount 随停用下降
ok    停用课程后不匹配 / 其他课程不受影响 / 未分类恒可用
ok    按课程导出只含该课 / 优先取当前课程答案
ok    exam 页面识别 / 作业页不误判为考试
ok    record 新增 added / 同答案 same / 异答案 conflict
ok    旧答案未被静默覆盖 → 采用新答案后更新
ok    force 直接覆盖（采集器权威）
ok    导入冲突保留旧答案 / preferNew 覆盖旧答案
ok    待办写入去重 / 按 workId 去重 / 采集成功移出 / 清空
ok    mapAnswer 字母命中 / 文本兜底 / 无字母按位置 / 判断题语义
──── 结果 ────
模块加载：12/12    断言通过：183/183
```

`selftest.mjs` 先把 `boot.js` 的异步初始化 flush 掉再跑断言（否则 `bank.load()` 会覆盖测试数据），题库、课程过滤、冲突、待办、考试判定都是真跑逻辑，不是 mock。

---

## 调参建议

- **倍速** `1.25–1.5` 最稳，`2.5x` 以上部分课程判异常。
- **首次用新课程**先关「答完自动提交」，跑一遍看命中率，再打开。
- **考试页**：守卫保持开启；`exam.autoAnswer` 关掉可退化成「只看不答」。
- **批量题数**：DeepSeek 6–8 题/次最优；4k 上下文模型降到 3–4。
- **超时**：校园网慢就把 `ai.timeoutMs` 从 30000 提到 45000。
- **模糊阈值**：改写多→0.75；答非所问→0.88。
- **批量采集**：一次别超 60 页（`collector.batchMaxPages`），页间有 1.8s 渲染等待，别手动接管浏览器。

---

## 常见问题

**Q：考试页会不会自己交卷？** 守卫开启时不会：`Q.tick` 在 `exam && guard` 分支只写复核状态、不触发 `submit`。

**Q：复核清单点了没反应？** 清单在顶层，题目在子 frame：点击走 `CXP.broadcast` 递归 postMessage，子 frame 收到 `cmd:scroll` 后调 `quiz.scrollTo`。若课程页把题目放在跨域更深层，只会日志提示而不会误跳。

**Q：批量采集中途停了怎么办？** 队列在 storage 里，回列表页重新点「批量采集」会重建；也可以手动打开某个回看页点「抓答案」单页采。

**Q：导入的题库全变成一门课了？** 检查是否在「本次导入归入课程」里填了值——它的优先级最高，会覆盖 JSON 里的 `course`。留空即用 JSON 或文件名。

**Q：为什么导入了答案却没生效？** 大概率命中了冲突保护：同题答案不一致时默认保留旧答案。去设置页「题库冲突」逐条「用新」，或勾上「答案冲突时采用新答案」再导一次。

**Q：待办一直清不掉？** 重跑时那一页仍然没有「正确答案」（老师还没批改），插件会保留并累加 `tries`；确实不想追就手动点「删」。

**Q：DeepSeek 报 401/402？** Key 错或余额不足。**报超时？** 确认 baseUrl 带 `/v1`，并给过域名授权。

**Q：弹窗题答完视频还停着？** 点一次播放即可，插件随后接管；下一题正常。

**Q：面板点「设置」没反应？**

1.5.4 起为防止设置页被网页点击劫持，已将 `src/popup/*` 移出 `web_accessible_resources`，面板「设置」按钮统一经由扩展后台 `cx_open_options`（`chrome.runtime.openOptionsPage` → `chrome.tabs.create` 兜底）安全打开。

如果**同时**满足这些现象：设置点了没反应、AI 不工作、抓到的题重启后丢失 ——说明**扩展上下文已失效**：你 reload 了扩展但课程页没刷新。面板顶部会出现红条：

![扩展上下文失效提示](docs/stale.png)

点「刷新页面」即可恢复（`F5` 同理）。也可以直接点浏览器工具栏上的扩展图标，或右键扩展图标 →「选项」打开设置页。

**Q：改了代码 / 装了新版本，但行为没变、日志文案还是旧的？**

`F5` 只刷新网页，**不会**让浏览器重新读取扩展目录。必须在 `edge://extensions` 里对 CX Helper 点 **↻ 重新加载**，再回课程页按 F5。

1.4.6 起可以一眼确认：面板标题栏显示当前运行版本，例如 `CX Helper xeit v1.4.6`。启动日志也会写：

```
CX Helper v1.4.6 启动（扩展清单 v1.4.6）· mooc1.chaoxing.com/mycourse/studentstudy · 章节学习页
```

两者不一致时会多一条红字：`页面代码 v1.4.5 与扩展清单 v1.4.6 不一致，请在 edge://extensions 点「重新加载」后再刷新本页`。

**Q：日志里写「跳过课件投屏窗口」，PPT 一篇都不翻？**

1.5.1 修掉了。内容脚本其实**运行在 `pan-yz` 那个 iframe 内部**，它自己的 DOM 是能操作的；1.4.4 的 `isAuxFrame()` 本意只是"别接管那里的 `<video>`"，却把整个 frame 屏蔽了，于是唯一能驱动 PPT 的地方被关掉。现在：

- `isDocFrame()` 识别 `pan-yz` / `m-screen` 帧并放行文档模块
- 该帧内**仍然不接管 `<video>`**，只做 PPT 翻页
- 没有可用的翻页按钮时，查看器帧每次仅补发 `ArrowRight`
- 日志改为 `课件/文档窗口（…）：不接管其中的 <video>，PPT 翻页交给文档模块`

**Q：PPT / 文档类任务点不会自己往下走？**

1.5.0 修掉了。旧版 `reader.js` 靠 URL 关键字（`pdf|ppt|doc`）判断，而课件地址是 `pan-yz.chaoxing.com/m-screen/v2/file_<id>`，一个关键字都不含 → 模块从未启动。

现在改为**按页面内容判断**，并且默认开启：

- 检测 `iframe[src*="pan-yz|m-screen|office|pdf|viewer"]` 或可滚容器
- 每次滚动 240px（原来是 12px，一页 PPT 都翻不完）
- 滚到底后点击文档区域内可用的「下一页」或「下一张」，两次点击至少间隔 2.5 秒

设置页可调：`reader.autoScroll`、`reader.scrollStep`。

**Q：章节做完了不自动下一节？**

1.5.0 起不再只依赖"视频播完"。`nav.watchDone()` 每 3 秒检查：本页所有 `.ans-attach-ct/.ans-job` 都含「任务点已完成」时切下一节；没有任务点容器时看页面文案。进页面先等 4 秒，避免瞬间连跳。

日志会写 `本页任务点已全部完成，准备切下一节`。

**Q：怎么知道插件在本页到底看到了什么？**

面板点 **「扫描本页」**，日志会输出：

```
[扫描] 页面：study · mooc1.chaoxing.com/mycourse/studentstudy?chapterId=...
[扫描] iframe：pan-yz.chaoxing.com/m-screen/v2/file_9543e1...（跨域，只能外层驱动）
[扫描] 可滚容器：div.docArea 320/1860 | div.content 0/640
[扫描] 任务点块：3 个，其中已完成 1 个
[扫描] 翻页按钮：「下一页」a.nextPage
```

把这几行发我，就能精确知道该改哪里。

**Q：题库里的答案是错的 / 题干答案错配怎么办？**

1.4.9 起不用逐门取消勾选了：设置页「课程题库」区顶部有 **`启用本地题库`** 开关，关掉后本地题库完全不参与匹配，链路直接变成「外部题库 → AI」。

配套的 AI 配置（设置页「AI 兜底答题」）：

| 字段 | DeepSeek 填法 |
|---|---|
| 启用 | ✅ 勾上 |
| 服务商 | `DeepSeek`（选中后会自动填好下面两项） |
| Base URL | `https://api.deepseek.com/v1` |
| API Key | `sk-...`（在 platform.deepseek.com 创建） |
| 模型 | `deepseek-chat` |
| 每批合并题数 | `6`（越小越准、越费请求；越大越省 token） |

填完点 **「测试连通」**。启动时也会体检，Key 空着会直接在面板打红字：

```
AI 已开启但 API Key 为空：题目只会在本地题库/外部题库里找，未命中就直接跳过。
提示：本地题库仍参与匹配，题库里的错误答案会优先于 AI。题库内容不可靠时，把「启用本地题库」关掉
```

**Q：填空题还是写不进去？**

1.4.8 按社区实现（[回填助手](https://scriptcat.org/zh-CN/script-show-page/9284)、[学神助手](https://greasyfork.org/ru/scripts/585106)、[chaoxing-ai-assistant](https://github.com/zhu-hailin/chaoxing-ai-assistant/pull/6)）重写了写入：

- **原生 value setter**：绕过 React/Vue 受控组件对 `el.value =` 的拦截
- **原生 getter 回读**：框架吞掉值时仍能校验成功
- 事件序列 `input → change → keyup → blur`
- 富文本 `execCommand('insertText')`，含 iframe 内的 UEditor
- 空位选择器覆盖 `.fillAnswer`、`.blankList2`、`[data-editorindex]`、`.tkInput` 等

失败时日志会一次打全，把这三行发我即可对症：

```
[填空] 容器内没有可写入的输入框（input=0 textarea=0 contenteditable=0 iframe=0）
[填空] 整页：input=0 textarea=0 contenteditable=0 iframe=0
[填空] 结构：li.questionLi 子节点[div.Zy_TItle, ul.Zy_ulTop, div.Py_answer]
```

`结构` 那行直接暴露该皮肤的 DOM 形状（`tag.class` 链），不用再猜。

**Q：填空题答案取到了，但空里还是白的？**

1.4.7 修掉了。以前只认可见的 `input[type=text]`，遇到富文本填空（`contenteditable`）或答题区在题目容器外层时就找不到输入框，直接判"写入失败"。现在：

- 识别 `input` / `textarea` / `contenteditable` / `.tkInput` 等多种形态
- 富文本用 `textContent` + `input`/`change`/`keyup` 事件写入
- 写完**回读校验**，读不回来才算失败
- "已作答"判定用同一套识别，所以填空写进去能正常计入进度、正常触发提交

如果日志出现：

```
[填空] 没找到可写入的输入框（容器内 input=0 textarea=0 contenteditable=0）
[填空] 整页输入框数：input=0 textarea=0 contenteditable=0（若整页为 0，说明这不是真正的输入框）
```

说明这套皮肤不是用输入框承载答案（可能是画布/自绘编辑器），把这两行发我，我按你的 DOM 再加一种写入策略。

**Q：两个视频之间来回跳 / 一直抢播放？**

1.4.5 修掉了。章节页常有**两个** `<video>`：上方任务点视频、下方 PPT 课件播放器。以前两个都会被驱动（强制播放 + 1.5x + 暂停续播），互相抢焦点。现在：

- **粘性选择**：接管一个就不再换，除非它从 DOM 里消失
- **任务点判定**：容器附近有 `任务点 / 观看时长 / 完成条件` 文案才算任务点视频
- **只驱动任务点视频**（`只驱动任务点视频`，默认开）：另一个只静音，不改倍速、不强制播放
- 日志会明确写 `已接管 <video>（任务点视频）` 或 `（非任务点：只静音，不驱动播放/倍速）`，一眼看出有没有认错

如果你的页面一个都不是任务点（插件判断不出来），临时关掉「只驱动任务点视频」即可恢复旧行为。

**Q：界面自己乱跳 / 跳到别的章节？**

1.4.4 修掉了。原因是学习通把「课件投屏」放在 `pan-yz.chaoxing.com/m-screen/…`，那里也有一个 `<video>`，插件以前会接管它，它播完就向顶层发「下一节」，于是页面滚动并跳章。现在：

- 投屏/屏幕共享窗口一律不接管（日志会写「跳过课件投屏窗口」）
- 只有命中任务点播放器特征的视频才算"任务点视频"，泛型 `<video>` 只做播放控制
- 循环播放、短于「切章的最短视频时长」（默认 10 秒）的视频不切章
- 自动切章只在章节学习页生效，考试/作业页直接忽略
- 切章不再 `scrollIntoView`，页面不会被拽到按钮位置

如果还跳，看面板日志确认是哪一类：`跳过课件投屏窗口` / `这个 <video> 不是任务点播放器` / `当前不是章节学习页`。

**Q：视频播完不自动下一节？**

1.4.2 起不再"点一次就放弃"：失败会自动重试（默认 4 次、间隔 5 秒），面板状态栏显示 `下一节重试 2/4`。按日志分流：

| 日志 | 原因 | 处理 |
| --- | --- | --- |
| `没找到「下一节」入口` | 不在章节列表页，或改版换了位置 | 改 `nav.js` 的 `NEXT_SELECTORS` |
| `点击后页面没有变化` | 有遮罩拦着 / 章节被锁定（前置任务点没完成平台不让跳） | 手动完成前置任务点 |
| `连续失败 N 次，暂时放弃` | 已放弃，5 分钟内不再自动尝试 | 手动切一节即恢复 |

弱网或慢机器可把「重试间隔」调到 8000 以上；靠目录兜底时确认右侧目录已展开（插件会尝试自动展开）。

**Q：答完不自动提交？**

提交判定看的是**页面真实状态**（每题是否真的选了/填了）。按日志分流：

- `仍有 N 题未作答（第 x、y 题）` → 这几题题库没命中、AI 也没开。开 DeepSeek，或勾上「即使有未答题目也提交」
- `未找到提交按钮` → 该页是练习页没有提交入口，或按钮改版（看 `quiz.js` 的 `SUBMIT_SELECTORS`）
- `点击提交后没检测到成功标记` → 还有必填项没填，或确认弹窗没点到；之后每轮自动重试，最多 3 次
- 默认「有未答题目时不提交」是关键阀，想强制提交就勾「即使有未答题目也提交」

每轮只补「当前仍未作答」的题，所以晚渲染出来的题、你手动补了一半的题，下一轮都会接上，不需要刷新页面。

---

## 安装状态监控

装好之后想确认"扩展到底有没有真正跑起来、题库导没导、Key 填没填"，不用开 DevTools：

```bash
node tools/browser-status.mjs          # 单次报告
node tools/browser-status.mjs --watch  # 每 5 秒轮询，只打印变化
node tools/browser-status.mjs --json   # 机器可读
```

它只读，不动任何文件。输出示例：

```
浏览器 : Microsoft Edge / Default
名称   : CX Helper · 学习通网课助手（xeit 出品）  v1.5.5
状态   : ✓ 已启用
ID     : clmnmdkhjdacieefnmcfdjhbgpaneaeo  （与本仓库路径一致）
后台   : service worker 已启动过
站点权限: *://*.chaoxing.com/*  *://*.fanya.chaoxing.com/*  https://api.deepseek.com/*

配置存储: …\Local Extension Settings\clmnmd…\ 
  已写入 : cx_cfg
  关键项 : AI 已启用 · deepseek/deepseek-chat · Key 未填
           倍速 2x · 考试守卫 开

待完善 : 题库未导入 / DeepSeek Key 未填
```

原理（不装任何依赖）：

1. 未打包扩展的 ID = `SHA256(UTF-16LE 绝对路径)` 前 16 字节映射到 `a–p`，脚本据此算出"本仓库应该对应哪个 ID"；
2. 到 `Secure Preferences.extensions.settings` 里按**路径**认领条目，读启用状态、安装时间、已授予的 host 权限、service worker 是否启动过；
3. 再读 `Local Extension Settings/<id>` 的 LevelDB 日志，统计已写入哪些 key，并用括号配对把 `ai / video / exam` 配置片段还原出来（API Key 只报"已填/未填"，不打印值）。

## 版本记录

完整变更记录见 [CHANGELOG.md](CHANGELOG.md)。

- `1.5.5` 提交确认链路修复（跨 frame 顶层确认框代理 + 确认弹窗容器白名单）、学习通内联字体反爬明文还原、设置页运行日志看板（实时汇总页面与后台日志、级别筛选、搜索、脱敏、导出）、AI 兜底「拉取模型」下拉（自动标记翻译/向量/语音等不可答题模型）、悬浮窗八向缩放与拖拽性能优化、悬浮窗一键暂停键；修复 `Cannot access 'questions' before initialization` TDZ 崩溃与服务商 400（`role must be in [user, assistant]`）自动降级重试；自检 231 条断言。
- `1.5.4` 防御性安全加固、权限收窄、稳定性与构建工具链修复（移除 `browser-status.mjs --json` 原始存储转储、禁止扩展失败降级宿主 `localStorage`、密钥独立存储 `cx_secrets`、油猴 `GM_getValue/GM_setValue` 沙箱、隔离世界跨帧通信与白名单、收窄权限与防点击劫持、发布脚本与 CI 同步校验；自检 183 条断言）。
- `1.5.3` 深度排障修复：mooc2 选中态、顶层面板状态同步、防误提交、AI/题库健壮性与跨 iframe 采集。
- `1.4.0` 公开发行版：全线 xeit 品牌化（面板 / 设置页 / userscript 头 / 包名与作者）、新增 `tools/browser-status.mjs` 安装状态监控（路径→ID 反算、权限与 service worker 检查、storage 配置还原）、MIT License、GitHub Actions CI、CHANGELOG。
- `1.3.0` 采集待办（未批改页面自动记录、重跑补采、按 workId 去重）、题库冲突检测（force/冲突双策略、逐条与批量裁决、导出）、复核清单「依次跳转 + 全部标黄」；题库热重载（其它上下文改动即时生效）；自检扩到 49 条断言。
- `1.2.0` 考试守卫 + 复核清单、课程题库（分组/启停/单独导出）、整门课批量采集（导航队列，跨子域续跑）。
- `1.1.0` 三通道答题（本地/外部/DeepSeek 批量）、六家服务商预设、回看页答案采集、种子题库 100 条。
- `1.0.0` 自研首版：视频五件套、弹窗题、章节测验、自动下一节、悬浮面板、userscript 构建。

## 开发

```bash
node tools/selftest.mjs            # 逻辑自检（DOM 垫片 + 183 条断言）
node tools/validate.mjs            # manifest 与安全/引用文件校验
node tools/build-userscript.mjs    # 生成 dist/cx-helper.user.js
node tools/build-userscript.mjs --check  # 校验 dist 与源码同步
node tools/make_icons.mjs          # 生成 icons/*.png（纯标准库）
node tools/browser-status.mjs      # 浏览器安装状态监控（绝不输出密钥原文）
node tools/push-api.mjs            # git 传输不通时用 API 推送（GITHUB_TOKEN=xxx）
```

`git push` 报 `RPC failed` / `Connection was reset` / 连不上 443、但 `api.github.com` 能通时（校园网、代理、运营商常见），改用：

```bash
GITHUB_TOKEN=xxx node tools/push-api.mjs --dry-run   # 先看会推哪些文件
GITHUB_TOKEN=xxx node tools/push-api.mjs             # 实际推送
```

它按 `git ls-tree -r -z HEAD` 与远端 tree 比对，保留真实文件模式，只上传内容有变化的 blob，删除也同步，不会覆盖远端其它文件。

改选择器只动三处：`video.js` 的 `VIDEO_SELECTORS / PLAY_SELECTORS / QUIZ_SELECTORS`、`quiz.js` 的 `Q_SELECTORS`、`nav.js` 的 `NEXT_SELECTORS`。

CI（`.github/workflows/ci.yml`）在每次 push 跑 `validate` + `selftest` + `dist/` 同步校验，断言不全绿不会过。

## License

MIT © 2026 [xeit](https://github.com/hl243163-rgb)

本项目是一个浏览器端自动化工具，用于个人学习与技术研究；请自行判断在所在学校与平台规则下的使用范围。

