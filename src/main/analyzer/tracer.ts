import type {
  CleanReview,
  Finding,
  Requirement,
  TestCase,
  TraceIssue,
  TraceResult
} from '../../shared/types'

/**
 * 阶段 7：可追溯性验证 —— 确定性规则（闸门）。
 * 校验 review → finding → requirement → test case 的追溯链是否闭合。
 * 发现：无依据的引用被删除/修正，无法修复的标记为"假设"或 warning。
 */

export function verifyTraceability(
  cleanReviews: CleanReview[],
  findings: Finding[],
  requirements: Requirement[],
  testCases: TestCase[]
): TraceResult {
  const issues: TraceIssue[] = []
  const validReviewIndexes = new Set(cleanReviews.map((r) => r.reviewIndex))
  const findingIds = new Set(findings.map((f) => f.id))
  const reqIds = new Set(requirements.map((r) => r.id))

  // 1. 发现引用不存在的评价 → error
  findings.forEach((f) => {
    const bad = f.evidence.sourceReviewIds.filter((id) => !validReviewIndexes.has(id))
    if (bad.length) {
      issues.push({
        kind: 'broken-link',
        severity: 'error',
        message: `发现 ${f.id} 引用了不存在的评价编号`,
        ids: bad.map(String)
      })
    }
  })

  // 2. 发现无任何评价支撑 → 标记（假设）
  findings.forEach((f) => {
    if (f.evidence.sourceReviewIds.length === 0 && !f.isAssumption) {
      issues.push({
        kind: 'assumption',
        severity: 'warning',
        message: `发现 ${f.id} 无评价证据支撑，但未标记为假设`,
        ids: [f.id]
      })
    }
  })

  // 3. 需求引用不存在的 finding → error
  requirements.forEach((r) => {
    const bad = r.sourceFindingIds.filter((id) => !findingIds.has(id))
    if (bad.length) {
      issues.push({
        kind: 'broken-link',
        severity: 'error',
        message: `需求 ${r.id} 引用了不存在的发现 ID`,
        ids: bad
      })
    }
    if (r.sourceFindingIds.length === 0 && !r.isAssumption) {
      issues.push({
        kind: 'dangling-requirement',
        severity: 'warning',
        message: `需求 ${r.id} 未追溯到任何发现`,
        ids: [r.id]
      })
    }
  })

  // 4. 测试用例引用不存在的需求 → error
  testCases.forEach((tc) => {
    const bad = tc.requirementIds.filter((id) => !reqIds.has(id))
    if (bad.length) {
      issues.push({
        kind: 'broken-link',
        severity: 'error',
        message: `测试用例 ${tc.id} 引用了不存在的需求 ID`,
        ids: bad
      })
    }
    if (tc.requirementIds.length === 0) {
      issues.push({
        kind: 'dangling-requirement',
        severity: 'warning',
        message: `测试用例 ${tc.id} 未关联任何需求`,
        ids: [tc.id]
      })
    }
  })

  // 5. 未被任何发现覆盖的评价（透明度提示，非错误）
  const linkedReviewIndexes = new Set<number>()
  findings.forEach((f) => f.evidence.sourceReviewIds.forEach((id) => linkedReviewIndexes.add(id)))
  const unlinkedCount = cleanReviews.length - linkedReviewIndexes.size
  if (unlinkedCount > 0) {
    issues.push({
      kind: 'unresolved-review',
      severity: 'warning',
      message: `有 ${unlinkedCount} 条评价未被任何发现覆盖（可能是噪声或独立个别问题）`,
      ids: cleanReviews.filter((r) => !linkedReviewIndexes.has(r.reviewIndex)).map((r) => String(r.reviewIndex))
    })
  }

  const hasError = issues.some((i) => i.severity === 'error')

  return {
    passed: !hasError,
    issues,
    stats: {
      reviews: cleanReviews.length,
      findings: findings.length,
      requirements: requirements.length,
      testCases: testCases.length,
      linkedReviews: linkedReviewIndexes.size
    }
  }
}
