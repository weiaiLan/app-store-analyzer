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
      <div className="card flex flex-wrap items-center gap-3 p-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索关键词…"
          className="flex-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-900 outline-none focus:border-blue-500"
        />
        <div className="flex gap-1">
          {[null, 5, 4, 3, 2, 1].map((r) => (
            <button
              key={r ?? 'all'}
              onClick={() => setRatingFilter(r)}
              className={`rounded-lg px-2.5 py-1 text-xs transition ${
                ratingFilter === r ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-500 hover:text-gray-700'
              }`}
            >
              {r === null ? '全部' : `${r}★`}
            </button>
          ))}
        </div>
        <span className="text-xs text-gray-400">{reviews.length} 条</span>
      </div>

      <div className="flex flex-col gap-2">
        {reviews.map((r) => (
          <div key={r.reviewIndex} className="card p-3 transition hover:border-gray-300">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-display font-semibold text-blue-600">#{r.reviewIndex}</span>
              <span className={`${r.rating <= 2 ? 'text-red-500' : r.rating === 3 ? 'text-amber-500' : 'text-emerald-500'}`}>
                {'★'.repeat(r.rating)}
                {'☆'.repeat(5 - r.rating)}
              </span>
              {r.version && <span className="rounded bg-gray-100 px-1.5 py-0.5 text-gray-500">v{r.version}</span>}
              <span className="ml-auto text-gray-400">{r.author}</span>
            </div>
            {r.title && <div className="mt-1 text-sm font-medium text-gray-800">{r.title}</div>}
            <p className="mt-1 text-sm leading-relaxed text-gray-700">{r.content}</p>
            {r.date && <div className="mt-1 text-[10px] text-gray-400">{r.date}</div>}
          </div>
        ))}
        {reviews.length === 0 && (
          <div className="card p-6 text-center text-sm text-gray-500">没有匹配的评价</div>
        )}
      </div>
    </div>
  )
}
