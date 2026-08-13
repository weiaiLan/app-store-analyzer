import type { PipelineStage } from '@shared/types'
import { motion } from 'framer-motion'

const ICONS: Record<string, string> = {
  scope: '◎',
  collect: '⬇',
  clean: '✦',
  classify: '◈',
  assess: '⚖',
  prd: '❖',
  testcases: '✓',
  verify: '⑂'
}

export function PipelineProgress({
  stages,
  running
}: {
  stages: PipelineStage[]
  running: boolean
}): JSX.Element | null {
  if (stages.length === 0) return null

  const currentIdx = stages.findIndex((s) => s.status === 'running')
  const hasDone = stages.some((s) => s.status === 'done' || s.status === 'revised')

  return (
    <div className="glass mb-3 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-display text-sm font-semibold text-slate-200">执行进度</h3>
        <span className="text-xs text-slate-500">
          {running ? '运行中…' : hasDone ? '已完成' : '等待'}
        </span>
      </div>

      <div className="flex items-center gap-0">
        {stages.map((s, i) => {
          const isDone = s.status === 'done'
          const isRevised = s.status === 'revised'
          const isRunning = s.status === 'running'
          const isError = s.status === 'error'

          return (
            <div key={s.id} className="flex flex-1 items-center">
              {i > 0 && (
                <div className="relative mx-1 h-0.5 flex-1 overflow-hidden rounded bg-white/10">
                  <motion.div
                    className={`absolute inset-y-0 left-0 rounded ${
                      isError ? 'bg-rose-400' : 'bg-gradient-to-r from-violet-400 to-cyan-400'
                    }`}
                    initial={false}
                    animate={{ width: isDone || isRevised || isRunning ? '100%' : '0%' }}
                    transition={{ duration: 0.4 }}
                  />
                </div>
              )}

              <div className="flex flex-col items-center" title={`${s.name}${s.message ? `：${s.message}` : ''}`}>
                <motion.div
                  animate={
                    isRunning
                      ? { scale: [1, 1.15, 1], boxShadow: '0 0 16px rgba(124,58,237,0.6)' }
                      : {}
                  }
                  transition={isRunning ? { repeat: Infinity, duration: 1.2 } : {}}
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-xs ${
                    isError
                      ? 'bg-rose-500/20 text-rose-300'
                      : isRevised
                        ? 'bg-amber-500/20 text-amber-300'
                        : isDone || isRunning
                          ? 'bg-gradient-to-br from-violet-600 to-cyan-500 text-white'
                          : 'bg-white/5 text-slate-500'
                  }`}
                >
                  {isDone || isRevised ? '✓' : isRunning ? '⋯' : ICONS[s.id]}
                </motion.div>
                <span className="mt-1 max-w-16 truncate text-[10px] text-slate-400">{s.name}</span>
              </div>
            </div>
          )
        })}
      </div>

      {stages.map((s) =>
        s.status === 'running' && s.message ? (
          <p key={s.id} className="mt-3 text-center text-xs text-cyan-300">
            {s.message}
          </p>
        ) : null
      )}

      {stages
        .filter((s) => s.revisions?.length)
        .map((s) => (
          <div key={s.id} className="mt-2 rounded-lg border border-amber-400/20 bg-amber-400/5 p-2 text-xs text-amber-200">
            <span className="font-medium">修订：</span>
            {s.revisions?.join('；')}
          </div>
        ))}
    </div>
  )
}
