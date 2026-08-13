/**
 * 运行时冒烟测试：直接执行真实的确定性层代码（parseUrl / clean / tracer），
 * 验证运行时行为而非仅类型。运行：node scripts/smoke-ts.ts
 * Node 24+ 原生支持 TypeScript 类型剥离，无需额外工具。
 */
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseAppStoreUrl } from '../src/main/collector/parseUrl.ts'
import { cleanReviews } from '../src/main/cleaner/clean.ts'
import { verifyTraceability } from '../src/main/analyzer/tracer.ts'
import type { AnalysisScope, CleanReview, Finding, Requirement, TestCase } from '../src/shared/types.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const sample = JSON.parse(readFileSync(join(root, 'data/samples/839285684.json'), 'utf-8'))

let failed = false
function check(name: string, cond: boolean, detail = ''): void {
  console.log(`  ${cond ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!cond) failed = true
}

// 1. URL 解析
console.log('[1] URL 解析')
const parsed = parseAppStoreUrl('https://apps.apple.com/us/app/workout-for-women-home-gym/id839285684')
check('识别 appId', parsed.appId === '839285684', `appId=${parsed.appId}`)
check('识别国家 us', parsed.country === 'us', `country=${parsed.country}`)
check('纯数字 ID', parseAppStoreUrl('839285684').valid === true)
check('拒绝非 App Store 链接', parseAppStoreUrl('https://example.com/x').valid === false)

// 2. 清洗
console.log('[2] 清洗 / 去重')
const scope: AnalysisScope = { appId: '839285684', appName: sample.appName, country: 'us', maxPages: 10 }
const cleaned = cleanReviews(sample.reviews, scope)
check('清洗后条数一致', cleaned.clean.length === 500, `clean=${cleaned.clean.length}`)
check('无重复', cleaned.removedDuplicates === 0)
check('reviewIndex 连续', cleaned.clean.every((r, i) => r.reviewIndex === i))
check('评分分布一致', cleaned.stats.ratingDistribution['1'] === 121 && cleaned.stats.ratingDistribution['5'] === 283)
check('平均分 3.67', cleaned.stats.avgRating === 3.67, `avg=${cleaned.stats.avgRating}`)

// 3. 去重验证：构造重复数据
console.log('[3] 去重验证')
const dup = [...sample.reviews.slice(0, 10), { ...sample.reviews[0] }]
const cleanedDup = cleanReviews(dup, scope)
check('检测到 1 条重复', cleanedDup.removedDuplicates === 1, `removed=${cleanedDup.removedDuplicates}`)

// 4. 追溯验证
console.log('[4] 追溯验证')
const finding: Finding = {
  id: 'F-001',
  theme: '测试主题',
  summary: 's',
  sentiment: 'negative',
  evidence: { sourceReviewIds: [0, 1, 999], excerpts: [], sampleCount: 3 },
  confidence: 0.9,
  confidenceBasis: 'model',
  conflictingEvidence: [],
  isAssumption: false
}
const req: Requirement = {
  id: 'R-001',
  title: 't',
  description: 'd',
  priority: 'P0',
  versionTarget: 'v1.0',
  sourceFindingIds: ['F-001', 'F-999'],
  sourceReviewIds: [],
  acceptanceCriteria: [],
  isAssumption: false
}
const tc: TestCase = {
  id: 'TC-001',
  title: 't',
  description: 'd',
  steps: [],
  expectedResult: 'e',
  requirementIds: ['R-001', 'R-999'],
  sourceReviewIds: [],
  verifies: 'v'
}
const cleanList: CleanReview[] = [
  { reviewIndex: 0, dedupKey: 'a', length: 1, id: '1', author: 'a', title: '', content: 'x', rating: 1 },
  { reviewIndex: 1, dedupKey: 'b', length: 1, id: '2', author: 'b', title: '', content: 'y', rating: 2 }
]
const trace = verifyTraceability(cleanList, [finding], [req], [tc])
check('检测到 broken-link 错误', trace.issues.some((i) => i.severity === 'error'), `${trace.issues.length} 个问题`)
check('验证未通过（存在错误）', trace.passed === false)

console.log(`\n${failed ? '✗ 存在失败项' : '✓ 全部通过'}`)
process.exit(failed ? 1 : 0)
