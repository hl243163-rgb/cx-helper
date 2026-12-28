/* CX Helper · 默认配置（content script / popup / service worker 共用） */
(function (root) {
  const DEFAULT_CFG = {
    enabled: true,

    /* 暂停开关：true = 停掉一切自动化（视频播放/答题/提交/切章），手动按钮仍可用；
       状态写入配置，刷新页面与下次打开都保持暂停 */
    paused: false,

    video: {
      autoPlay: true,        // 自动播放 / 暂停续播
      muted: true,           // 自动静音
      speed: 1.5,            // 播放倍速
      resumeOnPause: true,   // 被误暂停后自动恢复
      quizAuto: true,        // 视频内弹窗题自动作答
      guessOnMiss: false,    // 题库未命中时盲猜
      skipIntroSec: 0,       // 跳过片头秒数（每个视频只跳一次）
      minTaskDurationSec: 10, // 短于这个时长的视频不触发"播完切下一节"
      onlyTaskPoint: true     // 只驱动任务点视频；页面上的课件/投屏播放器只静音不干预
    },

    nav: {
      autoNext: true,        // 视频结束自动下一节
      delayMs: 6000,         // 两次自动切换的最小间隔
      maxPerHour: 60,        // 最近一小时内最多切换多少次
      maxRetries: 4,         // 单次切换失败后的重试次数
      retryDelayMs: 5000     // 重试间隔
    },

    quiz: {
      autoAnswer: true,          // 章节测验/作业自动答题
      autoSubmit: true,          // 答完自动提交
      submitDelayMs: 1200,       // 提交前等待
      submitOnlyWhenSolved: true,// 有未答题目时不自动提交
      submitAnyway: false,       // 例外：即使有未答题目也提交（覆盖上一条）
      submitWaitSeconds: 20      // 还有未答题时最多等多少秒，等不到再决定提不提交
    },

    /* 考试页：默认只作答不提交，强制人工复核 */
    exam: {
      guard: true,        // 考试页拦截自动提交
      autoAnswer: true    // 考试页是否也自动作答（关掉则只提示不动手）
    },

    collector: {
      batchMaxPages: 60   // 批量采集一次最多遍历的回看页数
    },

    bank: {
      enabled: true,      // 关掉 = 本地题库完全不参与匹配，全部交给外部题库/AI
      preferNew: false    // 导入时答案冲突：true=用新答案覆盖，false=保留旧答案并记冲突
    },

    reader: {
      autoScroll: true,    // 文档/PPT 任务点：自动滚动 + 到底后点翻页
      scrollStep: 240      // 每次滚动像素（原 12 太慢，PPT 一页都翻不完）
    },

    /* AI 兜底：默认指向 DeepSeek，填 Key 即可用 */
    ai: {
      enabled: false,
      provider: 'deepseek',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: '',
      model: 'deepseek-chat',
      batchSize: 6,        // 单次请求合并的题目数（省 token）
      temperature: 0,
      timeoutMs: 30000,
      jsonMode: true       // 支持 response_format=json_object 的模型走 JSON 模式
    },

    /* 外部题库接口：TikuAdapter / 8060 一类适配器，POST 拿答案 */
    tiku: {
      enabled: false,
      url: 'http://127.0.0.1:8060/adapter-service/search',
      method: 'POST',
      headers: '{"Content-Type":"application/json"}',
      body: '{"question":"{{q}}","type":"{{type}}"}',
      timeoutMs: 6000
    },

    fuzzyThreshold: 0.82,   // 题库模糊匹配阈值
    /* 悬浮面板：width / height 为 0 表示用样式表默认尺寸（自动高度） */
    panel: { visible: true, width: 0, height: 0 }
  };

  /* OpenAI 兼容服务预设：选了就自动带出 baseUrl + model */
  const PROVIDERS = {
    deepseek: { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
    zhipu: { label: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
    moonshot: { label: 'Kimi 月之暗面', baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
    qwen: { label: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
    custom: { label: '自定义 / 中转', baseUrl: '', model: '' }
  };

  root.CX_DEFAULTS = DEFAULT_CFG;
  root.CX_PROVIDERS = PROVIDERS;
  if (root.CXP) {
    root.CXP.DEFAULTS = DEFAULT_CFG;
    root.CXP.PROVIDERS = PROVIDERS;
  }
})(typeof window !== 'undefined' ? window : self);
