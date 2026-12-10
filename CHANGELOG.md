# Changelog

本项目遵循语义化版本（`主.次.修订`）。所有时间均为本地发布日。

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
