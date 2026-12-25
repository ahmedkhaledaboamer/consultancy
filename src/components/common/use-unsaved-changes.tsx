import { useCallback, useEffect, useRef } from 'react'
import { useBlocker, type BlockerFunction } from 'react-router'
import { DiscardDialog } from './confirm-dialog'

/**
 * Asks before the user leaves a form with unsaved changes, whether through a link, the back button, a
 * tab of the page or by closing the browser tab. Render `prompt`, and call `allowLeave` once saved.
 */
export function useUnsavedChanges(dirty: boolean) {
  const allowed = useRef(false)
  const shouldBlock = useCallback<BlockerFunction>(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      !allowed.current &&
      currentLocation.pathname + currentLocation.search !== nextLocation.pathname + nextLocation.search,
    [dirty],
  )
  const blocker = useBlocker(shouldBlock)

  useEffect(() => {
    if (!dirty) return undefined
    const warn = (event: BeforeUnloadEvent) => {
      if (!allowed.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  return {
    allowLeave: useCallback(() => {
      allowed.current = true
    }, []),
    prompt: (
      <DiscardDialog open={blocker.state === 'blocked'} onStay={() => blocker.reset?.()} onLeave={() => blocker.proceed?.()} />
    ),
  }
}
