import { AdminSidebar } from '@screens/shell/layout/AdminSidebar'
import { AdminTopBar } from '@screens/shell/layout/AdminTopBar'
import { FcmBridge } from '@screens/shell/layout/FcmBridge'
import { PullToRefresh } from '@shared/ui/pull-to-refresh/PullToRefresh'
import { MetaProvider } from '@domains/meta/providers/MetaProvider'
import { getMetaBundle } from '@domains/meta/api'
import { requireAdminToken } from '@shared/lib/auth/token'

// 관리자 화면은 사용자별 인증 콘텐츠 — 정적 프리렌더 금지 (빌드 타임 /api/meta fetch 방지).
// 과거엔 getAuthToken()의 cookies() 접근으로 암묵적 동적이었으나 명시적으로 고정한다.
export const dynamic = 'force-dynamic'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdminToken()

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
      <FcmBridge />
    </MetaProvider>
  )
}
