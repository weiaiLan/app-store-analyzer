import type { CleanReview } from '../../shared/types'

/**
 * 上下文构建 —— 把清洗后的评价压缩成供 LLM 使用的文本。
 * 每条评价带稳定的 reviewIndex 编号，供模型引用（保证可追溯）。
 */

export interface ContextBuildResult {
  text: string
  includedCount: number
  totalCount: number
  truncated: boolean
  truncationNote?: string
}

/** 供 LLM 使用的评价条数上限（超出则按评分优先级采样，避免超出上下文） */
export const MAX_REVIEWS_FOR_LLM = 150

function formatReview(r: CleanReview): string {
  const parts = [
    `[#${r.reviewIndex}]`,
    `rating=${r.rating}`,
    r.version ? `version=${r.version}` : '',
    r.title ? `title="${r.title}"` : '',
    `content="${r.content}"`
  ].filter(Boolean)
  return parts.join(' ')
}

export function buildReviewContext(reviews: CleanReview[]): ContextBuildResult {
  const totalCount = reviews.length

  if (totalCount <= MAX_REVIEWS_FOR_LLM) {
    return {
      text: reviews.map(formatReview).join('\n'),
      includedCount: totalCount,
      totalCount,
      truncated: false
    }
  }

  // 超出预算：优先保留低评分（问题最集中），再抽样高分
  const sorted = [...reviews].sort((a, b) => a.rating - b.rating)
  const selected = sorted.slice(0, MAX_REVIEWS_FOR_LLM)
  const text = selected.map(formatReview).join('\n')

  return {
    text,
    includedCount: selected.length,
    totalCount,
    truncated: true,
    truncationNote: `评价总数 ${totalCount} 超出模型上下文预算，已按评分优先纳入 ${selected.length} 条（低评分优先）。`
  }
}
