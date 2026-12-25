const list = (value: string | undefined) => (value ?? '').split(',').map((name) => name.trim()).filter(Boolean)

/**
 * The mock API runs in development and tests when VITE_ENABLE_MOCKS is true. A production build also needs
 * VITE_DEMO_BUILD=true, so a stray variable can never put demo data on the real site. See main.tsx.
 */
const mocksEnabled =
  import.meta.env.VITE_ENABLE_MOCKS === 'true' && (import.meta.env.DEV || import.meta.env.VITE_DEMO_BUILD === 'true')
/** Modules that the real API already serves while the mocks answer for the others. */
const realModules = list(import.meta.env.VITE_REAL_MODULES)

export const env = {
  apiUrl: import.meta.env.VITE_API_URL,
  mocksEnabled,
  realModules,
  /** Demo accounts and the role switcher only exist where the mocks also handle signing in. */
  demoAccounts: mocksEnabled && realModules.length === 0,
  /** Whether the mock API answers for a module. What a page says about the demo is only true then. */
  isMocked: (module: string) => mocksEnabled && !realModules.includes(module),
}
