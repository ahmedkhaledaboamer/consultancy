import { useTranslation } from 'react-i18next'
import { ActivityList } from '@/components/common/activity-list'
import { FilterSelect } from '@/components/common/filter-bar'
import { useList } from '@/lib/use-list-state'
import { useSettingsActivity } from '../hooks'
import { SETTINGS_AREAS } from '../types'

/** Who changed what in the settings. */
export function HistoryPanel() {
  const { t } = useTranslation('settings')
  const { filters, set } = useList(['area'] as const)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <FilterSelect
        label={t('history.area')}
        all={t('history.all')}
        value={filters.area}
        options={SETTINGS_AREAS.map((value) => ({ value, label: t(`tabs.${value}`) }))}
        onChange={(area) => set({ area })}
        className="w-56 justify-self-start"
      />
      <ActivityList query={useSettingsActivity(filters.area)} />
    </div>
  )
}
