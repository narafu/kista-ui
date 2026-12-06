'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LogIn } from 'lucide-react'
import { cn } from '@shared/lib/utils'
import { isNavItemActive, visibleNavItems } from './nav-items'

const LOGIN_TAB = { href: '/login', label: '로그인', icon: LogIn }

export function MobileBottomNav({ isAuthenticated }: { isAuthenticated: boolean }) {
  const pathname = usePathname()
  const tabs = isAuthenticated ? visibleNavItems(true) : [...visibleNavItems(false), LOGIN_TAB]
  return (
    <nav
      aria-label="주요 메뉴"
      className="lg:hidden shrink-0 border-t border-border flex overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] pb-[env(safe-area-inset-bottom)] bg-sidebar-bg"
    >
      {tabs.map(({ href, label, icon: Icon }) => {
        const active = isNavItemActive(pathname, href)
        return (
          <Link key={href} href={href} aria-current={active ? 'page' : undefined} className="min-w-0 flex-1 flex flex-col items-center gap-1 py-2.5 relative">
            {active && (
              <span className="absolute top-1.5 left-1/2 -translate-x-1/2 size-1.5 rounded-full bg-sidebar-active-fg" />
            )}
            <Icon className={cn('size-5', active ? 'text-sidebar-active-fg' : 'text-muted-foreground')} />
            <span className={cn('text-xs font-medium', active ? 'text-sidebar-active-fg' : 'text-muted-foreground')}>
              {label}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
