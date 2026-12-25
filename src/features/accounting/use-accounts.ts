import { useFormat } from '@/lib/use-format'
import { useAccounts } from './hooks'
import type { Account } from './types'

/** Accounts as choices: "5210 Office rent". */
export function useAccountOptions(use?: Account['uses'][number]) {
  const format = useFormat()
  const accounts = useAccounts()
  return (accounts.data ?? [])
    .filter((account) => (use ? account.uses.includes(use) : !account.group))
    .map(({ id, code, name }) => ({ value: id, label: `\u2066${code}\u2069 ${format.text(name)}` }))
}
