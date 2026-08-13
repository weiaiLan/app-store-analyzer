import type { Finding, PRD, Requirement, VersionPlan } from '../../shared/types'
import type { LlmClient, JsonSchema } from '../llm/provider'

/**
 * 阶段 5：版本规划 + PRD 生成 —— 模型驱动。
 * 需求必须追溯到具体的 finding（进而通过 finding 追溯到评价）。
 *
 * 防幻觉 / 保追溯：
 *   模型只需正确引用 finding ID（sourceFindingIds）；每条需求的 sourceReviewIds
 *   由确定性代码从对应 finding 的证据中"并集"推导，模型无法编造评价引用。
 */

interface PrdSchemaOut {
  title: string
  summary: string
  versions: Array<{ version: string; goal: string; scope: string; requirementIds: string[] }>
  requirements: Array<{
    title: string
    description: string
    priority: 'P0' | 'P1' | 'P2' | 'P3'
    versionTarget: string
    sourceFindingIds: string[]
    acceptanceCriteria: string[]
    isAssumption: boolean
  }>
}

const PRD_SCHEMA: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    title: { type: 'string' },
    summary: { type: 'string', description: 'PRD 概述' },
    versions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          version: { type: 'string', description: '如 v1.0 / v2.0' },
          goal: { type: 'string' },
          scope: { type: 'string' },
          requirementIds: { type: 'array', items: { type: 'string' } }
        },
        required: ['version', 'goal', 'scope', 'requirementIds']
      }
    },
    requirements: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          priority: { type: 'string', enum: ['P0', 'P1', 'P2', 'P3'] },
          versionTarget: { type: 'string' },
          sourceFindingIds: { type: 'array', items: { type: 'string' } },
          acceptanceCriteria: { type: 'array', items: { type: 'string' } },
          isAssumption: { type: 'boolean' }
        },
        required: ['title', 'description', 'priority', 'versionTarget', 'sourceFindingIds', 'acceptanceCriteria', 'isAssumption']
      }
    }
  },
  required: ['title', 'summary', 'versions', 'requirements']
}

function buildFindingsContext(findings: Finding[]): string {
  return findings
    .map((f) => {
      const excerpts = f.evidence.excerpts.slice(0, 2).join(' | ')
      return `[${f.id}] ${f.theme} (${f.sentiment}, 样本=${f.evidence.sampleCount}, 置信度=${f.confidence}${f.isAssumption ? ', 假设' : ''})\n  ${f.summary}${excerpts ? `\n  摘录: ${excerpts}` : ''}`
    })
    .join('\n')
}

export async function generatePRD(
  llm: LlmClient,
  findings: Finding[],
  goal?: string
): Promise<PRD> {
  if (findings.length === 0) {
    return { title: '', summary: '无可用发现，无法生成 PRD', versions: [], requirements: [] }
  }

  const findingsCtx = buildFindingsContext(findings)
  const goalLine = goal?.trim() ? `\n分析目标：${goal.trim()}` : ''

  const prompt = `你是一名资深产品经理。以下是基于真实用户评价归纳出的 ${findings.length} 条发现（每条有唯一 ID）。

${goalLine}

请生成一份 PRD，包含：
1. 版本规划：把需求拆分为多个版本（如有必要，单版本也可），说明每个版本的目标与范围。
2. 需求列表：每条需求必须来自上面的发现，sourceFindingIds 引用真实的 finding ID（如 F-001），并给出验收标准。

要求：
- 需求边界清晰，优先级合理（P0 最关键）。
- 每条需求都必须能追溯到至少一个 finding，不得凭空捏造与评价无关的需求。
- 若某发现证据薄弱（标记为"假设"），对应需求 isAssumption 设为 true。
- 一个发现可拆成多条需求，多条发现也可合并为一条需求。

发现列表：
${findingsCtx}`.trim()

  const raw = (await llm.generateJSON(prompt, PRD_SCHEMA, {
    system: '你是严谨的产品经理。需求必须基于给定的发现证据，引用 ID 必须真实存在。'
  })) as PrdSchemaOut

  const findingById = new Map(findings.map((f) => [f.id, f]))
  const validFindingIds = new Set(findingById.keys())

  const requirements: Requirement[] = (raw.requirements ?? []).map((r, i) => {
    const reqId = `R-${String(i + 1).padStart(3, '0')}`
    const sourceFindingIds = Array.from(new Set((r.sourceFindingIds ?? []).filter((id) => validFindingIds.has(id))))

    // 确定性推导 sourceReviewIds：从 finding 证据并集
    const sourceReviewIds = Array.from(
      new Set(sourceFindingIds.flatMap((fid) => findingById.get(fid)?.evidence.sourceReviewIds ?? []))
    ).sort((a, b) => a - b)

    const isAssumption = r.isAssumption || sourceFindingIds.length === 0

    return {
      id: reqId,
      title: r.title ?? '',
      description: r.description ?? '',
      priority: r.priority ?? 'P2',
      versionTarget: r.versionTarget ?? 'v1.0',
      sourceFindingIds,
      sourceReviewIds,
      acceptanceCriteria: r.acceptanceCriteria ?? [],
      isAssumption
    }
  })

  // 版本规划：将模型引用重映射为实际 reqId（R-XXX）
  const indexToId = (n: number): string => `R-${String(n + 1).padStart(3, '0')}`
  const versions: VersionPlan[] = (raw.versions ?? []).map((v) => ({
    version: v.version ?? 'v1.0',
    goal: v.goal ?? '',
    scope: v.scope ?? '',
    requirementIds: Array.from(
      new Set(
        (v.requirementIds ?? []).map((id) => {
          // 兼容模型可能用序号或 R-XXX
          const m = /R-(\d+)/i.exec(id)
          if (m) return `R-${String(Number(m[1])).padStart(3, '0')}`
          const n = Number(id)
          return Number.isInteger(n) ? indexToId(n - 1) : id
        })
      )
    ).filter((id) => requirements.some((r) => r.id === id))
  }))

  return {
    title: raw.title ?? '产品需求文档',
    summary: raw.summary ?? '',
    versions,
    requirements
  }
}
