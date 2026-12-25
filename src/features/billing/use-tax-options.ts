import { useFormat } from '@/lib/use-format'
import { useBillingSettings } from './hooks'

export function useTaxOptions() {
  const format = useFormat()
  const settings = useBillingSettings()
  return (settings.data?.tax_categories ?? []).map(({ code, name }) => ({ value: code, label: format.text(name) }))
}
