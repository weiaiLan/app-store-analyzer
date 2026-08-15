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
    <div className="card mb-3 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-display text-sm font-semibold text-gray-800">执行进度</h3>
        <span className="text-xs text-gray-400">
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
                <div className="relative mx-1 h-0.5 flex-1 overflow-hidden rounded bg-gray-200">
                  <motion.div
                    className={`absolute inset-y-0 left-0 rounded ${isError ? 'bg-red-400' : 'bg-blue-500'}`}
                    initial={false}
                    animate={{ width: isDone || isRevised || isRunning ? '100%' : '0%' }}
                    transition={{ duration: 0.4 }}
                  />
                </div>
              )}

              <div className="flex flex-col items-center" title={`${s.name}${s.message ? `：${s.message}` : ''}`}>
                <motion.div
                  animate={isRunning ? { scale: [1, 1.12, 1] } : {}}
                  transition={isRunning ? { repeat: Infinity, duration: 1.2 } : {}}
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-xs ${
                    isError
                      ? 'bg-red-50 text-red-600'
                      : isRevised
                        ? 'bg-amber-50 text-amber-600'
                        : isDone || isRunning
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-100 text-gray-400'
                  }`}
                >
                  {isDone || isRevised ? '✓' : isRunning ? '⋯' : ICONS[s.id]}
                </motion.div>
                <span className="mt-1 max-w-16 truncate text-[10px] text-gray-500">{s.name}</span>
              </div>
            </div>
          )
        })}
      </div>

      {stages.map((s) =>
        s.status === 'running' && s.message ? (
          <p key={s.id} className="mt-3 text-center text-xs text-blue-600">
            {s.message}
          </p>
        ) : null
      )}

      {stages
        .filter((s) => s.revisions?.length)
        .map((s) => (
          <div key={s.id} className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-700">
            <span className="font-medium">修订：</span>
            {s.revisions?.join('；')}
          </div>
        ))}
    </div>
  )
}
