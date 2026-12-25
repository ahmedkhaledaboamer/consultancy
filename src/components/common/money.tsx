import type { ReactNode } from 'react'
import { useFormat } from '@/lib/use-format'

/** An amount as the API sent it. It reads left to right in Arabic too. */
export function Money({ value }: { value: string }) {
  const format = useFormat()
  return <bdi dir="ltr" className="whitespace-nowrap tabular-nums">{format.money(value)}</bdi>
}

/** Invoice numbers, payment references, times and other codes. */
export function Ref({ children }: { children: ReactNode }) {
  return <bdi dir="ltr" className="whitespace-nowrap">{children}</bdi>
}
