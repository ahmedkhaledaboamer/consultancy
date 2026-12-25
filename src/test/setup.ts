import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest'
import i18n, { i18nReady } from '@/i18n'
import { resetDb } from '@/mocks/db'
import { server } from '@/mocks/server'

// Browser APIs that jsdom does not have.
window.matchMedia ??= (query: string) =>
  ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList
window.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Element.prototype.scrollIntoView ??= () => {}
document.elementFromPoint ??= () => null

// fetch() is the one of Node, which cannot read the files of jsdom.
const { process } = globalThis as unknown as { process: { getBuiltinModule: (name: string) => Record<string, unknown> } }
for (const name of ['Blob', 'File']) {
  Object.defineProperty(globalThis, name, { value: process.getBuiltinModule('node:buffer')[name], configurable: true, writable: true })
}

// The first test in a file also pays for loading the lazy pages.
configure({ asyncUtilTimeout: 10_000 })

beforeAll(async () => {
  server.listen({ onUnhandledFrame: 'error' })
  await i18nReady
})
beforeEach(async () => {
  resetDb()
  localStorage.clear()
  window.history.replaceState(null, '', '/')
  await i18n.changeLanguage('en')
})
afterEach(() => {
  cleanup()
  server.resetHandlers()
})
afterAll(() => server.close())
