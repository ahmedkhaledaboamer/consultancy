import { delay, http } from 'msw'
import { setupWorker } from 'msw/browser'
import { clearOldFiles } from './files'
import { url } from './http'
import { handlersFor } from './modules'

// A realistic pause so loading states are visible in the demo.
const latency = http.all(url('/*'), async () => {
  await delay(250)
  return undefined
})

/** `realModules` are left to the network. */
export function startMocks(realModules: readonly string[] = []) {
  // Housekeeping only: without it the demo still works.
  clearOldFiles().catch(() => undefined)
  return setupWorker(latency, ...handlersFor(realModules)).start({ onUnhandledFrame: 'bypass', quiet: true })
}
