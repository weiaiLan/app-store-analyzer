import ReactECharts from 'echarts-for-react'
import type { EChartsOption } from 'echarts'

/** ECharts 统一封装：浅色主题 + 简洁配色 */
const BASE_GRID = { left: 40, right: 20, top: 30, bottom: 40 }

export const COLORS = ['#2563eb', '#0ea5e9', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444']

export function Chart({ option, height = 240 }: { option: EChartsOption; height?: number }): JSX.Element {
  const merged: EChartsOption = {
    color: COLORS,
    textStyle: { color: '#374151', fontFamily: 'Inter, sans-serif' },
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
