import { DesktopSidebar } from '@screens/shell/layout/DesktopSidebar'
import { MobileBottomNav } from '@screens/shell/layout/MobileBottomNav'
import { MobileHeader } from '@screens/shell/layout/MobileHeader'
import { FcmBridge } from '@screens/shell/layout/FcmBridge'
import { MetaProvider } from '@domains/meta/providers/MetaProvider'
import { PullToRefresh } from '@shared/ui/pull-to-refresh/PullToRefresh'
import { TradeNotificationBridge } from '@screens/shell/layout/TradeNotificationBridge'
import { getMetaBundle } from '@domains/meta/api'
import { getAuthToken } from '@shared/lib/auth/token'
import { hasValidToken, isAdminToken } from '@shared/lib/auth/jwt'
import Link from 'next/link'
import { ShieldCheck, LogOut, LogIn } from 'lucide-react'
import { LogoutButton } from '@domains/user/logout/LogoutButton'
import { BASE_CLASS, ICON_LINK_GHOST_CLASS } from '@shared/ui/iconButtonStyles'
import { cn } from '@shared/lib/utils'

interface Props {
  children: React.ReactNode
}

export default async function MainLayout({ children }: Props) {
  // getAuthToken이 cookies()를 읽어 이 레이아웃은 동적 렌더된다
  const token = await getAuthToken()
  const meta = await getMetaBundle()
  // '/dashboard'가 비보호 경로가 되면서, AT 만료 + RT 갱신 실패 시 남아있는 죽은 토큰을
  // proxy가 캐시 쿠키만 지우고 kista-token 자체는 지우지 않는 경우가 있어 유효성까지 확인한다
  const isAuthenticated = hasValidToken(token)
  // 관리자 메뉴 노출 — AT의 role 클레임(화면 편의만, 권한은 api가 막는다). 죽은 토큰의 클레임은 믿지 않는다
  const isAdmin = isAuthenticated && isAdminToken(token)

  return (
    <MetaProvider meta={meta}>
        {/* 모바일은 앱 셸(h-dvh) 안에서 main만 스크롤한다 — iOS standalone PWA에서 문서 스크롤 시 visualViewport가 어긋나
            position:fixed 하단 네비가 화면 밖으로 밀리던 문제(app_error_logs MOBILE_NAV_VIEWPORT_*)를 네비를 flex 형제로 둬 구조적으로 없앤다 */}
        <div className="flex lg:min-h-screen max-lg:h-dvh max-lg:overflow-hidden bg-background">
        {/* useSearchParams를 Suspense로 감싸지 않는다 — cookies() 사용으로 이미 동적 렌더링이라 CSR bailout 없음, Suspense fallback은 사이드바 깜빡임 유발 */}
        <DesktopSidebar isAdmin={isAdmin} isAuthenticated={isAuthenticated} />
        <div className="flex flex-col flex-1 min-w-0 max-lg:min-h-0">
          <MobileHeader
            trailing={
              isAuthenticated ? (
                <div className="flex items-center gap-1.5">
                  {isAdmin && (
                    <Link
                      href="/admin"
                      aria-label="관리자"
                      className={cn(BASE_CLASS, 'bg-admin-bg text-admin-fg')}
                    >
                      <ShieldCheck className="size-4" />
                    </Link>
                  )}
                  <LogoutButton aria-label="로그아웃" className={ICON_LINK_GHOST_CLASS}>
                    <LogOut className="size-4" />
                  </LogoutButton>
                </div>
              ) : (
                <Link
                  href="/login"
                  aria-label="로그인"
                  className={ICON_LINK_GHOST_CLASS}
                >
                  <LogIn className="size-4" />
                </Link>
              )
            }
          />
          <PullToRefresh />
          {/* scroll-pt-4: 라우트 이동 시 Next가 새 세그먼트에 scrollIntoView할 때 상단 패딩까지 보이게 한다 */}
          <main data-scroll-root className="flex-1 p-4 lg:p-9 max-lg:min-h-0 max-lg:overflow-y-auto max-lg:scroll-pt-4">{children}</main>
          <MobileBottomNav isAuthenticated={isAuthenticated} />
        </div>
        {isAuthenticated && <FcmBridge />}
        {/* 비회원은 체결 스트림 대상이 아니다 — 연결하면 auth-error 응답만 받고 끊긴다 */}
        {isAuthenticated && <TradeNotificationBridge />}
        </div>
    </MetaProvider>
  )
}
