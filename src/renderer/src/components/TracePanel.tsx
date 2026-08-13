import type { AnalysisResult } from '@shared/types'
import { Chart } from './charts/Chart'
import type { EChartsOption } from 'echarts'

/**
 * 追溯链可视化：发现 → 需求 → 测试用例 的桑基图（Sankey）。
 * 完整 review 级别的追溯见「原始数据」页与发现详情。
 */
export function TracePanel({ result }: { result: AnalysisResult }): JSX.Element {
  const { trace, findings, prd, testCases } = result

  // 构建 sankey 节点与连线（name 即显示名，links 用同名引用）
  const fName = (id: string): string => {
    const f = findings.find((x) => x.id === id)
    return f ? `${id} ${f.theme}` : id
  }
  const rName = (id: string): string => {
    const r = prd.requirements.find((x) => x.id === id)
    return r ? `${id} ${r.title}` : id
  }
  const tName = (id: string): string => {
    const t = testCases.find((x) => x.id === id)
    return t ? `${id} ${t.title}` : id
  }

  const nodes: { name: string; value: number }[] = [
    ...findings.map((f) => ({ name: fName(f.id), value: f.evidence.sampleCount })),
    ...prd.requirements.map((r) => ({ name: rName(r.id), value: 1 })),
    ...testCases.map((t) => ({ name: tName(t.id), value: 1 }))
  ]

  const links: { source: string; target: string; value: number }[] = []
  prd.requirements.forEach((r) => {
    r.sourceFindingIds.forEach((fid) => {
      if (findings.some((f) => f.id === fid)) links.push({ source: fName(fid), target: rName(r.id), value: 1 })
    })
  })
  testCases.forEach((t) => {
    t.requirementIds.forEach((rid) => {
      if (prd.requirements.some((r) => r.id === rid)) links.push({ source: rName(rid), target: tName(t.id), value: 1 })
    })
  })

  const option: EChartsOption = {
    tooltip: { trigger: 'item', triggerOn: 'mousemove' },
    series: [
      {
        type: 'sankey',
        left: 20,
        right: 20,
        top: 20,
        bottom: 20,
        nodeWidth: 14,
        nodeGap: 14,
        data: nodes,
        links,
        emphasis: { focus: 'adjacency' },
        lineStyle: { color: 'gradient', curveness: 0.5, opacity: 0.25 },
        itemStyle: { borderRadius: 6 },
        label: { color: '#94a3b8', fontSize: 10 },
        levels: [
          { depth: 0, itemStyle: { color: '#7c3aed' } },
          { depth: 1, itemStyle: { color: '#22d3ee' } },
          { depth: 2, itemStyle: { color: '#ec4899' } }
        ]
      }
    ]
  }

  const coverage = trace.stats.reviews
    ? Math.round((trace.stats.linkedReviews / trace.stats.reviews) * 100)
    : 0

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="评价总数" value={trace.stats.reviews} />
        <Stat label="已关联评价" value={trace.stats.linkedReviews} sub={`覆盖 ${coverage}%`} />
        <Stat label="发现 → 需求" value={`${trace.stats.findings} → ${trace.stats.requirements}`} />
        <Stat label="需求 → 用例" value={`${trace.stats.requirements} → ${trace.stats.testCases}`} />
      </div>

      <div className="glass p-4">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-sm font-medium text-slate-300">追溯链（发现 → 需求 → 测试用例）</h4>
          <span className={`rounded-full px-2 py-0.5 text-xs ${trace.passed ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>
            {trace.passed ? '✓ 验证通过' : '✕ 存在错误'}
          </span>
        </div>
        <Chart option={option} height={380} />
      </div>

      {trace.issues.length > 0 && (
        <div className="glass p-4">
          <h4 className="mb-2 text-sm font-medium text-slate-300">验证结果（{trace.issues.length} 条）</h4>
          <div className="space-y-2">
            {trace.issues.map((issue, i) => (
              <div
                key={i}
                className={`rounded-lg border p-3 text-xs ${
                  issue.severity === 'error'
                    ? 'border-rose-400/30 bg-rose-500/5'
                    : 'border-amber-400/20 bg-amber-400/5'
                }`}
              >
                <span className={`mr-2 font-semibold ${issue.severity === 'error' ? 'text-rose-300' : 'text-amber-300'}`}>
                  {issue.severity === 'error' ? '错误' : '警告'}
                </span>
                <span className="text-slate-300">{issue.message}</span>
                {issue.ids.length > 0 && (
                  <span className="ml-2 text-slate-500">({issue.ids.slice(0, 12).join('、')})</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }): JSX.Element {
  return (
    <div className="glass glass-hover p-3 text-center">
      <div className="font-display text-xl font-bold text-white">{value}</div>
      <div className="text-xs text-slate-400">{label}</div>
      {sub && <div className="text-[10px] text-slate-600">{sub}</div>}
    </div>
  )
}
