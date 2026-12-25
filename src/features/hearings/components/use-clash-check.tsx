import { useState } from 'react'
import { useFindClashes } from '../hooks'
import type { Clash, ClashQuery } from '../types'
import { ClashDialog } from './clash-dialog'

/**
 * Asks the user before saving a hearing at a time when someone is already busy. `check` answers whether
 * to go on, and with `confirmed` whether the user accepted a clash. Render `dialog` next to the form.
 */
export function useClashCheck() {
  const find = useFindClashes()
  const [question, setQuestion] = useState<{ clashes: Clash[]; answer: (goOn: boolean) => void }>()

  const check = async (query: ClashQuery): Promise<{ goOn: boolean; confirmed: boolean }> => {
    const clashes = await find.mutateAsync(query)
    if (clashes.length === 0) return { goOn: true, confirmed: false }
    const goOn = await new Promise<boolean>((answer) => setQuestion({ clashes, answer }))
    setQuestion(undefined)
    return { goOn, confirmed: goOn }
  }

  return {
    check,
    dialog: question && (
      <ClashDialog clashes={question.clashes} onConfirm={() => question.answer(true)} onCancel={() => question.answer(false)} />
    ),
  }
}
