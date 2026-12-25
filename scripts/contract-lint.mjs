// Checks openapi.yaml with Redocly CLI, without telemetry and without looking for updates.
import { spawn } from 'node:child_process'
import path from 'node:path'
import process from 'node:process'

const cli = path.resolve('node_modules/@redocly/cli/bin/cli.js')
spawn(process.execPath, [cli, 'lint', 'openapi.yaml'], {
  stdio: 'inherit', env: { ...process.env, REDOCLY_TELEMETRY: 'off', REDOCLY_SUPPRESS_UPDATE_NOTICE: 'true' },
}).on('exit', (code) => process.exit(code ?? 1))
