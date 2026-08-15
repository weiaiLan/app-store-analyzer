import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * 配置加载 —— 从环境变量 / .env 文件读取，绝不硬编码密钥。
 * 密钥必须通过环境配置提供，不提交到仓库。
 */

export interface LlmConfig {
  anthropicApiKey: string
  anthropicModel: string
  deepseekApiKey: string
  deepseekModel: string
  deepseekBaseUrl: string
  ollamaBaseUrl: string
  ollamaModel: string
  appstoreCountry: string
  appstoreMaxPages: number
  appstoreIntervalMs: number
}

const DEFAULTS: LlmConfig = {
  anthropicApiKey: '',
  anthropicModel: 'claude-sonnet-5',
  deepseekApiKey: '',
  deepseekModel: 'deepseek-chat',
  deepseekBaseUrl: 'https://api.deepseek.com',
  ollamaBaseUrl: 'http://localhost:11434',
  ollamaModel: 'llama3.1',
  appstoreCountry: 'us',
  appstoreMaxPages: 10,
  appstoreIntervalMs: 1000
}

/** 极简 .env 解析（避免额外依赖） */
function parseEnvFile(path: string): Record<string, string> {
  const out: Record<string, string> = {}
  if (!existsSync(path)) return out
  const content = readFileSync(path, 'utf-8')
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq < 0) continue
    const key = trimmed.slice(0, eq).trim()
    let val = trimmed.slice(eq + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    out[key] = val
  }
  return out
}

let cached: LlmConfig | null = null

export function getConfig(appRoot?: string): LlmConfig {
  if (cached) return cached

  const root = appRoot ?? process.cwd()
  const fileEnv = parseEnvFile(join(root, '.env'))

  const env = { ...fileEnv, ...process.env }

  const num = (v: string | undefined, d: number): number => {
    const n = Number(v)
    return Number.isFinite(n) && n > 0 ? n : d
  }

  cached = {
    anthropicApiKey: env.ANTHROPIC_API_KEY ?? '',
    anthropicModel: env.ANTHROPIC_MODEL || DEFAULTS.anthropicModel,
    deepseekApiKey: env.DEEPSEEK_API_KEY ?? '',
    deepseekModel: env.DEEPSEEK_MODEL || DEFAULTS.deepseekModel,
    deepseekBaseUrl: env.DEEPSEEK_BASE_URL || DEFAULTS.deepseekBaseUrl,
    ollamaBaseUrl: env.OLLAMA_BASE_URL || DEFAULTS.ollamaBaseUrl,
    ollamaModel: env.OLLAMA_MODEL || DEFAULTS.ollamaModel,
    appstoreCountry: env.APPSTORE_COUNTRY || DEFAULTS.appstoreCountry,
    appstoreMaxPages: Math.round(num(env.APPSTORE_MAX_PAGES, DEFAULTS.appstoreMaxPages)),
    appstoreIntervalMs: Math.round(num(env.APPSTORE_REQUEST_INTERVAL_MS, DEFAULTS.appstoreIntervalMs))
  }

  return cached
}
