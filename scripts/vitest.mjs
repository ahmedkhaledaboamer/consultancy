// VS Code terminals can start in "c:\\" rather than "C:\\". Vitest then loads itself twice and fails
// with "failed to find the runner", so start it from the normalised path.
import { spawn } from 'node:child_process'
import path from 'node:path'
import process from 'node:process'

const root = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase())
const cli = path.join(root, 'node_modules', 'vitest', 'vitest.mjs')
spawn(process.execPath, [cli, ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' }).on('exit', (code) =>
  process.exit(code ?? 1),
)
