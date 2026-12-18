'use client'

import { usePathname } from 'next/navigation'
import { LayoutDashboard, Users, Wallet, ArrowLeftRight, ClipboardList, ArrowLeft, Table2, Settings } from 'lucide-react'
import Link from 'next/link'
import { Badge } from '@shared/ui/Badge'
import { cn } from '@shared/lib/utils'
import { FOCUS_RING } from '@shared/ui/focusRing'

const NAV_ITEMS = [
  { href: '/admin', label: '개요', icon: LayoutDashboard, exact: true },
  { href: '/admin/users', label: '사용자', icon: Users },
  { href: '/admin/accounts', label: '계좌', icon: Wallet },
  { href: '/admin/trades', label: '거래', icon: ArrowLeftRight },
  { href: '/admin/privacy-trades', label: '매매표', icon: Table2 },
  { href: '/admin/logs', label: '로그', icon: ClipboardList },
  { href: '/admin/settings', label: '설정', icon: Settings },
]

export function AdminTopBar() {
  const pathname = usePathname()

  return (
    <header className="lg:hidden sticky top-0 z-10 border-b border-border bg-background">
      {/* 헤더 타이틀 */}
      <div className="flex items-center justify-between px-4 py-3">
        <span className="font-extrabold text-base text-rose-600">KISTA</span>
        <div className="flex items-center gap-2">
          <Link href="/dashboard" className="flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="size-3" />
            앱으로
          </Link>
          <Badge tone="admin" size="sm">ADMIN</Badge>
        </div>
      </div>
      {/* 탭 네비게이션 */}
      <nav aria-label="관리자 메뉴" className="flex overflow-x-auto border-t border-border">
        {NAV_ITEMS.map(({ href, label, icon: Icon, exact }) => {
          const active = exact ? pathname === href : pathname.startsWith(href)
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              // 활성 탭을 글자색만이 아니라 아래 밑줄로도 구분한다
              className={cn(
                'flex min-w-0 flex-1 flex-col items-center gap-1 border-b-2 py-2 text-xs font-medium transition-colors',
                // 탭 줄이 overflow-x-auto라 바깥 링은 위아래가 잘린다 — 안쪽으로 그린다
                FOCUS_RING,
                'focus-visible:ring-inset',
                active ? 'border-brand-fg font-semibold text-brand-fg' : 'border-transparent text-muted-foreground',
              )}
            >
              <Icon className="size-4" />
              {label}
            </Link>
          )
        })}
      </nav>
    </header>
  )
}
