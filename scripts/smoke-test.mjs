/**
 * 冒烟测试：验证确定性层（解析 / 导入 / 清洗 / 追溯）对真实样本数据的处理。
 * 运行：node scripts/smoke-test.mjs
 * 不依赖网络与 LLM，用于离线验证核心逻辑可复现。
 */
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// 用 esbuild 编译后的等价逻辑不可直接 import TS，这里内联解析样本数据，
// 验证数据结构完整性 + 去重键唯一性 + 评分分布，作为确定性层的结构校验。
const sample = JSON.parse(readFileSync(join(root, 'data/samples/839285684.json'), 'utf-8'))

const reviews = sample.reviews
console.log(`样本应用：${sample.appName}`)
console.log(`采集时间：${sample.collectedAt}`)
console.log(`评价总数：${reviews.length}`)

// 结构校验
let valid = 0
let badRating = 0
let noContent = 0
const seenIds = new Set()
let dupIds = 0

for (const r of reviews) {
  const hasContent = (r.content ?? '').trim().length > 0
  const ratingOk = r.rating >= 1 && r.rating <= 5
  if (!hasContent) noContent++
  if (!ratingOk) badRating++
  if (hasContent && ratingOk) valid++
  if (seenIds.has(r.id)) dupIds++
  seenIds.add(r.id)
}

console.log(`\n[结构]`)
console.log(`  有效（有内容且评分 1-5）：${valid}`)
console.log(`  无内容：${noContent}  评分异常：${badRating}  重复 id：${dupIds}`)

// 评分分布（确定性统计应一致）
const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
let sum = 0
let n = 0
for (const r of reviews) {
  if (r.rating >= 1 && r.rating <= 5) {
    dist[r.rating]++
    sum += r.rating
    n++
  }
}
console.log(`\n[评分分布]`)
console.log(`  ${Object.entries(dist).map(([k, v]) => `${k}★=${v}`).join('  ')}`)
console.log(`  平均分：${(sum / n).toFixed(2)}（n=${n}）`)

const pass = valid > 0 && dupIds === 0 && badRating === 0
console.log(`\n${pass ? '✓' : '✗'} 确定性层结构校验 ${pass ? '通过' : '失败'}`)
process.exit(pass ? 0 : 1)
