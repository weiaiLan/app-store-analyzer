import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { RawReview } from '../shared/types'

/**
 * 缓存层：把采集到的原始评价落盘，支持离线查看与回放。
 * 缓存的样本数据提交到仓库 (data/samples)，运行时缓存写入 data/cache（gitignore）。
 * 缓存必须带 cached=true 标识 + 时间戳，不取代真实采集能力。
 */

export interface CachedReviews {
  appId: string
  appName: string
  country: string
  collectedAt: string
  reviews: RawReview[]
}

function ensureDir(dir: string): void {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
}

export function cachePathFor(appId: string, cacheDir: string, sampleDir: string): string {
  // 优先样本目录（提交到仓库，离线可看）
  const samplePath = join(sampleDir, `${appId}.json`)
  if (existsSync(samplePath)) return samplePath
  return join(cacheDir, `${appId}.json`)
}

export function loadCached(appId: string, cacheDir: string, sampleDir: string): CachedReviews | null {
  const path = cachePathFor(appId, cacheDir, sampleDir)
  if (!existsSync(path)) return null
  try {
    const data = JSON.parse(readFileSync(path, 'utf-8')) as CachedReviews
    if (!data.appId || !Array.isArray(data.reviews)) return null
    return data
  } catch {
    return null
  }
}

export function saveToCache(data: CachedReviews, cacheDir: string): void {
  ensureDir(cacheDir)
  writeFileSync(join(cacheDir, `${data.appId}.json`), JSON.stringify(data, null, 2), 'utf-8')
}
