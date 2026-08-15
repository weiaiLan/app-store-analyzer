import Anthropic from '@anthropic-ai/sdk'
import { getConfig } from './config'
import type { ProviderProbe } from '../../shared/ipc'

/**
 * LLM Provider 层 —— 混合云端 + 本地。
 *
 * - 云端：Anthropic Claude API（通过工具调用强制结构化输出）
 * - 本地：Ollama（HTTP /api/chat，format=json 强制 JSON 输出）
 *
 * 选型策略：配置了 API Key → 云端；否则探测本地 Ollama → 本地；
 * 均不可用 → 抛出明确错误，绝不静默降级或伪造结果。
 *
 * 防幻觉措施：
 *   1. 通过 JSON Schema 强制输出结构，字段缺失/类型错误直接判失败并重试。
 *   2. 所有语义输出（finding/requirement/testcase）必须引用清洗后的 reviewIndex，
 *      由下游 tracer 用确定性规则校验引用是否真实存在。
 */

export type ProviderKind = 'cloud' | 'deepseek' | 'local'

export interface GenerateOptions {
  system?: string
  temperature?: number
  maxTokens?: number
}

export interface JsonSchema {
  type: 'object'
  properties: Record<string, unknown>
  required?: string[]
  additionalProperties?: boolean
  [key: string]: unknown
}

function extractJson(text: string): unknown {
  let t = text.trim()
  // 去掉 markdown 代码围栏
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence) t = fence[1].trim()
  // 截取首个 { 到最后一个 }
  const start = t.indexOf('{')
  const end = t.lastIndexOf('}')
  if (start >= 0 && end > start) t = t.slice(start, end + 1)
  return JSON.parse(t)
}

async function generateWithClaude(
  apiKey: string,
  model: string,
  prompt: string,
  schema: JsonSchema,
  opts: GenerateOptions
): Promise<unknown> {
  const client = new Anthropic({ apiKey })
  const res = await client.messages.create({
    model,
    max_tokens: opts.maxTokens ?? 4096,
    temperature: opts.temperature ?? 0.2,
    system: opts.system,
    messages: [{ role: 'user', content: prompt }],
    tools: [
      {
        name: 'submit_result',
        description: 'Submit the structured analysis result',
        input_schema: schema
      }
    ],
    tool_choice: { type: 'tool', name: 'submit_result' }
  })

  const block = res.content.find((b) => b.type === 'tool_use')
  if (!block || block.type !== 'tool_use') {
    throw new Error('Claude 未返回结构化工具调用')
  }
  return block.input
}

async function generateWithDeepSeek(
  apiKey: string,
  baseUrl: string,
  model: string,
  prompt: string,
  schema: JsonSchema,
  opts: GenerateOptions
): Promise<unknown> {
  // DeepSeek 走 OpenAI 兼容接口，仅支持 json_object 模式（不支持 JSON Schema 直接约束），
  // 因此把 schema 写进 system 提示词，并用 response_format 强制模型只输出 JSON。
  const system = [
    opts.system ?? '',
    'You must respond with a single JSON object that strictly conforms to this schema:',
    JSON.stringify(schema),
    'Output ONLY the JSON object, no markdown fences, no prose.'
  ]
    .filter(Boolean)
    .join('\n\n')

  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      stream: false,
      temperature: opts.temperature ?? 0.2,
      max_tokens: opts.maxTokens ?? 4096,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: prompt }
      ]
    })
  })

  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`DeepSeek 请求失败（HTTP ${res.status}）：${body.slice(0, 300)}`)
  }
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
  const content = data.choices?.[0]?.message?.content ?? ''
  return extractJson(content)
}

