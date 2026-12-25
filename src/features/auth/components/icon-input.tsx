import { MailIcon, type LucideIcon } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

/** A field with a quiet icon where the reading starts. */
export function IconInput({ icon: Icon, className, children, ...props }: ComponentProps<typeof Input> & { icon: LucideIcon }) {
  return (
    <div className="relative">
      <Icon aria-hidden className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground" />
      <Input {...props} className={cn('h-11 rounded-xl ps-10', className)} />
      {children}
    </div>
  )
}

/** An address reads left to right in Arabic too, but starts at the right with its icon. */
export function EmailInput(props: ComponentProps<typeof Input>) {
  return <IconInput icon={MailIcon} {...props} type="email" dir="ltr" autoComplete="username" className="rtl:ps-3 rtl:pe-10 rtl:text-right" />
}
