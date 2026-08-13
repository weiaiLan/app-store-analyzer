/**
 * App Store 链接解析 —— 确定性规则。
 * 从用户输入的链接中提取 appId 与国家码，不依赖任何应用特定信息。
 */

export interface ParsedAppLink {
  appId: string
  country: string
  valid: boolean
  error?: string
}

const APP_ID_RE = /\/id(\d+)/i

export function parseAppStoreUrl(input: string): ParsedAppLink {
  const trimmed = (input || '').trim()
  if (!trimmed) {
    return { appId: '', country: 'us', valid: false, error: '请输入应用链接或 App ID' }
  }

  // 纯数字 → 直接当作 appId
  if (/^\d{5,}$/.test(trimmed)) {
    return { appId: trimmed, country: 'us', valid: true }
  }

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return { appId: '', country: 'us', valid: false, error: '无法解析链接，请提供有效的 App Store 链接或 App ID' }
  }

  const host = url.hostname.toLowerCase()
  if (!host.includes('apps.apple.com')) {
    return { appId: '', country: 'us', valid: false, error: '链接必须来自 apps.apple.com' }
  }

  const match = url.pathname.match(APP_ID_RE)
  if (!match) {
    return { appId: '', country: 'us', valid: false, error: '链接中未找到应用 ID（形如 /id839285684）' }
  }

  // 国家码：路径第一段，如 /us/app/...
  const segments = url.pathname.split('/').filter(Boolean)
  const country = segments[0]?.toLowerCase() ?? 'us'
  const normalizedCountry = /^[a-z]{2}$/.test(country) ? country : 'us'

  return { appId: match[1], country: normalizedCountry, valid: true }
}
