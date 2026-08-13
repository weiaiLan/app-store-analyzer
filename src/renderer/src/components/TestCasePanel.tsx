import { useState } from 'react'
import type { AnalysisResult } from '@shared/types'
import { motion } from 'framer-motion'

export function TestCasePanel({ result }: { result: AnalysisResult }): JSX.Element {
  const [expanded, setExpanded] = useState<string | null>(null)

  return (
    <div className="flex flex-col gap-3">
      <div className="glass p-3">
        <p className="text-xs text-slate-400">
          共 <span className="font-semibold text-white">{result.testCases.length}</span> 条测试用例，
          每条关联其验证的需求与来源评价。
        </p>
      </div>

      {result.testCases.map((tc, i) => {
        const open = expanded === tc.id
        return (
          <motion.div
            key={tc.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.03 }}
            className={`glass glass-hover cursor-pointer p-4 transition ${open ? 'border-cyan-400/40' : ''}`}
            onClick={() => setExpanded(open ? null : tc.id)}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-display text-xs font-semibold text-slate-500">{tc.id}</span>
                  <span className="text-sm font-semibold text-slate-100">{tc.title}</span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  <span className="text-cyan-300">验证：</span>
                  {tc.verifies || '—'}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-white/5 px-2 py-0.5 text-[10px] text-slate-400">
                {tc.requirementIds.length} 需求
              </span>
            </div>

            {open && (
              <div className="mt-3 space-y-2 border-t border-white/5 pt-3 text-xs">
                {tc.description && <p className="text-slate-300">{tc.description}</p>}
                {tc.steps.length > 0 && (
                  <div>
                    <span className="font-medium text-slate-400">步骤：</span>
                    <ol className="ml-4 mt-1 list-decimal space-y-0.5 text-slate-300">
                      {tc.steps.map((s, j) => (
                        <li key={j}>{s}</li>
                      ))}
                    </ol>
                  </div>
                )}
                {tc.expectedResult && (
                  <div>
                    <span className="font-medium text-emerald-300">预期结果：</span>
                    <span className="text-slate-300">{tc.expectedResult}</span>
                  </div>
                )}
                <div className="flex flex-wrap gap-1 text-[10px] text-slate-500">
                  <span>关联需求：{tc.requirementIds.join('、')}</span>
                  <span className="mx-1 text-slate-600">|</span>
                  <span>来源评价：{tc.sourceReviewIds.slice(0, 20).map((id) => `#${id}`).join('、') || '无'}</span>
                </div>
              </div>
            )}
          </motion.div>
        )
      })}
    </div>
  )
}
