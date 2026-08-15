/**
 * 端到端验证：DeepSeek 接入真实语义分析（阶段 3 动态分类）。
 * 读取真实样本评价，用与 provider.ts 相同的调用方式请求 DeepSeek，
 * 验证模型能产出结构化的、可追溯的 findings。
 * 运行：node scripts/e2e-deepseek.mjs
 */
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const sample = JSON.parse(readFileSync(join(root, 'data/samples/839285684.json'), 'utf-8'))

// 读取 .env 拿 key（复用 config 的极简解析逻辑，避免额外依赖）
function loadEnv() {
  const out = {}
  try {
    const txt = readFileSync(join(root, '.env'), 'utf-8')
    for (const line of txt.split(/\r?\n/)) {
      const t = line.trim()
      if (!t || t.startsWith('#')) continue
      const eq = t.indexOf('=')
      if (eq < 0) continue
      out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim()
    }
  } catch {}
  return out
}

const env = loadEnv()
const API_KEY = process.env.DEEPSEEK_API_KEY || env.DEEPSEEK_API_KEY || ''
const MODEL = env.DEEPSEEK_MODEL || 'deepseek-chat'
const BASE = env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com'

// 与 provider.ts 的 extractJson 一致
function extractJson(text) {
  let t = text.trim()
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence) t = fence[1].trim()
  const start = t.indexOf('{')
  const end = t.lastIndexOf('}')
  if (start >= 0 && end > start) t = t.slice(start, end + 1)
  return JSON.parse(t)
}

const FINDING_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          theme: { type: 'string' },
          summary: { type: 'string' },
          sentiment: { type: 'string', enum: ['negative', 'positive', 'neutral', 'mixed'] },
          sourceReviewIds: { type: 'array', items: { type: 'number' } },
          excerpts: { type: 'array', items: { type: 'string' } },
          confidence: { type: 'number', minimum: 0, maximum: 1 },
          confidenceBasis: { type: 'string', enum: ['statistical', 'model', 'assumption'] },
          conflictingEvidence: { type: 'array', items: { type: 'string' } },
          uncertainty: { type: 'string' },
          isAssumption: { type: 'boolean' }
        },
        required: ['theme', 'summary', 'sentiment', 'sourceReviewIds', 'excerpts', 'confidence', 'confidenceBasis', 'isAssumption']
      }
    }
  },
  required: ['findings']
}

// 取 40 条真实评价构造上下文（编号 [#N] 稳定）
const N = 40
const reviews = sample.reviews.slice(0, N).map((r, i) => ({
  reviewIndex: i,
  rating: r.rating,
  version: r.version,
  title: r.title,
  content: r.content
}))
const contextText = reviews
  .map((r) => {
    const parts = [`[#${r.reviewIndex}]`, `rating=${r.rating}`]
    if (r.version) parts.push(`version=${r.version}`)
    if (r.title) parts.push(`title="${r.title}"`)
    parts.push(`content="${r.content}"`)
    return parts.join(' ')
  })
  .join('\n')

const system = [
  '你是严谨的产品分析师。你的结论必须基于给定的评价证据，引用编号必须真实。绝不编造评价或数据。',
  'You must respond with a single JSON object that strictly conforms to this schema:',
  JSON.stringify(FINDING_SCHEMA),
  'Output ONLY the JSON object, no markdown fences, no prose.'
].join('\n\n')

const prompt = `你是一名资深产品分析师。以下是某个移动应用的 ${N} 条真实用户评价（带稳定编号 [#N]）。

分析目标：全面识别用户反馈中的问题与亮点。

请完成两项任务：
1. 动态发现主题：阅读评价，归纳出用户反复提及的主题/问题（不要套用任何预设分类法，主题应来自数据本身）。
2. 证据评估：为每个主题标注支撑证据、置信度、矛盾反馈与不确定性。

要求：
- 每条 finding 的 sourceReviewIds 必须是评价中真实存在的 [#N] 编号，不得编造。
- 对于缺乏充分证据、仅凭少量或模糊评价得出的结论，isAssumption 设为 true，confidenceBasis 设为 assumption。
- 若存在相互矛盾的反馈，在 conflictingEvidence 中如实列出，不得掩盖。
- 置信度 confidence：证据充分给 0.8-1.0，一般 0.5-0.8，薄弱/推测 <0.5。
- 主题数量控制在 3-12 个，按重要性排序。

评价数据：
${contextText}`

console.log(`[1] 请求 DeepSeek（${MODEL}，${N} 条评价）…`)
const res = await fetch(`${BASE.replace(/\/$/, '')}/v1/chat/completions`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
  body: JSON.stringify({
    model: MODEL,
    stream: false,
    temperature: 0.2,
    max_tokens: 4096,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: prompt }
    ]
  })
})

if (!res.ok) {
  const body = await res.text()
  console.error(`✗ 请求失败 HTTP ${res.status}：${body.slice(0, 500)}`)
  process.exit(1)
}

const data = await res.json()
const content = data.choices?.[0]?.message?.content ?? ''
console.log(`[2] 模型返回 ${content.length} 字符`)

const parsed = extractJson(content)
const findings = parsed.findings ?? []
const validIndexes = new Set(reviews.map((r) => r.reviewIndex))

console.log(`[3] 解析出 ${findings.length} 条 finding：`)
let bad = 0
for (const f of findings) {
  const ids = (f.sourceReviewIds ?? []).map(Number)
  const valid = ids.filter((n) => validIndexes.has(n))
  const allReal = ids.length === valid.length
  if (!allReal) bad++
  console.log(
    `  ${allReal ? '✓' : '✗'} [${f.theme}] sentiment=${f.sentiment} conf=${f.confidence} refs=${valid.length} assumption=${f.isAssumption}`
  )
  if (!allReal) console.log(`      编造/无效编号：${ids.filter((n) => !validIndexes.has(n))}`)
}

console.log(
  bad === 0
    ? `\n✓ 通过：${findings.length} 条 finding 全部引用真实评价，DeepSeek 语义分析可追溯。`
    : `\n✗ 存在 ${bad} 条引用无效编号的 finding。`
)
process.exit(bad === 0 ? 0 : 1)
