import { useTranslation } from 'react-i18next'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { PRESETS, presetRange, type Preset, type Range } from '../range'

/** Two dates and a list of common periods. */
export function RangeFields({ range, onChange }: { range: Range; onChange: (range: Range) => void }) {
  const { t } = useTranslation('accounting')
  const preset = PRESETS.find((name) => {
    const { from, to } = presetRange(name)
    return from === range.from && to === range.to
  })
  return (
    <div role="group" aria-label={t('range.label')} className="flex flex-wrap items-center gap-2 text-sm">
      <NativeSelect
        aria-label={t('range.preset')}
        value={preset ?? ''}
        onChange={(event) => event.target.value && onChange(presetRange(event.target.value as Preset))}
      >
        <option value="">{t('range.custom')}</option>
        {PRESETS.map((name) => <option key={name} value={name}>{t(`range.${name}`)}</option>)}
      </NativeSelect>
      {(['from', 'to'] as const).map((key) => (
        <label key={key} className="flex items-center gap-1.5 text-muted-foreground">
          {t(`fields.${key}`)}
          {/* A cleared date would silently mean another period, so the last one is kept. */}
          <Input
            type="date"
            dir="ltr"
            value={range[key]}
            onChange={(event) => event.target.value && onChange({ ...range, [key]: event.target.value })}
            className="w-36 text-foreground"
          />
        </label>
      ))}
    </div>
  )
}
