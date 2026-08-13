import type { CollectionMeta, RawReview } from '../../shared/types'

/**
 * 导入器：支持从 JSON / CSV 导入评价数据。
 * 用于面试场景提供"未见过的兼容数据集"，绕过网络采集。
 *
 * 期望 schema（JSON 为对象数组，CSV 为表头列）：
 *   id         — 唯一标识（可选，缺省自动生成）
 *   author     — 作者（可选）
 *   title      — 标题（可选）
 *   content    — 正文（必填）
 *   rating     — 评分 1-5（可选，缺省 0）
 *   version    — 版本（可选）
 *   date       — 日期（可选，ISO 或常见格式）
 *   country    — 国家（可选）
 */

const CSV_RE = /^(.*\n)?[^\n]*,[^\n]*\n/

function inferFormat(text: string): 'json' | 'csv' | null {
  const t = text.trim()
  if (!t) return null
  if (t.startsWith('[') || t.startsWith('{')) return 'json'
  if (CSV_RE.test(t) || t.split('\n')[0]?.includes(',')) return 'csv'
  return null
}

function parseCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (inQuotes) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        cur += c
      }
    } else if (c === '"') {
      inQuotes = true
    } else if (c === ',') {
      out.push(cur)
      cur = ''
    } else {
      cur += c
    }
  }
  out.push(cur)
  return out
}

function parseCsv(text: string): Record<string, string>[] {
  const lines = text.trim().split(/\r?\n/).filter((l) => l.trim())
  if (lines.length === 0) return []
  const headers = parseCsvLine(lines[0]).map((h) => h.trim())
  return lines.slice(1).map((line) => {
    const cells = parseCsvLine(line)
    const row: Record<string, string> = {}
    headers.forEach((h, i) => {
      row[h] = cells[i] ?? ''
    })
    return row
  })
}

function normalizeRecord(rec: Record<string, unknown>, idx: number): RawReview | null {
  const content = String(rec.content ?? rec.text ?? rec.review ?? rec.body ?? '').trim()
  if (!content) return null

  const ratingRaw = Number(rec.rating ?? rec.stars ?? 0)
  const rating = Number.isFinite(ratingRaw) ? Math.max(0, Math.min(5, Math.round(ratingRaw))) : 0

  return {
    id: String(rec.id ?? rec.reviewId ?? `import-${idx}`),
    author: String(rec.author ?? rec.user ?? rec.name ?? '匿名用户'),
    title: String(rec.title ?? ''),
    content,
    rating,
    version: rec.version ? String(rec.version) : undefined,
    date: rec.date ? String(rec.date) : undefined,
    country: rec.country ? String(rec.country) : undefined
  }
}

export function importReviews(text: string): { reviews: RawReview[]; meta: CollectionMeta } {
  const format = inferFormat(text)
  if (!format) {
    throw new Error('无法识别数据格式，请提供 JSON 数组或 CSV（含表头）')
  }

  let records: Record<string, unknown>[] = []
  if (format === 'json') {
    const parsed = JSON.parse(text)
    if (!Array.isArray(parsed)) {
      throw new Error('JSON 必须为评价对象的数组')
    }
    records = parsed as Record<string, unknown>[]
  } else {
    records = parseCsv(text)
  }

  const reviews: RawReview[] = []
  records.forEach((rec, i) => {
    const r = normalizeRecord(rec, i)
    if (r) reviews.push(r)
  })

  if (reviews.length === 0) {
    throw new Error('未导入到任何有效评价（请检查 content 字段是否存在）')
  }

  const meta: CollectionMeta = {
    source: 'import',
    country: reviews[0].country ?? 'us',
    count: reviews.length,
    cached: false
  }

  return { reviews, meta }
}
