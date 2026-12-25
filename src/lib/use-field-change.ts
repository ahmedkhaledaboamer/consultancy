import { useEffect, useEffectEvent } from 'react'
import type { FieldPath, FieldValues, UseFormReturn } from 'react-hook-form'

/** Runs when the user changes a field that other fields depend on, not when the form opens. */
export function useFieldChange<Values extends FieldValues>(
  { subscribe }: Pick<UseFormReturn<Values>, 'subscribe'>,
  onChange: (field: FieldPath<Values>, values: Values) => void,
) {
  const notify = useEffectEvent(onChange)
  useEffect(
    () =>
      subscribe({
        formState: { values: true },
        callback: ({ name, values }) => {
          if (name) notify(name as FieldPath<Values>, values)
        },
      }),
    [subscribe],
  )
}
