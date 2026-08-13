import type { RunAnalysisInput, ProviderProbe, StageUpdatePayload } from '@shared/ipc'
import type { AnalysisResult, CollectionMeta, RawReview } from '@shared/types'

/** window.api 的类型安全封装（由 preload 注入） */
export const api = {
  runAnalysis: (input: RunAnalysisInput): Promise<AnalysisResult> => window.api.runAnalysis(input),
  importReviews: (text: string): Promise<{ reviews: RawReview[]; meta: CollectionMeta }> =>
    window.api.importReviews(text),
  probeProvider: (): Promise<ProviderProbe> => window.api.probeProvider(),
  cancel: (): Promise<boolean> => window.api.cancel(),
  onStage: (cb: (payload: StageUpdatePayload) => void): (() => void) => window.api.onStage(cb),
  onResult: (cb: (result: AnalysisResult) => void): (() => void) => window.api.onResult(cb),
  onError: (cb: (message: string) => void): (() => void) => window.api.onError(cb)
}
