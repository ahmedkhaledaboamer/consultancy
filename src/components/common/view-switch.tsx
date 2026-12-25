import type { LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function ViewSwitch<V extends string>({
  label,
  view,
  views,
  onChange,
}: {
  label: string
  view: V
  views: { key: V; label: string; icon: LucideIcon }[]
  onChange: (view: V) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-lg border bg-card p-0.5">
      {views.map(({ key, label: name, icon: Icon }) => (
        <Button key={key} variant={view === key ? 'secondary' : 'ghost'} size="sm" aria-pressed={view === key} onClick={() => onChange(key)}>
          <Icon />
          {name}
        </Button>
      ))}
    </div>
  )
}
