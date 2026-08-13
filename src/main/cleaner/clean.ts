import type {
  CleanReview,
  DeterministicStats,
  RawReview,
  AnalysisScope
} from '../../shared/types'

/**
 * 清洗层 —— 确定性规则。
 * 去重、字段归一化、评分/版本分布统计全部可精确复现，不引入任何模型语义。
 */

function normalizeText(s: string): string {
  return s
    .replace(/\s+/g, ' ')
    .trim()
}

/** 去重键：优先用 id，退化为 author+title+content 的组合指纹 */
function dedupKeyOf(r: RawReview): string {
  if (r.id) return `id:${r.id}`
  return `hash:${r.author}|${r.title}|${r.content}`.toLowerCase()
}

export interface CleanResult {
  clean: CleanReview[]
  removedDuplicates: number
  stats: DeterministicStats
}

export function cleanReviews(raw: RawReview[], scope: AnalysisScope): CleanResult {
  const seen = new Map<string, number>()
  const clean: CleanReview[] = []
  let removedDuplicates = 0

  const ratingDist: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  const versionDist: Record<string, number> = {}
  let ratingSum = 0
  let ratedCount = 0
  const sentimentSplit: Record<string, number> = { negative: 0, neutral: 0, positive: 0 }

  // 版本过滤
  const versionFilter = scope.versionFilter?.trim()
  // 评分过滤
  const minRating = scope.minRating ?? 0
  const maxRating = scope.maxRating ?? 5

  raw.forEach((r) => {
    const content = normalizeText(r.content)
    // 空内容 / 无效评分 → 标记剔除
    if (!content) return
    const rating = r.rating ?? 0
    if (rating < 1 || rating > 5) return

    const key = dedupKeyOf(r)
    if (seen.has(key)) {
      removedDuplicates++
      return
    }
    seen.set(key, 1)

    const review: CleanReview = {
      ...r,
      content,
      title: normalizeText(r.title ?? ''),
      rating,
      length: content.length,
      reviewIndex: clean.length,
      dedupKey: key
    }
    clean.push(review)
  })

  // 应用范围过滤（在去重之后）
  const filtered = clean.filter((r) => {
    if (versionFilter && r.version !== versionFilter) return false
    if (r.rating < minRating || r.rating > maxRating) return false
    return true
  })

  // 重新分配稳定 reviewIndex
  filtered.forEach((r, i) => {
    r.reviewIndex = i
  })

  // 统计
  filtered.forEach((r) => {
    ratingDist[r.rating] = (ratingDist[r.rating] ?? 0) + 1
    if (r.version) {
      versionDist[r.version] = (versionDist[r.version] ?? 0) + 1
    }
    ratingSum += r.rating
    ratedCount++
    if (r.rating <= 2) sentimentSplit.negative++
    else if (r.rating === 3) sentimentSplit.neutral++
    else sentimentSplit.positive++
  })

  const stats: DeterministicStats = {
    totalRaw: raw.length,
    totalClean: filtered.length,
    duplicatesRemoved: removedDuplicates,
    ratingDistribution: ratingDist,
    versionDistribution: versionDist,
    avgRating: ratedCount ? Number((ratingSum / ratedCount).toFixed(2)) : 0,
    sentimentSplit
  }

  return { clean: filtered, removedDuplicates, stats }
}
