import { useTranslation } from 'react-i18next'
import { useHrSummary } from './hooks'

/** The figures of the module. Each one opens the list behind it. */
export function useHrFigures() {
  const { t } = useTranslation('hr')
  const query = useHrSummary()
  const figures = query.data && [
    { key: 'employees', label: t('summary.employees'), value: query.data.employees, to: '/hr?tab=employees&status=active' },
    { key: 'onLeave', label: t('summary.onLeave'), value: query.data.on_leave_today, to: '/hr?tab=leave&status=approved' },
    { key: 'pending', label: t('summary.pending'), value: query.data.leave_pending, to: '/hr?tab=leave&status=pending' },
    { key: 'expired', label: t('summary.expired'), value: query.data.documents_expired, to: '/hr?tab=documents&state=expired' },
    { key: 'expiring', label: t('summary.expiring'), value: query.data.documents_expiring, to: '/hr?tab=documents&state=expiring' },
  ]
  return { query, figures: figures ?? [] }
}
