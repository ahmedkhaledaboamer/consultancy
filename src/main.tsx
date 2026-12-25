import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { i18nReady } from '@/i18n'
import { Providers } from '@/app/providers'
import { createRouter } from '@/app/router'
import { env } from '@/lib/env'
import './index.css'
import './print.css'

async function start() {
  // Written out in full so a production build drops the mocks completely, unless it is meant to be a demo.
  if (import.meta.env.VITE_ENABLE_MOCKS === 'true' && (import.meta.env.DEV || import.meta.env.VITE_DEMO_BUILD === 'true')) {
    const { startMocks } = await import('@/mocks/browser')
    await startMocks(env.realModules)
  }
  await i18nReady
  // Created after the mocks, because the router starts loading straight away.
  const router = createRouter()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Providers>
        <RouterProvider router={router} />
      </Providers>
    </StrictMode>,
  )
}

void start()
