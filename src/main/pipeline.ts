import type {
  AnalysisResult,
  AnalysisScope,
  CleanReview,
  PipelineStage,
  RawReview
} from '../shared/types'
import type { RunAnalysisInput, StageUpdatePayload } from '../shared/ipc'
import { parseAppStoreUrl } from './collector/parseUrl'
import { collectFromRss } from './collector/rss'
import { importReviews } from './collector/importer'
import { cleanReviews } from './cleaner/clean'
import { discoverFindings } from './analyzer/findings'
import { generatePRD } from './analyzer/prd'
import { generateTestCases } from './analyzer/testcases'
import { verifyTraceability } from './analyzer/tracer'
import { LlmClient } from './llm/provider'
import { getConfig } from './llm/config'

/**
 * 8 阶段流水线编排。
 * 每个阶段通过 onStage 回调实时推送进度 + 中间结果快照给渲染进程。
 */

export type StageEmitter = (stage: PipelineStage, snapshot?: Partial<AnalysisResult>) => void

const STAGE_NAMES: Record<string, string> = {
  scope: '确定分析范围',
  collect: '采集评价数据',
  clean: '清洗 / 去重 / 结构化',
  classify: '动态分类与分析',
  assess: '证据评估',
  prd: '版本规划与 PRD',
  testcases: '生成测试用例',
  verify: '可追溯性验证'
}

function stage(id: string, status: PipelineStage['status'], extra?: Partial<PipelineStage>): PipelineStage {
  return { id, name: STAGE_NAMES[id] ?? id, status, ...extra }
}

export interface PipelineDeps {
  llm: LlmClient
  onStage: StageEmitter
  isCancelled?: () => boolean
  /** 注入采集（用于测试/缓存回放） */
  collectImpl?: (scope: AnalysisScope) => Promise<{ reviews: RawReview[]; appName: string; cached: boolean; note?: string }>
}

