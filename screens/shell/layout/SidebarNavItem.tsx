import Link from 'next/link'
import type { ComponentType } from 'react'
import { cn } from '@shared/lib/utils'
import { FOCUS_RING } from '@shared/ui/focusRing'

interface Props {
  href: string
  label: string
  icon: ComponentType<{ className?: string }>
  active: boolean
  ariaCurrent?: boolean
}

/** 사이드바 nav 링크 공용 형태 — DesktopSidebar/AdminSidebar가 공유. */
export function SidebarNavItem({ href, label, icon: Icon, active, ariaCurrent }: Props) {
  return (
    <Link
      href={href}
      aria-current={ariaCurrent ? 'page' : undefined}
      className={cn(
        'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
        FOCUS_RING,
        // 활성 배경이 사이드바 배경과 거의 같아(라이트 약 1.05:1) 테두리와 굵기로도 구분한다
        active
          ? 'bg-sidebar-active font-semibold text-sidebar-active-fg ring-1 ring-sidebar-active-fg/25 ring-inset'
          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      <Icon className="size-[18px] shrink-0" />
      {label}
    </Link>
  )
}
