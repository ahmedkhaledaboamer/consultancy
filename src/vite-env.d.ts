/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string
  readonly VITE_ENABLE_MOCKS: string
  /** Must be "true" as well before a production build may contain the mock API. */
  readonly VITE_DEMO_BUILD?: string
  /** Comma separated names of modules served by the real API while the others stay mocked. */
  readonly VITE_REAL_MODULES?: string
}
