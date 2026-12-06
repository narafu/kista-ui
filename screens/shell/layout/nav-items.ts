import { LayoutDashboard, CreditCard, TrendingUp, Wallet, Settings } from 'lucide-react'

// 사이드바·하단바 공용 내비 항목 — public은 비회원에게도 보이는 항목(대시보드만)
export const NAV_ITEMS = [
  { href: '/dashboard', label: '대시보드', icon: LayoutDashboard, public: true },
  { href: '/accounts',  label: '계좌',     icon: CreditCard,      public: false },
  { href: '/stats',     label: '통계',     icon: TrendingUp,      public: false },
  { href: '/finance',   label: '가계부',   icon: Wallet,          public: false },
  { href: '/settings',  label: '설정',     icon: Settings,        public: false },
]

export const visibleNavItems = (isAuthenticated: boolean) =>
  isAuthenticated ? NAV_ITEMS : NAV_ITEMS.filter((item) => item.public)

export const isNavItemActive = (pathname: string, href: string) => pathname.startsWith(href)
