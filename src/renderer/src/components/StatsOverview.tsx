import type { AnalysisResult } from '@shared/types'
import { Chart, BASE_GRID } from './charts/Chart'
import type { EChartsOption } from 'echarts'
import { motion } from 'framer-motion'

export function StatsOverview({ result }: { result: AnalysisResult }): JSX.Element {
  const { stats, scope, trace, warnings } = result

  const ratingOption: EChartsOption = {
    grid: BASE_GRID,
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: ['1★', '2★', '3★', '4★', '5★'], axisLabel: { color: '#6b7280' } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: '#e5e7eb' } } },
    series: [
      {
        type: 'bar',
        data: [1, 2, 3, 4, 5].map((r) => stats.ratingDistribution[r] ?? 0),
        itemStyle: { borderRadius: [6, 6, 0, 0], color: '#2563eb' },
        barWidth: '55%'
      }
    ]
  }

  const versionData = Object.entries(stats.versionDistribution)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
  const versionOption: EChartsOption = {
    grid: { left: 60, right: 20, top: 20, bottom: 30 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: { type: 'value', splitLine: { lineStyle: { color: '#e5e7eb' } } },
    yAxis: {
      type: 'category',
      data: versionData.map(([v]) => v || '未知'),
      axisLabel: { color: '#6b7280' }
    },
    series: [
      {
        type: 'bar',
        data: versionData.map(([, c]) => c),
        itemStyle: { borderRadius: [0, 6, 6, 0], color: '#0ea5e9' },
        barWidth: '60%'
      }
    ]
  }

  const sentimentOption: EChartsOption = {
    tooltip: { trigger: 'item' },
    series: [
      {
        type: 'pie',
        radius: ['55%', '80%'],
        data: [
          { name: '正面', value: stats.sentimentSplit.positive ?? 0, itemStyle: { color: '#10b981' } },
          { name: '中性', value: stats.sentimentSplit.neutral ?? 0, itemStyle: { color: '#f59e0b' } },
          { name: '负面', value: stats.sentimentSplit.negative ?? 0, itemStyle: { color: '#ef4444' } }
        ],
        label: { color: '#374151' }
      }
    ]
  }

  const cards = [
    { label: '采集评价', value: stats.totalRaw, sub: '原始' },
    { label: '有效评价', value: stats.totalClean, sub: `去重 ${stats.duplicatesRemoved} 条` },
    { label: '平均评分', value: stats.avgRating ? `★ ${stats.avgRating}` : '—', sub: '确定性统计' },
    { label: '发现问题', value: trace.stats.findings, sub: `${result.findings.filter((f) => f.isAssumption).length} 个假设` },
    { label: 'PRD 需求', value: trace.stats.requirements, sub: `${result.prd.versions.length} 个版本` },
    { label: '测试用例', value: trace.stats.testCases, sub: '关联需求' }
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-4">
        <div className="mb-1 flex items-center gap-2">
          <h3 className="font-display text-base font-semibold text-gray-900">{scope.appName}</h3>
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500">
            应用 ID {scope.appId}
          </span>
          {result.cached && (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-700">缓存数据</span>
          )}
        </div>
        <p className="text-xs text-gray-500">
          采集于 {new Date(result.collectedAt).toLocaleString()} · 国家 {scope.country}
          {scope.goal ? ` · 目标：${scope.goal}` : ''}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {cards.map((c, i) => (
          <motion.div
            key={c.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className="card card-hover p-3 text-center"
          >
            <div className="font-display text-2xl font-bold text-gray-900">{c.value}</div>
            <div className="mt-0.5 text-xs text-gray-500">{c.label}</div>
            <div className="text-[10px] text-gray-400">{c.sub}</div>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="card p-4">
          <h4 className="mb-2 text-sm font-medium text-gray-700">评分分布</h4>
          <Chart option={ratingOption} height={220} />
        </div>
        <div className="card p-4">
          <h4 className="mb-2 text-sm font-medium text-gray-700">版本分布</h4>
          <Chart option={versionOption} height={220} />
        </div>
        <div className="card p-4">
          <h4 className="mb-2 text-sm font-medium text-gray-700">情感构成</h4>
          <Chart option={sentimentOption} height={220} />
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="card p-4">
          <h4 className="mb-2 text-sm font-medium text-amber-700">⚠ 数据说明与限制</h4>
          <ul className="list-inside list-disc space-y-1 text-xs text-gray-500">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
