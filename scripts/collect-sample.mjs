/**
 * 采集示例缓存脚本：从 Apple iTunes RSS 采集真实评价，保存到 data/samples/<appId>.json。
 * 用途：让面试官在无外网时也能查看真实样例结果。
 *
 * 用法：
 *   node scripts/collect-sample.mjs <appId> [country] [maxPages]
 *   node scripts/collect-sample.mjs 839285684 us 10
 *
 * 缓存带 collectedAt 时间戳，运行时会被标记 cached=true，明确标识为缓存数据。
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const appId = process.argv[2] || '839285684'
const country = process.argv[3] || 'us'
const maxPages = parseInt(process.argv[4] || '10', 10)

const reviews = []
const seen = new Set()
let appName = ''

// 通过 Lookup API 获取应用名
try {
  const lr = await fetch(`https://itunes.apple.com/lookup?id=${appId}`)
  const lj = await lr.json()
  appName = lj.results?.[0]?.trackName ?? ''
} catch {
  /* ignore */
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

for (let page = 1; page <= maxPages; page++) {
  const url = `https://itunes.apple.com/${country}/rss/customerreviews/page=${page}/id=${appId}/sortby=mostRecent/json`
  const res = await fetch(url, { headers: { 'User-Agent': 'vibe-coding-sample-collector/0.1' } })
  if (!res.ok) break
  const feed = await res.json()
  const entries = feed.feed?.entry ?? []
  if (!entries.length) break
  let added = 0
  for (const e of entries) {
    const content = e.content?.label ?? ''
    const title = e.title?.label ?? ''
    if (!content && !title) continue
    const id = e.id?.label ?? `anon-${Math.random().toString(36).slice(2)}`
    const key = `${id}|${e.author?.name?.label}|${title}`
    if (seen.has(key)) continue
    seen.add(key)
    reviews.push({
      id,
      author: e.author?.name?.label ?? '匿名用户',
      title,
      content,
      rating: parseInt(e['im:rating']?.label ?? '0', 10),
      version: e['im:version']?.label,
      date: e.updated?.label,
      country
    })
    added++
  }
  console.log(`page ${page}: +${added} (total ${reviews.length})`)
  if (!added) break
  await sleep(1000)
}

const out = {
  appId,
  appName,
  country,
  collectedAt: new Date().toISOString(),
  reviews
}

const dir = join(process.cwd(), 'data', 'samples')
mkdirSync(dir, { recursive: true })
const path = join(dir, `${appId}.json`)
writeFileSync(path, JSON.stringify(out, null, 2), 'utf-8')
console.log(`\n已保存 ${reviews.length} 条评价 → ${path}`)
