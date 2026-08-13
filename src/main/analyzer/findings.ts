import type { CleanReview, Finding } from '../../shared/types'
import type { LlmClient, JsonSchema } from '../llm/provider'
import { buildReviewContext } from './context'

/**
 * 阶段 3 + 4：动态分类 + 证据评估 —— 模型驱动。
 * 核心语义任务：从任意应用评价中动态发现主题 / 问题，而非依赖固定关键词映射。
 *
 * 防幻觉：
 *   - 模型必须为每个 finding 引用真实的 reviewIndex（sourceReviewIds）。
 *   - sampleCount 由确定性代码根据引用数计算，模型不能编造数字。
 *   - 引用空集 → 强制标记为假设 (isAssumption=true, basis='assumption')。
 */

interface FindingSchemaOut {
  findings: Array<{
    theme: string
    summary: string
    sentiment: 'negative' | 'positive' | 'neutral' | 'mixed'
    sourceReviewIds: number[]
    excerpts: string[]
    confidence: number
    confidenceBasis: 'statistical' | 'model' | 'assumption'
    conflictingEvidence: string[]
    uncertainty?: string
    isAssumption: boolean
  }>
}

const FINDING_SCHEMA: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          theme: { type: 'string', description: '简短主题名（动态提炼，不要用预设分类）' },
          summary: { type: 'string', description: '该主题的核心问题或现象描述' },
          sentiment: { type: 'string', enum: ['negative', 'positive', 'neutral', 'mixed'] },
          sourceReviewIds: {
            type: 'array',
            items: { type: 'number' },
            description: '支撑该发现的评价编号 [#N] 列表，必须真实存在'
          },
          excerpts: { type: 'array', items: { type: 'string' }, description: '关键评价摘录' },
          confidence: { type: 'number', minimum: 0, maximum: 1, description: '置信度 0-1' },
          confidenceBasis: {
            type: 'string',
            enum: ['statistical', 'model', 'assumption'],
            description: '结论来源：statistical=有明确统计支撑，model=模型语义判断，assumption=推测'
          },
          conflictingEvidence: {
            type: 'array',
            items: { type: 'string' },
            description: '矛盾证据（如有用户持相反意见，如实列出，不要掩盖）'
          },
          uncertainty: { type: 'string', description: '不确定点或数据限制说明' },
          isAssumption: { type: 'boolean', description: '是否为缺乏充分证据的假设' }
        },
        required: ['theme', 'summary', 'sentiment', 'sourceReviewIds', 'excerpts', 'confidence', 'confidenceBasis', 'isAssumption']
      }
    }
  },
  required: ['findings']
}

function buildPrompt(reviews: CleanReview[], contextText: string, goal?: string): string {
  const goalLine = goal?.trim()
    ? `\n分析目标/关注点（用户指定，请优先聚焦）：${goal.trim()}`
    : '\n分析目标：全面识别用户反馈中的问题与亮点。'

  return `你是一名资深产品分析师。以下是某个移动应用的 ${reviews.length} 条真实用户评价（带稳定编号 [#N]）。

${goalLine}

请完成两项任务：
1. 动态发现主题：阅读评价，归纳出用户反复提及的主题/问题（不要套用任何预设分类法，主题应来自数据本身）。
2. 证据评估：为每个主题标注支撑证据、置信度、矛盾反馈与不确定性。

要求：
- 每条 finding 的 sourceReviewIds 必须是评价中真实存在的 [#N] 编号，不得编造。
- 对于缺乏充分证据、仅凭少量或模糊评价得出的结论，isAssumption 设为 true，confidenceBasis 设为 assumption。
- 若存在相互矛盾的反馈（如部分用户称赞某功能、部分抱怨），在 conflictingEvidence 中如实列出，不得掩盖。
- 置信度 confidence：证据充分(多评价、具体)给 0.8-1.0，一般 0.5-0.8，薄弱/推测 <0.5。
- 主题数量控制在 3-12 个，按重要性排序。

评价数据：
${contextText}`.trim()
}

export async function discoverFindings(
  llm: LlmClient,
  reviews: CleanReview[],
  goal?: string
): Promise<{ findings: Finding[]; truncated: boolean; truncationNote?: string }> {
  if (reviews.length === 0) {
    return { findings: [], truncated: false }
  }

  const ctx = buildReviewContext(reviews)
  const prompt = buildPrompt(reviews, ctx.text, goal)

  const raw = (await llm.generateJSON(prompt, FINDING_SCHEMA, {
    system:
      '你是严谨的产品分析师。你的结论必须基于给定的评价证据，引用编号必须真实。绝不编造评价或数据。'
  })) as FindingSchemaOut

  const validIndexes = new Set(reviews.map((r) => r.reviewIndex))

  const findings: Finding[] = (raw.findings ?? []).map((f, i) => {
    // 确定性后处理：引用编号去重并过滤不存在的编号
    const sourceIds = Array.from(new Set((f.sourceReviewIds ?? []).map(Number).filter((n) => validIndexes.has(n))))
    const isAssumption = f.isAssumption || sourceIds.length === 0
    const basis: Finding['confidenceBasis'] = isAssumption && sourceIds.length === 0 ? 'assumption' : f.confidenceBasis

    return {
      id: `F-${String(i + 1).padStart(3, '0')}`,
      theme: f.theme ?? '未命名主题',
      summary: f.summary ?? '',
      sentiment: f.sentiment ?? 'neutral',
      evidence: {
        sourceReviewIds: sourceIds,
        excerpts: f.excerpts ?? [],
        // sampleCount 由确定性代码计算，模型不能编造
        sampleCount: sourceIds.length
      },
      confidence: Math.max(0, Math.min(1, Number(f.confidence) || 0)),
      confidenceBasis: basis,
      conflictingEvidence: f.conflictingEvidence ?? [],
      uncertainty: f.uncertainty,
      isAssumption
    }
  })

  return { findings, truncated: ctx.truncated, truncationNote: ctx.truncationNote }
}
