import type { Finding, Requirement, TestCase } from '../../shared/types'
import type { LlmClient, JsonSchema } from '../llm/provider'

/**
 * 阶段 6：测试用例生成 —— 模型驱动。
 * 每个用例关联其验证的需求 (requirementIds)，并通过需求 → 发现 → 评价的链
 * 由确定性代码推导 sourceReviewIds。用例需能验证"该需求是否解决了评价提出的问题"。
 */

interface TestCasesSchemaOut {
  testCases: Array<{
    title: string
    description: string
    steps: string[]
    expectedResult: string
    requirementIds: string[]
    verifies: string
  }>
}

const TC_SCHEMA: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    testCases: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          steps: { type: 'array', items: { type: 'string' } },
          expectedResult: { type: 'string' },
          requirementIds: { type: 'array', items: { type: 'string' } },
          verifies: { type: 'string', description: '该用例验证解决了哪个用户问题' }
        },
        required: ['title', 'description', 'steps', 'expectedResult', 'requirementIds', 'verifies']
      }
    }
  },
  required: ['testCases']
}

function buildReqsContext(reqs: Requirement[], findings: Finding[]): string {
  const findingById = new Map(findings.map((f) => [f.id, f]))
  return reqs
    .map((r) => {
      const problems = r.sourceFindingIds
        .map((fid) => findingById.get(fid)?.summary ?? '')
        .filter(Boolean)
        .join('；')
      return `[${r.id}] (${r.priority}) ${r.title}\n  描述: ${r.description}\n  验收: ${r.acceptanceCriteria.join('；')}\n  解决的用户问题: ${problems || '无'}`
    })
    .join('\n')
}

export async function generateTestCases(
  llm: LlmClient,
  requirements: Requirement[],
  findings: Finding[]
): Promise<TestCase[]> {
  if (requirements.length === 0) return []

  const reqCtx = buildReqsContext(requirements, findings)

  const prompt = `你是一名资深测试工程师。以下是某应用 PRD 的 ${requirements.length} 条需求（带唯一 ID），每条需求都源于真实用户评价。

请为这些需求生成测试用例。要求：
- 每个用例关联其验证的需求 ID（requirementIds 引用真实 ID，如 R-001）。
- 用例需能验证"该需求是否解决了对应评价提出的用户问题"（verifies 字段说明）。
- 步骤具体可执行，expectedResult 可判定通过/失败。
- 覆盖关键需求（P0/P1 至少各一条），共 8-20 条用例。

需求列表：
${reqCtx}`.trim()

  const raw = (await llm.generateJSON(prompt, TC_SCHEMA, {
    system: '你是严谨的测试工程师。用例必须可执行、可判定，关联的需求 ID 必须真实存在。'
  })) as TestCasesSchemaOut

  const reqById = new Map(requirements.map((r) => [r.id, r]))
  const validReqIds = new Set(reqById.keys())

  return (raw.testCases ?? []).map((tc, i) => {
    const requirementIds = Array.from(
      new Set((tc.requirementIds ?? []).map((id) => /R-(\d+)/i.exec(id)?.[0] ?? id).filter((id) => validReqIds.has(id)))
    )

    // 确定性推导 sourceReviewIds：需求 → 发现 → 评价
    const sourceReviewIds = Array.from(
      new Set(requirementIds.flatMap((rid) => reqById.get(rid)?.sourceReviewIds ?? []))
    ).sort((a, b) => a - b)

    return {
      id: `TC-${String(i + 1).padStart(3, '0')}`,
      title: tc.title ?? '',
      description: tc.description ?? '',
      steps: tc.steps ?? [],
      expectedResult: tc.expectedResult ?? '',
      requirementIds,
      sourceReviewIds,
      verifies: tc.verifies ?? ''
    }
  })
}
