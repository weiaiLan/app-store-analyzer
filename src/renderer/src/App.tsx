import { useEffect, useMemo, useState } from 'react'
import type { AnalysisResult, PipelineStage } from '@shared/types'
import type { ProviderProbe, StageUpdatePayload } from '@shared/ipc'
import { api } from './lib/api'
import { InputPanel, type InputState } from './components/InputPanel'
import { PipelineProgress } from './components/PipelineProgress'
import { StatsOverview } from './components/StatsOverview'
import { FindingsPanel } from './components/FindingsPanel'
import { PrdPanel } from './components/PrdPanel'
import { TestCasePanel } from './components/TestCasePanel'
import { TracePanel } from './components/TracePanel'
import { ReviewPanel } from './components/ReviewPanel'
import { motion, AnimatePresence } from 'framer-motion'

type Tab = 'overview' | 'findings' | 'prd' | 'testcases' | 'trace' | 'reviews'

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'overview', label: '总览', icon: '◈' },
  { id: 'findings', label: '发现', icon: '✦' },
  { id: 'prd', label: 'PRD', icon: '❖' },
  { id: 'testcases', label: '测试用例', icon: '✓' },
  { id: 'trace', label: '追溯链', icon: '⑂' },
  { id: 'reviews', label: '原始数据', icon: '☰' }
]

export default function App(): JSX.Element {
  const [provider, setProvider] = useState<ProviderProbe | null>(null)
  const [running, setRunning] = useState(false)
  const [stages, setStages] = useState<PipelineStage[]>([])
  const [result, setResult] = useState<AnalysisResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<Tab>('overview')

  useEffect(() => {
    api.probeProvider().then(setProvider)
  }, [])

  useEffect(() => {
    const offStage = api.onStage((payload: StageUpdatePayload) => {
      setStages((prev) => {
        const idx = prev.findIndex((s) => s.id === payload.stage.id)
        if (idx === -1) return [...prev, payload.stage]
        const next = [...prev]
        next[idx] = { ...next[idx], ...payload.stage }
        return next
      })
    })
    const offResult = api.onResult((r) => {
      setResult(r)
      setRunning(false)
    })
    const offError = api.onError((m) => {
      setError(m)
      setRunning(false)
    })
    return () => {
      offStage()
      offResult()
      offError()
    }
  }, [])

  const handleStart = async (input: InputState): Promise<void> => {
    setRunning(true)
    setError(null)
    setResult(null)
    setStages([])
    setActiveTab('overview')
    try {
      await api.runAnalysis({
        appUrl: input.appUrl || undefined,
        goal: input.goal || undefined,
        versionFilter: input.versionFilter || undefined,
        minRating: input.minRating ?? undefined,
        maxRating: input.maxRating ?? undefined,
        importedReviews: input.importedReviews?.length ? input.importedReviews : undefined,
        importedMeta: input.importedMeta
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setRunning(false)
    }
  }

  const activeStage = useMemo(
    () => stages.find((s) => s.status === 'running') ?? null,
    [stages]
  )

  const tabContent = (): JSX.Element => {
    if (!result) return <EmptyState running={running} activeStage={activeStage} error={error} />
    switch (activeTab) {
      case 'overview':
        return <StatsOverview result={result} />
      case 'findings':
        return <FindingsPanel result={result} />
      case 'prd':
        return <PrdPanel result={result} />
      case 'testcases':
        return <TestCasePanel result={result} />
      case 'trace':
        return <TracePanel result={result} />
      case 'reviews':
        return <ReviewPanel result={result} />
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <Header provider={provider} />

      <div className="flex flex-1 gap-4 overflow-hidden p-4">
        <InputPanel
          running={running}
          onStart={handleStart}
          onCancel={() => api.cancel()}
        />

        <main className="flex flex-1 flex-col overflow-hidden">
          <PipelineProgress stages={stages} running={running} />

          {result && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    activeTab === t.id
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-white text-gray-600 border border-gray-200 hover:text-gray-900'
                  }`}
                >
                  <span className="mr-1 opacity-70">{t.icon}</span>
                  {t.label}
                </button>
              ))}
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab + (result ? 'r' : 'e')}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25 }}
              >
                {tabContent()}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
    </div>
  )
}

function Header({ provider }: { provider: ProviderProbe | null }): JSX.Element {
  const status = provider?.active
  const badge =
    status === 'cloud'
      ? { text: 'Claude 云端', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
      : status === 'deepseek'
        ? { text: 'DeepSeek 云端', cls: 'bg-blue-50 text-blue-700 border-blue-200' }
        : status === 'local'
          ? { text: 'Ollama 本地', cls: 'bg-cyan-50 text-cyan-700 border-cyan-200' }
          : { text: '模型未就绪', cls: 'bg-gray-100 text-gray-500 border-gray-200' }

  return (
    <header className="flex items-center justify-between border-b border-gray-200 bg-white px-5 py-3">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 font-display text-lg font-bold text-white">
          A
        </div>
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-gray-900">
            App Store<span className="text-blue-600">分析工具</span>
          </h1>
          <p className="text-xs text-gray-500">从用户评价到产品计划 · 全链路可追溯</p>
        </div>
      </div>

      <div className={`rounded-full border px-3 py-1 text-xs font-medium ${badge.cls}`}>
        <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-current align-middle" />
        {badge.text}
      </div>
    </header>
  )
}

function EmptyState({
  running,
  activeStage,
  error
}: {
  running: boolean
  activeStage: PipelineStage | null
  error: string | null
}): JSX.Element {
  if (error) {
    return (
      <div className="card border-red-200 bg-red-50 p-6">
        <div className="mb-2 flex items-center gap-2 text-red-600">
          <span className="text-lg">✕</span>
          <span className="font-semibold">分析失败</span>
        </div>
        <p className="text-sm text-gray-700">{error}</p>
        <p className="mt-3 text-xs text-gray-500">
          提示：请检查网络、App Store 链接是否有效，或是否已配置模型（ANTHROPIC_API_KEY / DEEPSEEK_API_KEY / 本地 Ollama）。
        </p>
      </div>
    )
  }
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
      <div className="text-6xl text-gray-300">◌</div>
      <div>
        <p className="font-display text-lg font-semibold text-gray-700">
          {running ? (activeStage ? `正在${activeStage.name}…` : '准备中…') : '输入一个 App Store 链接开始分析'}
        </p>
        <p className="mt-1 text-sm text-gray-500">
          {running
            ? '系统将自动完成 8 个阶段：采集 → 清洗 → 分类 → 评估 → PRD → 测试用例 → 追溯验证'
            : '支持美国 App Store 链接、JSON/CSV 数据导入，以及自定义分析目标'}
        </p>
      </div>
    </div>
  )
}
