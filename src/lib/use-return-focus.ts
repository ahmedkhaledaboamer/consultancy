import { useRef } from 'react'

/**
 * Radix gives the focus back to the trigger of a dialog. Most dialogs here are opened from the state of a page
 * and have no trigger, so the focus would be lost for people who use a keyboard. This gives it back to
 * whatever had it before. An item of a menu is gone by then, so its menu button gets the focus instead.
 */
export function useReturnFocus() {
  const opener = useRef<HTMLElement | null>(null)
  return {
    onOpenAutoFocus: () => {
      const active = document.activeElement as HTMLElement | null
      const menuButton = active?.closest('[role=menu]')?.getAttribute('aria-labelledby')
      opener.current = menuButton ? document.getElementById(menuButton) : active
    },
    onCloseAutoFocus: (event: Event) => {
      if (!opener.current?.isConnected || opener.current === document.body) return
      event.preventDefault()
      opener.current.focus()
    },
  }
}