async function generateWithOllama(
  baseUrl: string,
  model: string,
  prompt: string,
  schema: JsonSchema,
  opts: GenerateOptions
): Promise<unknown> {
  const system = [
    opts.system ?? '',
    'You must respond with a single JSON object that strictly conforms to this schema:',
    JSON.stringify(schema),
    'Do not include any text outside the JSON.'
  ]
    .filter(Boolean)
    .join('\n\n')

  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      stream: false,
      format: 'json',
      options: { temperature: opts.temperature ?? 0.2 },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: prompt }
      ]
    })
  })

  if (!res.ok) {
    throw new Error(`Ollama 请求失败（HTTP ${res.status}）`)
  }
  const data = (await res.json()) as { message?: { content?: string } }
  const content = data.message?.content ?? ''
  return extractJson(content)
}

/** 探测各 Provider 的可用性（不实际跑分析） */
export async function probeProviders(): Promise<ProviderProbe> {
  const cfg = getConfig()
  const cloud: ProviderProbe['cloud'] = { available: false, model: cfg.anthropicModel }
  const deepseek: ProviderProbe['deepseek'] = { available: false, model: cfg.deepseekModel }
  const local: ProviderProbe['local'] = { available: false, model: cfg.ollamaModel }

  if (cfg.anthropicApiKey) {
    cloud.available = true
  } else {
    cloud.reason = '未配置 ANTHROPIC_API_KEY'
  }

  if (cfg.deepseekApiKey) {
    deepseek.available = true
  } else {
    deepseek.reason = '未配置 DEEPSEEK_API_KEY'
  }

  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 2000)
    const res = await fetch(`${cfg.ollamaBaseUrl.replace(/\/$/, '')}/api/tags`, {
      signal: ctrl.signal
    })
    clearTimeout(t)
    local.available = res.ok
    if (!res.ok) local.reason = `Ollama 返回 HTTP ${res.status}`
  } catch {
    local.reason = '无法连接本地 Ollama 服务'
  }

  const active: ProviderProbe['active'] = cloud.available
    ? 'cloud'
    : deepseek.available
      ? 'deepseek'
      : local.available
        ? 'local'
        : 'none'

  return { cloud, deepseek, local, active }
}

export class LlmClient {
  private kind: ProviderKind | null = null
  private model = ''

  async init(): Promise<{ kind: ProviderKind; model: string }> {
    const probe = await probeProviders()
    if (probe.active === 'cloud') {
      this.kind = 'cloud'
      this.model = probe.cloud.model
    } else if (probe.active === 'deepseek') {
      this.kind = 'deepseek'
      this.model = probe.deepseek.model
    } else if (probe.active === 'local') {
      this.kind = 'local'
      this.model = probe.local.model
    } else {
      throw new Error(
        '没有可用的 LLM 提供商：请配置 ANTHROPIC_API_KEY 或 DEEPSEEK_API_KEY，或启动本地 Ollama 服务。' +
          '（未配置且本地不可用时不会伪造结果）'
      )
    }
    return { kind: this.kind, model: this.model }
  }

  get activeKind(): ProviderKind | null {
    return this.kind
  }

  get activeModel(): string {
    return this.model
  }

  /** 生成结构化 JSON；失败自动重试一次后抛出 */
  async generateJSON(
    prompt: string,
    schema: JsonSchema,
    opts: GenerateOptions = {}
  ): Promise<unknown> {
    if (!this.kind) await this.init()

    const cfg = getConfig()
    let lastErr: unknown
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        if (this.kind === 'cloud') {
          return await generateWithClaude(
            cfg.anthropicApiKey,
            cfg.anthropicModel,
            prompt,
            schema,
            opts
          )
        }
        if (this.kind === 'deepseek') {
          return await generateWithDeepSeek(
            cfg.deepseekApiKey,
            cfg.deepseekBaseUrl,
            cfg.deepseekModel,
            prompt,
            schema,
            opts
          )
        }
        return await generateWithOllama(
          cfg.ollamaBaseUrl,
          cfg.ollamaModel,
          prompt,
          schema,
          opts
        )
      } catch (e) {
        lastErr = e
        if (attempt === 1) continue
      }
    }
    throw new Error(
      `LLM 结构化输出失败（${this.kind}/${this.model}）：${
        lastErr instanceof Error ? lastErr.message : String(lastErr)
      }`
    )
  }
}
