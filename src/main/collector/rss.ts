import type { CollectionMeta, RawReview } from '../../shared/types'

/**
 * 采集器：Apple 官方 iTunes RSS `customerreviews` JSON 端点。
 * 这是获取 App Store 评价的规范方式（非页面抓取），返回结构化 JSON。
 * 遵守速率限制：串行分页请求 + 间隔延迟，避免对目标站点施加异常负载。
 */

const RSS_BASE = 'https://itunes.apple.com'

export interface RssEntry {
  'im:name'?: { label?: string }
  id?: { label?: string }
  author?: { name?: { label?: string }; uri?: { label?: string } }
  title?: { label?: string }
  content?: { label?: string }
  'im:rating'?: { label?: string }
  'im:version'?: { label?: string }
  updated?: { label?: string }
}

export interface RssFeed {
  feed?: {
    entry?: RssEntry[]
    title?: { label?: string }
  }
}

export interface CollectOptions {
  appId: string
  country: string
  maxPages: number
  /** 每页间隔毫秒，遵守速率限制 */
  intervalMs: number
  /** 注入 fetch，便于测试 */
  fetchImpl?: typeof fetch
  onPage?: (page: number, count: number) => void
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function entryToReview(entry: RssEntry, country: string): RawReview | null {
  const content = entry.content?.label ?? ''
  const title = entry.title?.label ?? ''
  const id = entry.id?.label ?? ''

  // 跳过无内容的空条目
  if (!content && !title) return null

  return {
    id: id || `anon-${entry.author?.uri?.label ?? Math.random().toString(36).slice(2)}`,
    author: entry.author?.name?.label ?? '匿名用户',
    title,
    content,
    rating: parseInt(entry['im:rating']?.label ?? '0', 10),
    version: entry['im:version']?.label,
    date: entry.updated?.label,
    country
  }
}

/** 通过 iTunes Lookup API 获取应用名（best-effort） */
async function lookupAppName(appId: string, fetchImpl: typeof fetch): Promise<string> {
  try {
    const res = await fetchImpl(`https://itunes.apple.com/lookup?id=${appId}`)
    if (!res.ok) return ''
    const data = (await res.json()) as { results?: Array<{ trackName?: string }> }
    return data.results?.[0]?.trackName ?? ''
  } catch {
    return ''
  }
}

export async function collectFromRss(options: CollectOptions): Promise<{
  reviews: RawReview[]
  appName: string
  meta: CollectionMeta
}> {
  const { appId, country, maxPages, intervalMs, onPage } = options
  const fetchImpl = options.fetchImpl ?? fetch

  const reviews: RawReview[] = []
  const seen = new Set<string>()
  let appName = await lookupAppName(appId, fetchImpl)

  for (let page = 1; page <= maxPages; page++) {
    const url = `${RSS_BASE}/${country}/rss/customerreviews/page=${page}/id=${appId}/sortby=mostRecent/json`
    const res = await fetchImpl(url, {
      headers: { 'User-Agent': 'vibe-coding/0.1 (review analysis tool)' }
    })

    if (!res.ok) {
      // 非 200：可能已超出可抓取页数或限流
      if (res.status === 429 || res.status === 403) {
        throw new Error(`采集被限流或拒绝（HTTP ${res.status}），请稍后重试或降低采集页数`)
      }
      // 其它错误（如 400/404）通常意味着没有更多页了
      break
    }

    const feed = (await res.json()) as RssFeed
    const entries = feed.feed?.entry ?? []
    if (!appName && feed.feed?.title?.label) {
      appName = feed.feed.title.label.replace(/^iTunes Customer Reviews for\s*/i, '')
    }

    if (entries.length === 0) break

    let added = 0
    for (const entry of entries) {
      const review = entryToReview(entry, country)
      if (!review) continue
      const key = `${review.id}|${review.author}|${review.title}`
      if (seen.has(key)) continue
      seen.add(key)
      reviews.push(review)
      added++
    }

    onPage?.(page, added)

    // 若本页全是重复，说明已抓到底
    if (added === 0) break

    await delay(intervalMs)
  }

  const meta: CollectionMeta = {
    source: 'rss',
    url: `${RSS_BASE}/${country}/rss/customerreviews/id=${appId}/sortby=mostRecent/json`,
    country,
    count: reviews.length,
    cached: false,
    note: reviews.length === 0 ? '未能采集到评价（可能应用无评价，或网络受限）' : undefined
  }

  return { reviews, appName, meta }
}
