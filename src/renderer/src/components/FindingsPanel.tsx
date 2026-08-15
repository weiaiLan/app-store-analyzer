import { useState } from 'react'
import type { AnalysisResult, Finding } from '@shared/types'
import { motion } from 'framer-motion'

function basisBadge(f: Finding): { text: string; cls: string } {
  if (f.confidenceBasis === 'statistical') return { text: '统计', cls: 'bg-blue-50 text-blue-700 border-blue-200' }
  if (f.confidenceBasis === 'assumption') return { text: '假设', cls: 'bg-amber-50 text-amber-700 border-amber-200' }
  return { text: '模型', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' }
}

function sentimentBadge(s: Finding['sentiment']): { text: string; cls: string } {
  const map = {
    negative: { text: '负面', cls: 'text-red-600 bg-red-50' },
    positive: { text: '正面', cls: 'text-emerald-600 bg-emerald-50' },
    neutral: { text: '中性', cls: 'text-gray-600 bg-gray-100' },
    mixed: { text: '混合', cls: 'text-amber-600 bg-amber-50' }
  }
  return map[s]
}

export function FindingsPanel({ result }: { result: AnalysisResult }): JSX.Element {
  const [expanded, setExpanded] = useState<string | null>(result.findings[0]?.id ?? null)

  return (
    <div className="flex flex-col gap-3">
      <div className="card p-3">
        <p className="text-xs text-gray-500">
          共 <span className="font-semibold text-gray-900">{result.findings.length}</span> 个主题发现，按重要性排序。
          每个发现均附证据（来源评价编号、样本数、置信度、矛盾反馈）。
        </p>
      </div>

      {result.findings.map((f, i) => {
        const bb = basisBadge(f)
        const sb = sentimentBadge(f.sentiment)
        const open = expanded === f.id
        const confidencePct = Math.round(f.confidence * 100)

        return (
          <motion.div
            key={f.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.04 }}
            className={`card card-hover cursor-pointer p-4 transition ${open ? 'border-blue-300' : ''}`}
            onClick={() => setExpanded(open ? null : f.id)}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-xs font-semibold text-gray-400">{f.id}</span>
                  <span className="text-sm font-semibold text-gray-900">{f.theme}</span>
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] ${bb.cls}`}>{bb.text}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] ${sb.cls}`}>{sb.text}</span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-gray-600">{f.summary}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <div className="text-xs text-gray-500">
                  样本 <span className="font-semibold text-blue-600">{f.evidence.sampleCount}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-gray-200">
                    <div
                      className={`h-full rounded-full ${
                        f.confidence >= 0.8 ? 'bg-emerald-500' : f.confidence >= 0.5 ? 'bg-blue-500' : 'bg-amber-500'
                      }`}
                      style={{ width: `${confidencePct}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-gray-400">{confidencePct}%</span>
                </div>
              </div>
            </div>

            {open && (
              <div className="mt-3 space-y-2 border-t border-gray-200 pt-3 text-xs">
                {f.uncertainty && (
                  <div className="text-amber-700">⚠ 不确定性：{f.uncertainty}</div>
                )}
                {f.conflictingEvidence.length > 0 && (
                  <div>
                    <span className="font-medium text-gray-500">矛盾证据：</span>
                    <ul className="ml-4 mt-1 list-disc space-y-0.5 text-red-600">
                      {f.conflictingEvidence.map((c, j) => (
                        <li key={j}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {f.evidence.excerpts.length > 0 && (
                  <div>
                    <span className="font-medium text-gray-500">来源摘录：</span>
                    <ul className="ml-4 mt-1 space-y-1">
                      {f.evidence.excerpts.map((e, j) => (
                        <li key={j} className="rounded bg-gray-50 px-2 py-1 text-gray-700">
                          “{e}”
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="text-gray-400">
                  来源评价：{f.evidence.sourceReviewIds.slice(0, 30).map((id) => `#${id}`).join('、')}
                  {f.evidence.sourceReviewIds.length > 30 ? ` 等 ${f.evidence.sourceReviewIds.length} 条` : ''}
                </div>
              </div>
            )}
          </motion.div>
        )
      })}
    </div>
  )
}
