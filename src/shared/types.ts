/**
 * 共享数据模型 —— 主进程(Node) 与渲染进程(React) 共用。
 * 这是"可追溯性"设计的核心：从 review → finding → requirement → test case 的引用全部使用稳定 ID。
 */

/** 分析范围：由用户输入 + 解析推导 */
export interface AnalysisScope {
  appId: string
  appName: string
  country: string
  maxPages: number
  /** 用户的分析目标 / 限制（自由文本） */
  goal?: string
  /** 关注的版本过滤（可选） */
  versionFilter?: string
  minRating?: number
  maxRating?: number
}

/** 原始评价（来自 RSS 或导入） */
export interface RawReview {
  id: string
  author: string
  title: string
  content: string
  rating: number
  version?: string
  date?: string
  country?: string
}

/** 清洗后的结构化评价 */
export interface CleanReview extends RawReview {
  /** 去重后的稳定序号（从 0 开始），供全链路引用 */
  reviewIndex: number
  dedupKey: string
  length: number
  flaggedAs?: 'duplicate' | 'empty' | 'invalid'
}

/** 确定性统计（与模型结论严格区分） */
export interface DeterministicStats {
  totalRaw: number
  totalClean: number
  duplicatesRemoved: number
  ratingDistribution: Record<number, number>
  versionDistribution: Record<string, number>
  avgRating: number
  sentimentSplit: Record<string, number>
}

/** 证据载体 */
export interface Evidence {
  /** 引用清洗后 review 的 reviewIndex */
  sourceReviewIds: number[]
  excerpts: string[]
  sampleCount: number
}

/** 发现（问题整合 / 主题） */
export interface Finding {
  id: string
  theme: string
  summary: string
  sentiment: 'negative' | 'positive' | 'neutral' | 'mixed'
  evidence: Evidence
  /** 置信度 0-1 */
  confidence: number
  /** 结论来源：统计 / 模型 / 假设 */
  confidenceBasis: 'statistical' | 'model' | 'assumption'
  conflictingEvidence: string[]
  uncertainty?: string
  isAssumption: boolean
}

/** PRD 需求 */
export interface Requirement {
  id: string
  title: string
  description: string
  priority: 'P0' | 'P1' | 'P2' | 'P3'
  versionTarget: string
  sourceFindingIds: string[]
  sourceReviewIds: number[]
  acceptanceCriteria: string[]
  isAssumption: boolean
}

/** 测试用例 */
export interface TestCase {
  id: string
  title: string
  description: string
  steps: string[]
  expectedResult: string
  requirementIds: string[]
  sourceReviewIds: number[]
  /** 该用例验证解决的具体问题 */
  verifies: string
}

/** 版本规划 */
export interface VersionPlan {
  version: string
  goal: string
  scope: string
  requirementIds: string[]
}

export interface PRD {
  title: string
  summary: string
  versions: VersionPlan[]
  requirements: Requirement[]
}

/** 追溯校验结果 */
export interface TraceIssue {
  kind: 'unresolved-review' | 'dangling-requirement' | 'broken-link' | 'assumption'
  severity: 'error' | 'warning'
  message: string
  ids: string[]
}

export interface TraceResult {
  passed: boolean
  issues: TraceIssue[]
  stats: {
    reviews: number
    findings: number
    requirements: number
    testCases: number
    linkedReviews: number
  }
}

/** 流水线阶段 */
export type StageStatus = 'pending' | 'running' | 'done' | 'error' | 'revised'

export interface PipelineStage {
  id: string
  name: string
  status: StageStatus
  startedAt?: number
  endedAt?: number
  message?: string
  error?: string
  revisions?: string[]
  intermediate?: unknown
}

/** 最终交付物 */
export interface AnalysisResult {
  scope: AnalysisScope
  rawReviews: RawReview[]
  cleanReviews: CleanReview[]
  stats: DeterministicStats
  findings: Finding[]
  prd: PRD
  testCases: TestCase[]
  trace: TraceResult
  collectedAt: string
  cached: boolean
  warnings: string[]
}

/** 采集元信息 */
export interface CollectionMeta {
  source: 'rss' | 'import'
  url?: string
  country: string
  count: number
  cached: boolean
  cachedAt?: string
  note?: string
}
