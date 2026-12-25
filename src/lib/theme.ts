import { createContext, use } from 'react'

export type Theme = 'light' | 'dark' | 'system'
export const THEME_KEY = 'erp.theme'

export interface ThemeContextValue {
  theme: Theme
  resolvedTheme: 'light' | 'dark'
  setTheme: (theme: Theme) => void
}

export const ThemeContext = createContext<ThemeContextValue>({
  theme: 'system',
  resolvedTheme: 'light',
  setTheme: () => {},
})

export const useTheme = () => use(ThemeContext)
