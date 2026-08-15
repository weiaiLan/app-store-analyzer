/**
 * 启动包装器：清除 ELECTRON_RUN_AS_NODE 后运行给定命令。
 *
 * 背景：某些环境（如 VSCode 扩展、CI、部分终端）会注入 ELECTRON_RUN_AS_NODE=1，
 * 使 Electron 被当作纯 Node 运行，导致 GUI 无法启动（electron.app 为 undefined）。
 * 这里统一清除，确保 `npm run dev` / `npm start` 在任何环境下都能正常拉起窗口。
 */
import { spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

delete process.env.ELECTRON_RUN_AS_NODE

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const binDir = join(root, 'node_modules', '.bin')
const sep = process.platform === 'win32' ? ';' : ':'
process.env.PATH = `${binDir}${sep}${process.env.PATH ?? ''}`

const [cmd, ...args] = process.argv.slice(2)
const child = spawn(cmd, args, {
  stdio: 'inherit',
  env: process.env,
  shell: process.platform === 'win32',
})
child.on('exit', (code) => process.exit(code ?? 0))
child.on('error', (err) => {
  console.error(err)
  process.exit(1)
})
