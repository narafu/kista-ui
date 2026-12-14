'use client'

import Link from 'next/link'
import { useId } from 'react'
import { Menu } from '@base-ui/react/menu'
import { MoreHorizontal } from 'lucide-react'

import { buttonVariants } from '@/components/ui/button-variants'

/**
 * 상세 화면 헤더의 "더보기" 메뉴 — 주 행동 버튼 하나 옆에 나머지 행동을 모은다(docs/agents/ui.md 버튼 위계).
 * 항목은 링크(href)·동작(onSelect)·막힘(disabledReason) 중 하나다. 막힌 항목은 메뉴 안에서 사유와 함께 비활성으로 보인다.
 */
export type ActionMenuEntry =
  | { key: string; label: string; href: string }
  | { key: string; label: string; onSelect: () => void }
  | { key: string; label: string; disabledReason: string }

const ITEM_CLASS =
  'flex w-full cursor-default flex-col items-start gap-0.5 rounded-md px-2.5 py-2 text-left text-sm outline-none select-none data-highlighted:bg-muted data-disabled:cursor-not-allowed data-disabled:text-muted-foreground'

export function ActionMenu({ entries, label = '더보기' }: { entries: ActionMenuEntry[]; label?: string }) {
  const idPrefix = useId()
  if (entries.length === 0) return null

  return (
    <Menu.Root>
      <Menu.Trigger className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
        <MoreHorizontal aria-hidden="true" />
        {label}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="isolate z-50">
          <Menu.Popup className="z-50 min-w-44 rounded-lg bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-border-strong outline-hidden dark:bg-secondary">
            {entries.map((entry) => {
              if ('href' in entry) {
                return (
                  <Menu.LinkItem key={entry.key} label={entry.label} className={ITEM_CLASS} render={<Link href={entry.href} />}>
                    {entry.label}
                  </Menu.LinkItem>
                )
              }
              if ('onSelect' in entry) {
                return (
                  <Menu.Item key={entry.key} label={entry.label} className={ITEM_CLASS} onClick={entry.onSelect}>
                    {entry.label}
                  </Menu.Item>
                )
              }
              const reasonId = `${idPrefix}-${entry.key}-reason`
              return (
                <Menu.Item key={entry.key} label={entry.label} className={ITEM_CLASS} disabled aria-describedby={reasonId}>
                  {entry.label}
                  {/* 이름에는 넣지 않고 설명으로만 읽힌다 */}
                  <span id={reasonId} aria-hidden="true" className="text-xs">{entry.disabledReason}</span>
                </Menu.Item>
              )
            })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
