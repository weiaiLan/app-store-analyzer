import { useRef, useState } from 'react'
import type { CollectionMeta, RawReview } from '@shared/types'
import { api } from '../lib/api'

export interface InputState {
  appUrl: string
  goal: string
  versionFilter?: string
  minRating?: number
  maxRating?: number
  importedReviews?: RawReview[]
  importedMeta?: CollectionMeta
}

const EXAMPLE_URL = 'https://apps.apple.com/us/app/workout-for-women-home-gym/id839285684'

export function InputPanel({
  running,
  onStart,
  onCancel
}: {
  running: boolean
  onStart: (input: InputState) => Promise<void>
  onCancel: () => void
}): JSX.Element {
  const [appUrl, setAppUrl] = useState(EXAMPLE_URL)
  const [goal, setGoal] = useState('')
  const [versionFilter, setVersionFilter] = useState('')
  const [minRating, setMinRating] = useState('')
  const [maxRating, setMaxRating] = useState('')
  const [imported, setImported] = useState<RawReview[] | null>(null)
  const [importName, setImportName] = useState('')
  const [importError, setImportError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const handleFile = async (file: File): Promise<void> => {
    setImportError('')
    try {
      const text = await file.text()
      const res = await api.importReviews(text)
      setImported(res.reviews)
      setImportName(`${file.name} · ${res.meta.count} 条`)
    } catch (e) {
      setImportError(e instanceof Error ? e.message : String(e))
      setImported(null)
      setImportName('')
    }
  }

  const start = async (): Promise<void> => {
    await onStart({
      appUrl,
      goal,
      versionFilter: versionFilter || undefined,
      minRating: minRating ? Number(minRating) : undefined,
      maxRating: maxRating ? Number(maxRating) : undefined,
      importedReviews: imported ?? undefined,
      importedMeta: imported
        ? { source: 'import' as const, country: 'us', count: imported.length, cached: false }
        : undefined
    })
  }

  return (
    <aside className="glass flex w-80 shrink-0 flex-col gap-4 overflow-y-auto p-4">
      <div>
        <h2 className="font-display mb-1 text-sm font-semibold text-slate-200">分析目标</h2>
        <p className="mb-3 text-xs text-slate-500">输入应用链接与你的关注点</p>

        <label className="mb-1 block text-xs font-medium text-slate-400">App Store 链接</label>
        <input
          value={appUrl}
          onChange={(e) => {
            setAppUrl(e.target.value)
            setImported(null)
            setImportName('')
          }}
          placeholder="https://apps.apple.com/us/app/.../id839285684"
          className="w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-violet-400/60 focus:ring-2 focus:ring-violet-500/20"
          disabled={running}
        />

        <label className="mt-3 mb-1 block text-xs font-medium text-slate-400">分析目标 / 限制（可选）</label>
        <textarea
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="例如：关注订阅转化率、锻炼可用性、特定版本、低评分评价…"
          rows={3}
          className="w-full resize-none rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-slate-100 outline-none transition focus:border-violet-400/60 focus:ring-2 focus:ring-violet-500/20"
          disabled={running}
        />

        <div className="mt-3 grid grid-cols-3 gap-2">
          <div>
            <label className="mb-1 block text-xs text-slate-500">版本</label>
            <input
              value={versionFilter}
              onChange={(e) => setVersionFilter(e.target.value)}
              placeholder="如 2.1"
              className="w-full rounded-lg border border-white/10 bg-black/20 px-2 py-1.5 text-sm outline-none focus:border-violet-400/60"
              disabled={running}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">最低分</label>
            <input
              type="number"
              min={1}
              max={5}
              value={minRating}
              onChange={(e) => setMinRating(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-black/20 px-2 py-1.5 text-sm outline-none focus:border-violet-400/60"
              disabled={running}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">最高分</label>
            <input
              type="number"
              min={1}
              max={5}
              value={maxRating}
              onChange={(e) => setMaxRating(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-black/20 px-2 py-1.5 text-sm outline-none focus:border-violet-400/60"
              disabled={running}
            />
          </div>
        </div>
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-400">导入评价数据（可选，JSON/CSV）</span>
          <button
            onClick={() => fileRef.current?.click()}
            className="text-xs text-cyan-300 hover:text-cyan-200"
            disabled={running}
          >
            选择文件
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".json,.csv"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
        />
        {importName && (
          <div className="rounded-lg border border-cyan-400/20 bg-cyan-400/10 px-2 py-1 text-xs text-cyan-200">
            ✓ {importName}
          </div>
        )}
        {importError && <div className="mt-1 text-xs text-rose-300">{importError}</div>}
      </div>

      <div className="mt-auto flex gap-2">
        {running ? (
          <button
            onClick={onCancel}
            className="flex-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm font-semibold text-rose-300 transition hover:bg-rose-500/20"
          >
            取消分析
          </button>
        ) : (
          <button
            onClick={start}
            className="flow-border flex-1 rounded-lg bg-gradient-to-r from-violet-600 via-fuchsia-600 to-cyan-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-900/40 transition hover:brightness-110"
          >
            开始分析 →
          </button>
        )}
      </div>
    </aside>
  )
}
