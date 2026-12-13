# Changelog

本项目遵循语义化版本（`主.次.修订`）。所有时间均为本地发布日。

## 1.4.4 · 修复「界面乱跳」

**症状**：章节页里画面/滚动位置会自己跳，有时甚至跳到别的章节。

**根因**：学习通把「课件投屏」放在独立子域（`pan-yz.chaoxing.com/m-screen/…`），那里也有一个 `<video>`。插件原来用泛型 `video` 选择器接管了**所有** `<video>`，投屏视频播完就向顶层发「下一节」指令；顶层据此滚动定位并点击「下一节」——看起来就是界面乱跳、章节被跳过。

**修复**

- 新增辅助窗口识别 `isAuxFrame()`：`pan-yz.*` 子域与含 `m-screen / screenshot` 的路径一律不接管，日志说明「跳过课件投屏窗口」
- 视频选择拆成两档：命中任务点播放器特征（`#video_html5_api`、`.vjs-tech`、`#video video`、`.ans-video video` 等）的才算 `strong`；泛型 `<video>` 只做播放控制，**永不触发切章**
- 新增 `canNavigate()` 门禁：非 strong、`loop` 循环播放、时长低于 `video.minTaskDurationSec`（默认 10 秒）都不切章
- 自动切章只认章节学习页（`pageKind() === 'study'`）；考试页/作业页收到 `video-ended` 直接忽略并记日志
- **去掉 nav 里的 `scrollIntoView`**：它会把页面滚到「下一节」按钮处，是"乱跳"的直接观感来源；DOM `click()` 不要求元素可见
- 跳过片头改为**每个视频只跳一次**（`V.skipKey`），避免反复 seek 导致进度来回蹦
- 「已接管 `<video>`」日志补充类型与时长：`（任务点播放器，时长 4:47）` / `（通用视频，不触发切章，时长 0:12）`

**新增配置**：`video.minTaskDurationSec`（默认 10）

**测试**：75 → 85 条断言（辅助窗口识别、strong/泛型判定、循环与过短视频门禁、非学习页拒绝切章）

## 1.4.3 · 修复「设置页打不开」，并把扩展上下文失效变可见

**症状**：面板里点「设置」毫无反应，其它按钮（抓答案、批量采集）都正常。

**根因**：扩展被重新加载/升级后，已经打开的页面失去扩展上下文——`chrome.runtime.sendMessage` 抛 `Extension context invalidated`。面板里的纯 JS 功能（日志、答题、采集）照旧能用，任何走 `chrome.*` 的动作（开设置、AI、storage 落盘）全部静默失败。

**修复**

- 设置页改为**双通道**：先同步 `window.open(chrome-extension://<id>/src/popup/popup.html)`（保住用户手势、不依赖 service worker），被拦截再走后台 `openOptionsPage`；后台再失败则 `tabs.create` 兜底
- `manifest.web_accessible_resources` 放行 `src/popup/*`，让上面这条直开通道成立
- 加载时记住 `chrome.runtime.id`，即使上下文失效也能拼出设置页地址
- 新增 `CXP.ensureFresh()`：对比 `chrome.runtime.getManifest().version` 与页面内的 `CXP.VERSION`，不一致或调用抛错即判定失效
- 面板顶部出现红色横幅：`插件已升级到 vX，本页仍运行 vY；点右侧刷新后即可正常使用`，带「刷新页面」按钮（见 `docs/stale.png`）
- `CXP.send()` 捕获失效异常并调用 `markStale()`，日志里明确写「请按 F5 刷新本页」，不再静默
- 设置页真打不开时，日志直接给出可复制的 `chrome-extension://…` 地址与「右键图标 → 选项」的手动路径

**测试**

- 自检 69 → 75 条：非扩展环境不误报失效、`settingsUrl` 不抛异常、`markStale` 记录原因且只记第一次（防刷屏）

## 1.4.2 · 修复「有时不自动下一节 / 有时不自动提交」

两个症状同源：都是**单次触发、失败不重试**，一次没点成功就永久停住。这一版把两处都改成可自愈的状态机。

**自动下一节**

- 引入幂等登记 + 重试：`nav.request()` 只登记一次，`nav.tick()` 每 2 秒检查，失败按 `retryDelayMs`（默认 5s）重试，最多 `maxRetries`（默认 4）次
- 去掉 `doneKey` 一次性锁死：视频停在结尾时每 60s 允许再来一轮，nav 放弃后 5 分钟内不再骚扰
- 点击前会关掉拦截点击的遮罩（"任务点已完成 / 我知道了 / 继续学习"），只认弹窗容器内的按钮，不误点业务按钮
- 判断"真的切走了"改为四要素快照（URL + 目录激活项 + 章节标题 + 视频源），比原来只看 URL 更可靠
- `maxPerHour` 改为**最近一小时滑动窗口**，原来的实现是"本页累计 60 次"且永不重置
- 目录兜底会先展开折叠的章节再找下一个；新增 `#nextBtn / .next_btn / .nextBtn` 选择器
- 面板状态栏显示 `下一节重试 2/4`

**自动提交**

