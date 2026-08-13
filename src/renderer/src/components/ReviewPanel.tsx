import { useMemo, useState } from 'react'
import type { AnalysisResult } from '@shared/types'

export function ReviewPanel({ result }: { result: AnalysisResult }): JSX.Element {
  const [query, setQuery] = useState('')
  const [ratingFilter, setRatingFilter] = useState<number | null>(null)

  const reviews = useMemo(() => {
    let list = result.cleanReviews
    if (ratingFilter) list = list.filter((r) => r.rating === ratingFilter)
    if (query.trim()) {
      const q = query.trim().toLowerCase()
      list = list.filter(
        (r) => r.content.toLowerCase().includes(q) || r.title.toLowerCase().includes(q) || r.author.toLowerCase().includes(q)
      )
    }
    return list
  }, [result.cleanReviews, query, ratingFilter])

  return (
    <div className="flex flex-col gap-3">
      <div className="glass flex flex-wrap items-center gap-3 p-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索关键词…"
          className="flex-1 rounded-lg border border-white/10 bg-black/20 px-3 py-1.5 text-sm outline-none focus:border-violet-400/60"
        />
        <div className="flex gap-1">
          {[null, 5, 4, 3, 2, 1].map((r) => (
            <button
              key={r ?? 'all'}
              onClick={() => setRatingFilter(r)}
              className={`rounded-lg px-2.5 py-1 text-xs transition ${
                ratingFilter === r ? 'bg-violet-600/80 text-white' : 'bg-white/5 text-slate-400 hover:text-white'
              }`}
            >
              {r === null ? '全部' : `${r}★`}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500">{reviews.length} 条</span>
      </div>

      <div className="flex flex-col gap-2">
        {reviews.map((r) => (
          <div key={r.reviewIndex} className="glass p-3 transition hover:border-white/15">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-display font-semibold text-cyan-300">#{r.reviewIndex}</span>
              <span className={`${r.rating <= 2 ? 'text-rose-300' : r.rating === 3 ? 'text-amber-300' : 'text-emerald-300'}`}>
                {'★'.repeat(r.rating)}
                {'☆'.repeat(5 - r.rating)}
              </span>
              {r.version && <span className="rounded bg-white/5 px-1.5 py-0.5 text-slate-500">v{r.version}</span>}
              <span className="ml-auto text-slate-500">{r.author}</span>
            </div>
            {r.title && <div className="mt-1 text-sm font-medium text-slate-200">{r.title}</div>}
            <p className="mt-1 text-sm leading-relaxed text-slate-300">{r.content}</p>
            {r.date && <div className="mt-1 text-[10px] text-slate-600">{r.date}</div>}
          </div>
        ))}
        {reviews.length === 0 && (
          <div className="glass p-6 text-center text-sm text-slate-500">没有匹配的评价</div>
        )}
      </div>
    </div>
  )
}
