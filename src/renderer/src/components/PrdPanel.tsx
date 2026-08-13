import type { AnalysisResult, Requirement } from '@shared/types'
import { motion } from 'framer-motion'

const PRIORITY: Record<Requirement['priority'], string> = {
  P0: 'bg-rose-500/20 text-rose-300',
  P1: 'bg-orange-500/20 text-orange-300',
  P2: 'bg-cyan-500/20 text-cyan-300',
  P3: 'bg-white/10 text-slate-300'
}

export function PrdPanel({ result }: { result: AnalysisResult }): JSX.Element {
  const { prd } = result

  return (
    <div className="flex flex-col gap-4">
      <div className="glass flow-border p-4">
        <h3 className="font-display text-lg font-bold text-white">{prd.title}</h3>
        {prd.summary && <p className="mt-1 text-sm text-slate-300">{prd.summary}</p>}
      </div>

      {prd.versions.length > 0 && (
        <div>
          <h4 className="mb-2 text-sm font-semibold text-slate-300">版本规划</h4>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {prd.versions.map((v, i) => (
              <motion.div
                key={v.version}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className="glass glass-hover p-4"
              >
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-display text-sm font-bold text-cyan-300">{v.version}</span>
                  <span className="text-xs text-slate-500">{v.requirementIds.length} 条需求</span>
                </div>
                <p className="text-xs font-medium text-slate-200">{v.goal}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{v.scope}</p>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      <div>
        <h4 className="mb-2 text-sm font-semibold text-slate-300">需求列表（{prd.requirements.length}）</h4>
        <div className="flex flex-col gap-3">
          {prd.requirements.map((r, i) => (
            <motion.div
              key={r.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
              className="glass glass-hover p-4"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-xs font-semibold text-slate-500">{r.id}</span>
                <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${PRIORITY[r.priority]}`}>
                  {r.priority}
                </span>
                <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] text-slate-400">
                  {r.versionTarget}
                </span>
                {r.isAssumption && (
                  <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] text-rose-300">假设</span>
                )}
              </div>
              <h5 className="mt-1.5 text-sm font-semibold text-slate-100">{r.title}</h5>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">{r.description}</p>

              {r.acceptanceCriteria.length > 0 && (
                <div className="mt-2">
                  <span className="text-[11px] font-medium text-slate-500">验收标准：</span>
                  <ul className="ml-4 mt-1 list-disc space-y-0.5 text-xs text-slate-400">
                    {r.acceptanceCriteria.map((a, j) => (
                      <li key={j}>{a}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-2 flex flex-wrap gap-1 text-[10px] text-slate-500">
                <span>来源发现：{r.sourceFindingIds.join('、') || '无'}</span>
                <span className="mx-1 text-slate-600">|</span>
                <span>来源评价：{r.sourceReviewIds.slice(0, 20).map((id) => `#${id}`).join('、') || '无'}</span>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  )
}
