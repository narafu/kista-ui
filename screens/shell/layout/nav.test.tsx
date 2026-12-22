import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DesktopSidebar } from './DesktopSidebar'
import { MobileBottomNav } from './MobileBottomNav'
import { AdminSidebar } from './AdminSidebar'
import { AdminTopBar } from './AdminTopBar'

let mockPathname = '/dashboard'
vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('next/image', () => ({ default: () => null }))
vi.mock('@shared/ui/theme-toggle/ThemeToggle', () => ({ ThemeToggle: () => null }))
vi.mock('@domains/user/logout/LogoutButton', () => ({ LogoutButton: ({ children }: { children: React.ReactNode }) => <button>{children}</button> }))

const linkNames = (nav: HTMLElement) => within(nav).getAllByRole('link').map((a) => a.textContent)

beforeEach(() => {
  mockPathname = '/dashboard'
})

describe('MobileBottomNav', () => {
  it('비회원은 대시보드와 로그인 탭만 보인다', () => {
    render(<MobileBottomNav isAuthenticated={false} />)
    expect(linkNames(screen.getByRole('navigation', { name: '주요 메뉴' }))).toEqual(['대시보드', '로그인'])
  })

  it('회원은 5개 탭이 보이고 전략 탭은 없다', () => {
    render(<MobileBottomNav isAuthenticated />)
    expect(linkNames(screen.getByRole('navigation', { name: '주요 메뉴' }))).toEqual(['대시보드', '계좌', '통계', '가계부', '설정'])
  })

  it('전략 상세 경로에서는 계좌 탭이 현재 페이지다', () => {
    mockPathname = '/accounts/a1/strategies/s1'
    render(<MobileBottomNav isAuthenticated />)
    expect(screen.getByRole('link', { name: '계좌' })).toHaveAttribute('aria-current', 'page')
  })
})

describe('DesktopSidebar', () => {
  const mainLinks = () => linkNames(screen.getAllByRole('navigation')[0]).filter((t) => t !== '')

  it('비회원은 대시보드 항목과 푸터 로그인만 보인다', () => {
    render(<DesktopSidebar isAuthenticated={false} />)
    expect(mainLinks()).toEqual(['대시보드'])
    expect(screen.getByRole('link', { name: '로그인' })).toBeInTheDocument()
  })

  it('회원은 5개 항목이 보이고 전략은 없다', () => {
    render(<DesktopSidebar isAuthenticated />)
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    for (const href of ['/dashboard', '/accounts', '/stats', '/finance', '/settings']) expect(hrefs).toContain(href)
    expect(screen.queryByRole('link', { name: '전략' })).not.toBeInTheDocument()
  })
})

describe('관리자 메뉴', () => {
  it('사이드바와 상단 탭이 같은 경로 7개를 같은 순서로 보이고, 둘 다 이름 붙은 nav다', () => {
    mockPathname = '/admin/trades'
    const { unmount } = render(<AdminSidebar />)
    const side = screen.getByRole('navigation', { name: '관리자 메뉴' })
    const sideHrefs = within(side).getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(within(side).getByRole('link', { name: '거래 내역' })).toHaveAttribute('aria-current', 'page')
    unmount()

    render(<AdminTopBar />)
    const top = screen.getByRole('navigation', { name: '관리자 메뉴' })
    expect(within(top).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(sideHrefs)
    expect(sideHrefs).toHaveLength(7)
    expect(within(top).getByRole('link', { name: '거래' })).toHaveAttribute('aria-current', 'page')
    // 개요는 정확히 /admin일 때만 활성이다
    expect(within(top).getByRole('link', { name: '개요' })).not.toHaveAttribute('aria-current')
  })
})
