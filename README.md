# App Store 分析工具

> 把真实 App Store 用户评价，转化为可执行的产品计划 —— 一条全程**可追溯**的决策链：
> `评价 → 清洗 → 动态分类 → 问题发现 → 版本规划 → PRD → 测试用例 → 追溯验证`

**App Store 分析工具**是一个跨平台（Windows / macOS）桌面应用，用「vibe coding」方式完成整个产品分析工作流：收集数据、清理与分析评价、摘要产品需求、规划版本、设计测试用例，并把分析流程产品化为可交互体验。

它不是爬虫，也不是关键词归类工具。核心是**模型驱动的语义分析**，从任意应用的真实用户评价中动态发现问题，并生成有据可依的需求与测试计划。

---

## ✨ 核心特性

- **一键分析**：输入任意美国 App Store 应用链接 + 分析目标，自动跑完 8 阶段流水线。
- **模型驱动（非硬编码）**：主题发现、问题整合、需求生成、测试用例生成均由 LLM 动态完成，不依赖任何应用特定的预设分类。
- **证据可追溯**：每条发现 → 需求 → 测试用例都带来源评价编号、样本数、置信度、矛盾证据；模型结论与确定性统计严格区分。
- **追溯链可视化**：桑基图展示 `发现 → 需求 → 测试用例` 全链路，验证结果（通过 / 修订 / 假设）透明呈现。
- **混合 LLM**：Claude API / DeepSeek（云端）+ Ollama（本地）自动切换，国内无翻墙也能用 DeepSeek 跑通。
- **数据导入**：支持从 JSON / CSV 导入评价，兼容面试官提供的未见数据集。
- **美观交互**：玻璃拟态 + 霓虹渐变，Framer Motion 动效，ECharts 图表。

---

## 🚀 快速开始

### 环境要求
- Node.js ≥ 20（推荐 22+）
- npm ≥ 10

### 1. 安装依赖
```bash
# 国内网络如遇 Electron 二进制下载失败，可指定镜像：
#   export ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
npm install
```

### 2. 配置模型（二选一或都配）

复制 `.env.example` 为 `.env`：

**云端（Claude API）**：
```bash
ANTHROPIC_API_KEY=sk-ant-...
```

**云端（DeepSeek）** —— 国内直连、无需翻墙、OpenAI 兼容，推荐国内环境：
```bash
DEEPSEEK_API_KEY=sk-...
DEEPSEEK_MODEL=deepseek-chat
DEEPSEEK_BASE_URL=https://api.deepseek.com
```

**本地（Ollama）** —— 无需密钥，先安装并启动 Ollama，拉取模型：
```bash
ollama pull llama3.1   # 或其他模型
ollama serve
```

> 选型策略：配置了 ANTHROPIC_API_KEY → 用云端 Claude；否则配置了 DEEPSEEK_API_KEY → 用 DeepSeek；否则探测本地 Ollama → 用本地模型；都不可用 → 明确报错，**绝不静默降级或伪造结果**。

### 3. 运行
```bash
npm run dev        # 开发模式（热更新）
npm start          # 预览构建产物
```

### 4. 打包桌面应用
```bash
npm run build:win   # Windows (.exe / NSIS 安装包)
npm run build:mac   # macOS (.dmg)
```

### 5. 运行测试（确定性层，无需网络/模型）
```bash
npm run typecheck   # 类型检查
npm test            # 冒烟测试：URL 解析 / 清洗去重 / 追溯验证
```

---

## 📥 数据采集方式（非爬虫）

评价数据来自 **Apple 官方 iTunes RSS 端点**，返回结构化 JSON，而非抓取页面可见内容：

```
https://itunes.apple.com/{country}/rss/customerreviews/page={n}/id={appId}/sortby=mostRecent/json
```

- 每页约 50 条，最多约 10 页（500 条），串行请求 + 每页 1s 间隔，遵守速率限制。
- 本评估要求评论数据来自**美国店**（`country=us`）。
- **已知限制**：RSS 仅提供最近约 500 条评论，不含订阅/付费明细。

### 离线缓存与样本数据

- 运行时采集结果自动落盘到 `data/cache/`（gitignore）。
- 已提交一份**真实采集**的样本 `data/samples/839285684.json`（500 条，采集于 2026-08-13），供面试官在无外网时查看真实结果。
- 缓存/样本数据带 `collectedAt` 时间戳，运行时会被标记 `cached=true`，**明确标识为缓存，不取代真实采集能力**。
- 刷新样本：`node scripts/collect-sample.mjs 839285684 us 10`

### 导入评价数据（JSON / CSV）

界面「选择文件」支持导入，绕过网络采集。期望字段：

| 字段 | 说明 | 必填 |
|------|------|------|
| `content` | 评价正文 | ✅ |
| `id` | 唯一标识 | 否（缺省自动生成） |
| `author` | 作者 | 否 |
| `title` | 标题 | 否 |
| `rating` | 评分 1-5 | 否 |
| `version` | 版本 | 否 |
| `date` | 日期 | 否 |
| `country` | 国家 | 否 |

---

## 🧭 项目结构

