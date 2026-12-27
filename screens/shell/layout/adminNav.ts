import { ArrowLeftRight, ClipboardList, LayoutDashboard, Settings, Split, Table2, Users, Wallet, type LucideIcon } from 'lucide-react'

// 관리자 메뉴 한 벌 — 데스크톱 사이드바는 label, 모바일 상단 탭은 shortLabel을 쓴다
export interface AdminNavItem {
  href: string
  label: string
  shortLabel: string
  icon: LucideIcon
  // true면 경로가 정확히 같을 때만 활성(개요). 아니면 하위 경로까지 활성
  exact?: boolean
}

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  { href: '/admin', label: '개요', shortLabel: '개요', icon: LayoutDashboard, exact: true },
  { href: '/admin/users', label: '사용자 목록', shortLabel: '사용자', icon: Users },
  { href: '/admin/accounts', label: '계좌 현황', shortLabel: '계좌', icon: Wallet },
  { href: '/admin/trades', label: '거래 내역', shortLabel: '거래', icon: ArrowLeftRight },
  { href: '/admin/privacy-trades', label: 'P 매매표', shortLabel: '매매표', icon: Table2 },
  { href: '/admin/stock-splits', label: '주식분할', shortLabel: '분할', icon: Split },
  { href: '/admin/logs', label: '운영 로그', shortLabel: '로그', icon: ClipboardList },
  { href: '/admin/settings', label: '운영 설정', shortLabel: '설정', icon: Settings },
]

export function isAdminNavActive(item: AdminNavItem, pathname: string): boolean {
  return item.exact ? pathname === item.href : pathname.startsWith(item.href)
}
