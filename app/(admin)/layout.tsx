import { AdminSidebar } from '@screens/shell/layout/AdminSidebar'
import { AdminTopBar } from '@screens/shell/layout/AdminTopBar'
import { PullToRefresh } from '@shared/ui/pull-to-refresh/PullToRefresh'
import { MetaProvider } from '@domains/meta/providers/MetaProvider'
import { getMetaBundle } from '@domains/meta/api'
import { notFound } from 'next/navigation'
import { getAuthToken } from '@shared/lib/auth/token'
import { isAdminToken } from '@shared/lib/auth/jwt'

// 관리자 화면은 사용자별 인증 콘텐츠 — 정적 프리렌더 금지 (빌드 타임 /api/meta fetch 방지).
// 과거엔 getAuthToken()의 cookies() 접근으로 암묵적 동적이었으나 명시적으로 고정한다.
export const dynamic = 'force-dynamic'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // 역할 분기는 proxy.ts가 먼저 하지만, 미들웨어가 빠지는 경로가 생겨도 관리자 화면 껍데기가 열리지 않게 여기서 한 번 더 막는다.
  // 데이터는 api가 403으로 막는다 — 여기는 화면 노출만 다룬다
  if (!isAdminToken(await getAuthToken())) notFound()

  const meta = await getMetaBundle()

  return (
    <MetaProvider meta={meta}>
      <div className="flex min-h-screen">
        <AdminSidebar />
        <div className="flex flex-col flex-1 min-w-0">
          <AdminTopBar />
          <PullToRefresh />
          <main className="flex-1 p-4 lg:p-8 max-w-[1600px] w-full mx-auto">
            {children}
          </main>
        </div>
      </div>
    </MetaProvider>
  )
}
