// Records real answers of the mock API as the examples of the contract, then writes the documents again.
import { spawnSync } from 'node:child_process'
import process from 'node:process'

process.env.VITE_CONTRACT_RECORD = 'true'
for (const args of [['scripts/vitest.mjs', 'run', 'src/test/contract'], ['scripts/contract.mjs']]) {
  const { status } = spawnSync(process.execPath, args, { stdio: 'inherit' })
  if (status !== 0) process.exit(status ?? 1)
}