- 提交门槛改为**以 DOM 为准**：新增 `quiz.progress()` 直接统计每题是否真的选了/填了，不再用插件自己的记账
- 每轮只补**当前仍未作答**的题：题库没命中的、晚渲染出来的、用户手动补了一半的，下一轮都能接上（原来 `Q.done` 一次性，扫过一次就不再扫）
- 还有未答题时先**等** `submitWaitSeconds`（默认 20 秒），期间每分钟复查；等不到再按设置决定提不提交
- 提交后**验证结果**（提交成功 / 已提交 / 查看结果等文案），失败则下一轮自动重试，最多 3 次
- 提交按钮选择器扩到 `#submitBtn / .submitBtn / #submit / .tiJiao` 等，并支持二次确认弹窗（`确定/确认/交卷`）

**新增配置**

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `nav.maxRetries` | 4 | 切换失败重试次数 |
| `nav.retryDelayMs` | 5000 | 重试间隔 |
| `quiz.submitWaitSeconds` | 20 | 未答完时最多等多久 |

**测试**

- 自检 55 → 69 条：新增导航状态机（幂等登记、重试上限、开关联动）与提交策略（无按钮不假装成功、未被误判为已提交）

## 1.4.1 · 修复「有题不答」与新增立即提交

**修复**
- **选项识别降级链**：旧版只认 `input[type=radio]`，新版泛雅把 A/B/C/D 渲染成纯 `div` 行时识别为 0 个选项，导致每题都报 `[未写入] 答案与选项不匹配`。现在按 `input → .answerBg → .answerList li → ul.Zy_ulTop li → ul > li` 五级降级，任一级拿到 ≥2 个带字母的选项即采用。
- **字母缺失兜底**：皮肤不渲染 `A、B、` 前缀时，`mapAnswer` 会按 `A=0,B=1…` 位置映射，不再直接把答案丢掉。
- **点击策略**：先点整行（div 皮肤靠容器事件），再点 `input`，最后强制 `checked` 并派发 `input/change`；并用 `checked / class 含 active|on|selected` 双重判断「是否选中」。
- **题干污染**：题目容器把选项一起包进去时，在第一个 ` A、` 处截断，避免拿整段去查题库导致错配。
- **日志可诊断**：未写入时打印答案、识别到的选项字母与数量；选项数为 0 时明确提示结构变更。

**新增**
- **立即提交**：面板底部新增按钮（3×2 布局），广播到所有 frame 后由持有题目的那层执行 `Q.submit()`，不看自动提交开关。
- **配置项** `quiz.submitAnyway`：即使有未答题目也自动提交，覆盖 `submitOnlyWhenSolved`。
- 提交按钮选择器扩到 `#submitBtn / .submitBtn / .btnSubmit / .tiJiao / a[onclick*=submit]`，文本兜底增加「提交答案 / 交卷 / 立即提交」。

**测试**
- 自检扩到 55 条断言（新增 mapAnswer 字母命中、文本兜底、无字母按位置、判断题语义、空选项）。

## 1.4.0 · 首个公开发行版

**品牌**
- 全线 xeit 品牌化：包名 `CX Helper · 学习通网课助手（xeit 出品）`、`author: xeit`、面板与设置页加 `xeit` 标记、userscript 头补齐 `@author / @license / @homepageURL / @supportURL`。
- 新增 `LICENSE`（MIT）、`CHANGELOG.md`、`.github/workflows/ci.yml`。

**新增**
- `tools/browser-status.mjs`：浏览器安装状态监控。按 UTF-16LE 路径反算未打包扩展 ID，读取 `Secure Preferences` 判定启用状态、授予的 host 权限、service worker 是否启动；再解析 `Local Extension Settings` 的 LevelDB 日志，还原 `ai / video / exam` 配置并统计已写入的 storage key。支持 `--json` 与 `--watch`。
- README 增加徽章、目录、截图分区、开发说明与 License 段。

## 1.3.0

- 采集待办：批量采集遇到「未批改」页面自动写入 `cx_todo`（按 `workId` 去重、记录 `tries`），支持「重跑待办」补采，采集成功自动移出。
- 题库冲突（版本 diff）：`bank.record()` 增加 `force` 语义——采集器权威覆盖，AI/外部/导入写入异答案时进 `cx_conflicts`，设置页可逐条「用新/留旧」或批量裁决、可导出。
- 复核清单增强：`依次 1/N` 轮转跳转 + `全部标黄` 一次性标记未答题；清单按签名比对，无变化不重建 DOM。
- 题库热重载：监听 `chrome.storage.onChanged`，设置页裁决后课程页 1.2s 内重载题库。
- 自检扩到 49 条断言（新增冲突、待办、课程过滤、考试判定）。

## 1.2.0

- 考试守卫：识别考试页，作答但拦截自动交卷；面板弹出「考试复核」清单，条目可点击定位（跨 iframe 广播）。
- 课程题库：题目带 `course`，支持分组统计、单课启停、单课导出/删除；匹配时先本课程、再全局。
- 批量采集：列表页启动，导航队列逐页遍历回看页，队列存 storage，跨子域续跑，完成后回列表页。

## 1.1.0

- 三通道答题：本地题库 → 外部题库接口（TikuAdapter/8060 协议）→ DeepSeek（OpenAI 兼容）批量兜底。
- 六家服务商预设（DeepSeek / OpenAI / 智谱 / Kimi / 通义 / 自定义），JSON 模式 + 超时 + 429/5xx 重试。
- 回看页答案采集、种子题库 100 条。

## 1.0.0

- 自研首版：视频自动播放/静音/倍速/续播、视频弹窗题、章节测验自动作答、自动下一节、悬浮面板、题库导入导出、userscript 构建与无浏览器自检。
