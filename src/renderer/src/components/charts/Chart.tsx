import ReactECharts from 'echarts-for-react'
import type { EChartsOption } from 'echarts'

/** ECharts 统一封装：暗色主题 + 霓虹配色 */
const BASE_GRID = { left: 40, right: 20, top: 30, bottom: 40 }

export const COLORS = ['#a78bfa', '#22d3ee', '#ec4899', '#a3e635', '#f59e0b', '#38bdf8']

export function Chart({ option, height = 240 }: { option: EChartsOption; height?: number }): JSX.Element {
  const merged: EChartsOption = {
    color: COLORS,
    textStyle: { color: '#cbd5e1', fontFamily: 'Inter, sans-serif' },
    ...option
  }
  return (
    <ReactECharts
      option={merged}
      style={{ height, width: '100%' }}
      notMerge
      lazyUpdate
      opts={{ renderer: 'canvas' }}
    />
  )
}

export { BASE_GRID }
