import { useEffect, useRef, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

export interface TabItem {
  key: string
  label: string
  content: ReactNode
}

/**
 * The open tab is part of the address, so it can be linked to and survives a reload.
 * `lists` is for pages whose tabs keep their own filters in the address: another tab starts without them.
 */
export function UrlTabs({ label, tabs, lists = false }: { label: string; tabs: TabItem[]; lists?: boolean }) {
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab')
  const current = tabs.find((tab) => tab.key === requested) ?? tabs[0]!
  const strip = useRef<HTMLDivElement>(null)

  // On a phone the strip scrolls sideways, and a linked tab may start outside it.
  useEffect(() => {
    strip.current?.querySelector(`[data-tab="${current.key}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [current.key])

  return (
    <Tabs
      value={current.key}
      onValueChange={(key) =>
        setParams((previous) => {
          if (lists) return { tab: key }
          previous.set('tab', key)
          return previous
        })
      }
      className="min-w-0 gap-4"
    >
      <div ref={strip} className="overflow-x-auto border-b">
        <TabsList variant="line" aria-label={label} className="h-10! p-0">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.key} value={tab.key} data-tab={tab.key} className="flex-none px-3 text-muted-foreground group-data-horizontal/tabs:after:bottom-0">
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <TabsContent value={current.key}>{current.content}</TabsContent>
    </Tabs>
  )
}