export async function runPipeline(
  input: RunAnalysisInput,
  deps: PipelineDeps
): Promise<AnalysisResult> {
  const { llm, onStage, isCancelled, collectImpl } = deps
  const cfg = getConfig()
  const warnings: string[] = []
  const revisions: string[] = []
  const checkCancel = (): void => {
    if (isCancelled?.()) throw new Error('已取消')
  }

  // ---- 阶段 0：确定范围 ----
  onStage(stage('scope', 'running'))
  let appId = input.appId
  let appName = ''
  let country = input.country ?? cfg.appstoreCountry

  if (input.appUrl && !input.importedReviews) {
    const parsed = parseAppStoreUrl(input.appUrl)
    if (!parsed.valid) throw new Error(parsed.error ?? '链接无效')
    appId = parsed.appId
    country = parsed.country
  }

  const scope: AnalysisScope = {
    appId: appId ?? 'imported',
    appName: '（待采集）',
    country,
    maxPages: input.maxPages ?? cfg.appstoreMaxPages,
    goal: input.goal,
    versionFilter: input.versionFilter,
    minRating: input.minRating,
    maxRating: input.maxRating
  }
  onStage(stage('scope', 'done', { message: `应用 ID=${scope.appId}，国家=${scope.country}` }), { scope })
  checkCancel()

  // ---- 阶段 1：采集 ----
  onStage(stage('collect', 'running'))
  let rawReviews: RawReview[]
  let cached = false
  let collectNote: string | undefined

  if (input.importedReviews) {
    rawReviews = input.importedReviews
    appName = '（导入数据）'
    cached = false
    collectNote = input.importedMeta?.source === 'import' ? `导入 ${rawReviews.length} 条评价` : undefined
    onStage(stage('collect', 'done', { message: `导入 ${rawReviews.length} 条评价` }), { rawReviews })
  } else {
    try {
      if (collectImpl) {
        const res = await collectImpl(scope)
        rawReviews = res.reviews
        appName = res.appName
        cached = res.cached
        collectNote = res.note
      } else {
        const res = await collectFromRss({
          appId: scope.appId,
          country,
          maxPages: scope.maxPages,
          intervalMs: cfg.appstoreIntervalMs,
          onPage: (page, count) => {
            onStage(stage('collect', 'running', { message: `第 ${page} 页，新增 ${count} 条` }))
          }
        })
        rawReviews = res.reviews
        appName = res.appName
      }
      onStage(stage('collect', 'done', { message: `采集到 ${rawReviews.length} 条评价` }), { rawReviews })
    } catch (e) {
      onStage(stage('collect', 'error', { error: e instanceof Error ? e.message : String(e) }))
      throw e
    }
  }
  scope.appName = appName || scope.appName
  if (collectNote) warnings.push(collectNote)
  checkCancel()

  // ---- 阶段 2：清洗 ----
  onStage(stage('clean', 'running'))
  const cleaned = cleanReviews(rawReviews, scope)
  onStage(
    stage('clean', 'done', {
      message: `清洗后 ${cleaned.clean.length} 条（去重 ${cleaned.removedDuplicates} 条）`
    }),
    { cleanReviews: cleaned.clean, stats: cleaned.stats }
  )
  checkCancel()

  // ---- 阶段 3：动态分类 ----
  onStage(stage('classify', 'running', { message: '模型动态发现主题中…' }))
  const findingsRes = await discoverFindings(llm, cleaned.clean, scope.goal)
  if (findingsRes.truncated && findingsRes.truncationNote) warnings.push(findingsRes.truncationNote)
  onStage(
    stage('classify', 'done', { message: `发现 ${findingsRes.findings.length} 个主题` }),
    { findings: findingsRes.findings }
  )
  checkCancel()

  // ---- 阶段 4：证据评估 ----
  onStage(stage('assess', 'running'))
  const assumedCount = findingsRes.findings.filter((f) => f.isAssumption).length
  const lowConfidence = findingsRes.findings.filter((f) => f.confidence < 0.5).length
  onStage(
    stage('assess', 'done', {
      message: `假设 ${assumedCount} 条，低置信度 ${lowConfidence} 条`,
      revisions
    }),
    { findings: findingsRes.findings }
  )
  checkCancel()

  // ---- 阶段 5：PRD ----
  onStage(stage('prd', 'running', { message: '生成版本规划与 PRD…' }))
  const prd = await generatePRD(llm, findingsRes.findings, scope.goal)
  onStage(
    stage('prd', 'done', { message: `生成 ${prd.requirements.length} 条需求，${prd.versions.length} 个版本` }),
    { prd }
  )
  checkCancel()

  // ---- 阶段 6：测试用例 ----
  onStage(stage('testcases', 'running', { message: '生成测试用例…' }))
  const testCases = await generateTestCases(llm, prd.requirements, findingsRes.findings)
  onStage(stage('testcases', 'done', { message: `生成 ${testCases.length} 条测试用例` }), { testCases })
  checkCancel()

  // ---- 阶段 7：追溯验证 ----
  onStage(stage('verify', 'running'))
  const trace = verifyTraceability(cleaned.clean, findingsRes.findings, prd.requirements, testCases)
  const traceErrors = trace.issues.filter((i) => i.severity === 'error')
  const traceWarnings = trace.issues.filter((i) => i.severity === 'warning')
  onStage(
    stage('verify', trace.passed ? 'done' : 'revised', {
      message: trace.passed
        ? '追溯链验证通过'
        : `追溯链存在 ${traceErrors.length} 个错误、${traceWarnings.length} 个警告`,
      revisions: traceErrors.map((i) => i.message)
    }),
    { trace }
  )

  const result: AnalysisResult = {
    scope,
    rawReviews,
    cleanReviews: cleaned.clean,
    stats: cleaned.stats,
    findings: findingsRes.findings,
    prd,
    testCases,
    trace,
    collectedAt: new Date().toISOString(),
    cached,
    warnings
  }

  return result
}
