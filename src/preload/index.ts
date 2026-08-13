import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type RunAnalysisInput, type ProviderProbe, type StageUpdatePayload } from '../shared/ipc'
import type { AnalysisResult, CollectionMeta, RawReview } from '../shared/types'

/**
 * preload：通过 contextBridge 暴露受控 API 给渲染进程（contextIsolation 开启）。
 */
const api = {
  runAnalysis: (input: RunAnalysisInput): Promise<AnalysisResult> =>
    ipcRenderer.invoke(IPC.runAnalysis, input),
  importReviews: (text: string): Promise<{ reviews: RawReview[]; meta: CollectionMeta }> =>
    ipcRenderer.invoke(IPC.importReviews, text),
  probeProvider: (): Promise<ProviderProbe> => ipcRenderer.invoke(IPC.probeProvider),
  cancel: (): Promise<boolean> => ipcRenderer.invoke(IPC.cancel),

  onStage: (cb: (payload: StageUpdatePayload) => void): (() => void) => {
    const listener = (_e: unknown, payload: StageUpdatePayload): void => cb(payload)
    ipcRenderer.on(IPC.stageUpdate, listener)
    return () => ipcRenderer.removeListener(IPC.stageUpdate, listener)
  },
  onResult: (cb: (result: AnalysisResult) => void): (() => void) => {
    const listener = (_e: unknown, result: AnalysisResult): void => cb(result)
    ipcRenderer.on(IPC.result, listener)
    return () => ipcRenderer.removeListener(IPC.result, listener)
  },
  onError: (cb: (message: string) => void): (() => void) => {
    const listener = (_e: unknown, message: string): void => cb(message)
    ipcRenderer.on(IPC.error, listener)
    return () => ipcRenderer.removeListener(IPC.error, listener)
  }
}

contextBridge.exposeInMainWorld('api', api)

export type Api = typeof api
