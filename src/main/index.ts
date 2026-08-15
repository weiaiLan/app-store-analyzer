import { app, BrowserWindow, ipcMain, shell } from 'electron'
import { join } from 'node:path'
import { IPC, type RunAnalysisInput } from '../shared/ipc'
import type { AnalysisResult, AnalysisScope } from '../shared/types'
import { runPipeline, type StageEmitter } from './pipeline'
import { LlmClient } from './llm/provider'
import { probeProviders } from './llm/provider'
import { getConfig } from './llm/config'
import { importReviews } from './collector/importer'
import { collectFromRss } from './collector/rss'
import { loadCached, saveToCache } from './cache'

let mainWindow: BrowserWindow | null = null
let cancelled = false

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0B0F1A',
    title: 'App Store 分析工具',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function emitToRenderer(channel: string, payload: unknown): void {
  mainWindow?.webContents.send(channel, payload)
}

function registerIpc(): void {
  const llm = new LlmClient()

  ipcMain.handle(IPC.probeProvider, async () => {
    try {
      return await probeProviders()
    } catch {
      return {
        cloud: { available: false, model: '' },
        deepseek: { available: false, model: '' },
        local: { available: false, model: '' },
        active: 'none' as const
      }
    }
  })

  ipcMain.handle(IPC.importReviews, async (_e, text: string) => {
    return importReviews(text)
  })

  ipcMain.handle(
    IPC.runAnalysis,
    async (e, input: RunAnalysisInput): Promise<AnalysisResult> => {
      cancelled = false

      const appRoot = app.getAppPath()
      const cfg = getConfig(appRoot)

      const onStage: StageEmitter = (stage, snapshot) => {
        emitToRenderer(IPC.stageUpdate, { stage, snapshot } as never)
      }

      // 采集实现：带缓存读写
      const collectImpl = async (scope: AnalysisScope) => {
        const cacheDir = join(appRoot, 'data/cache')
        const sampleDir = join(appRoot, 'data/samples')
        const cachedData = loadCached(scope.appId, cacheDir, sampleDir)
        if (cachedData) {
          return {
            reviews: cachedData.reviews,
            appName: cachedData.appName,
            cached: true,
            note: `使用缓存数据（采集于 ${cachedData.collectedAt}）`
          }
        }
        const res = await collectFromRss({
          appId: scope.appId,
          country: scope.country,
          maxPages: scope.maxPages,
          intervalMs: cfg.appstoreIntervalMs,
          onPage: (page, count) => {
            emitToRenderer(IPC.stageUpdate, {
              stage: {
                id: 'collect',
                name: '采集评价数据',
                status: 'running',
                message: `第 ${page} 页，新增 ${count} 条`
              },
              snapshot: undefined
            } as never)
          }
        })
        saveToCache(
          {
            appId: scope.appId,
            appName: res.appName,
            country: scope.country,
            collectedAt: new Date().toISOString(),
            reviews: res.reviews
          },
          cacheDir
        )
        return { reviews: res.reviews, appName: res.appName, cached: false }
      }

      const result = await runPipeline(input, {
        llm,
        onStage,
        isCancelled: () => cancelled,
        collectImpl
      })

      emitToRenderer(IPC.result, result as never)
      return result
    }
  )

  ipcMain.handle(IPC.cancel, () => {
    cancelled = true
    return true
  })
}

app.whenReady().then(() => {
  registerIpc()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
