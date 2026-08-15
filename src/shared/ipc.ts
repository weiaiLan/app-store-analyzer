import type {
  AnalysisResult,
  AnalysisScope,
  CollectionMeta,
  PipelineStage,
  RawReview
} from './types'

/**
 * IPC 契约：主进程与渲染进程之间的通道名与事件。
 * 通过 contextBridge 暴露给渲染进程的 API 定义在 preload/index.d.ts。
 */
export const IPC = {
  /** 渲染进程 → 主进程：发起完整分析 */
  runAnalysis: 'analysis:run',
  /** 渲染进程 → 主进程：仅采集（可选单独触发） */
  collect: 'analysis:collect',
  /** 渲染进程 → 主进程：导入评价数据 */
  importReviews: 'analysis:import',
  /** 渲染进程 → 主进程：探测 LLM Provider 可用性 */
  probeProvider: 'llm:probe',
  /** 渲染进程 → 主进程：取消正在进行的分析 */
  cancel: 'analysis:cancel',

  /** 主进程 → 渲染进程：阶段进度推送 */
  stageUpdate: 'pipeline:stage',
  /** 主进程 → 渲染进程：最终结果 */
  result: 'pipeline:result',
  /** 主进程 → 渲染进程：错误 */
  error: 'pipeline:error'
} as const

/** 分析运行入参 */
export interface RunAnalysisInput {
  /** 应用链接或 appId */
  appUrl?: string
  /** 直接指定 appId（导入场景） */
  appId?: string
  goal?: string
  country?: string
  maxPages?: number
  versionFilter?: string
  minRating?: number
  maxRating?: number
  /** 导入评价（绕过采集） */
  importedReviews?: RawReview[]
  importedMeta?: CollectionMeta
}

/** 阶段进度推送负载 */
export interface StageUpdatePayload {
  stage: PipelineStage
  /** 已完成的中间结果（可选，用于实时展示） */
  snapshot?: Partial<AnalysisResult>
}

/** Provider 探测结果 */
export interface ProviderProbe {
  cloud: { available: boolean; model: string; reason?: string }
  deepseek: { available: boolean; model: string; reason?: string }
  local: { available: boolean; model: string; reason?: string }
  active: 'cloud' | 'deepseek' | 'local' | 'none'
}