```
├── src/
│   ├── shared/          # 主进程与渲染进程共享的类型 + IPC 契约
│   ├── main/            # Electron 主进程（Node 后端）
│   │   ├── collector/   #   采集：URL 解析 / RSS / JSON-CSV 导入
│   │   ├── cleaner/     #   清洗：去重 / 归一化 / 统计（确定性）
│   │   ├── analyzer/    #   分析：动态分类 / 证据评估 / PRD / 测试用例 / 追溯验证（LLM）
│   │   ├── llm/         #   Provider 层：Claude API + Ollama 混合
│   │   ├── cache.ts     #   缓存读写
│   │   ├── pipeline.ts  #   8 阶段流水线编排
│   │   └── index.ts     #   主进程入口 + IPC
│   ├── preload/         # contextBridge 安全桥接
│   └── renderer/        # React 前端（Vite + Tailwind + Framer Motion + ECharts）
│       └── src/
│           ├── App.tsx
│           └── components/  # 输入面板 / 进度 / 总览 / 发现 / PRD / 测试用例 / 追溯 / 原始数据
├── data/
│   ├── samples/         # 提交到仓库的真实样本缓存（离线可看）
│   └── cache/           # 运行时缓存（gitignore）
├── scripts/collect-sample.mjs   # 样本采集脚本
├── CLAUDE.md            # 产品文档（完整设计）
└── .env.example         # 环境配置示例（无真实密钥）
```

---

## 🔬 分析方法论：为什么每阶段选「规则 / 统计 / 模型」

| 阶段 | 手段 | 理由 |
|------|------|------|
| 0 范围 | 规则 + 轻量 LLM | URL 解析用确定性正则；目标语义解析用 LLM |
| 1 采集 | **确定性规则** | 官方 RSS 结构化，无需语义 |
| 2 清洗/去重 | **确定性规则** | 去重、归一化可精确、可复现 |
| 3 分类/分析 | **LLM 模型驱动** | 核心语义任务，泛化到未见过的应用/评价 |
| 4 证据评估 | **统计 + LLM** | 计数/分布用统计；矛盾/不确定性判断用 LLM |
| 5/6 PRD/测试 | **LLM** | 需求与测试生成是语义任务 |
| 7 追溯验证 | **规则 + LLM 复核** | 引用完整性用规则校验；语义匹配用 LLM |

### 减少幻觉 / 无依据结论的措施

1. **结构化输出强制**：Claude 用工具调用 + JSON Schema；DeepSeek / Ollama 用 `response_format=json_object`（或 `format=json`）+ schema 注入提示词，字段缺失/类型错误直接判失败并重试。
2. **样本数由代码计算**：模型只能引用评价编号，`sampleCount` 由确定性代码统计，模型无法编造数字。
3. **下游引用确定性推导**：需求/用例的 `sourceReviewIds` 由 `发现 → 评价` 链并集计算，而非模型二次输出，杜绝引用漂移。
4. **追溯闸门**：阶段 7 用规则校验所有引用是否真实存在，无依据结论被删除、修正或标记为「假设」。
5. **确定性统计与模型结论分离**：评分/版本/情感分布由规则计算，UI 明确区分两类结论。

---

## 🤖 模型与 Provider

- **云端**：Anthropic Claude（`@anthropic-ai/sdk`），模型由 `ANTHROPIC_MODEL` 配置，缺省 `claude-sonnet-5`。
- **云端**：DeepSeek（OpenAI 兼容 HTTP API，国内直连），模型由 `DEEPSEEK_MODEL` 配置，缺省 `deepseek-chat`。
- **本地**：Ollama HTTP API（`http://localhost:11434`），模型由 `OLLAMA_MODEL` 配置，缺省 `llama3.1`。
- **故障处理**：结构化输出失败自动重试一次；限流/网络失败抛出明确错误；本地不可用时提示启动 Ollama 或配置密钥。
- **Prompt / Schema**：主要提示词与工具定义见 `src/main/analyzer/*.ts` 与 `src/main/llm/provider.ts`。

---

## 📊 界面说明

- **左侧**：输入应用链接、分析目标、版本/评分过滤、导入数据。
- **顶部**：8 阶段执行进度（呼吸光点 + 连线渐亮动画），实时显示阶段消息与修订。
- **结果页**（6 个标签）：
  - **总览**：关键指标 + 评分/版本/情感分布图 + 数据限制说明。
  - **发现**：主题卡片（样本数、置信度、矛盾证据、来源摘录）。
  - **PRD**：版本规划 + 需求列表（优先级、验收标准、来源追溯）。
  - **测试用例**：步骤 + 预期结果 + 关联需求/来源评价。
  - **追溯链**：桑基图 + 验证结果（错误/警告/假设）。
  - **原始数据**：可搜索、按评分过滤的清洗后评价。

---

## ⚠️ 数据真实性声明

- 样本数据由 Apple 官方 RSS 端点**真实采集**（`data/samples/839285684.json`），非伪造。
- 数据量不足、采集受限、模型失败等情况均在结果中**透明标注**，绝不虚构。
- 缓存数据带时间戳标识，运行时标记 `cached=true`。

---

## 📄 许可

MIT
