import Image from 'next/image'
import { dehydrate } from '@tanstack/react-query'
import { XCircle } from 'lucide-react'
import { getAuthToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { GlassCard } from '@shared/ui/glass-card/GlassCard'
import { BrandWordmark } from '@shared/ui/glass-card/BrandWordmark'
import { LogoutButton } from '@domains/user/logout/LogoutButton'
import { ReapplyButton } from '@domains/user/reapply/ReapplyButton'
import { PendingStatusWatcher } from '@screens/pending/PendingStatusWatcher'

export default async function RejectedPage() {
  // 반려 토큰은 /me가 401일 수 있다 — 실패한 조회는 넘기지 않으므로 브라우저가 AT를 갱신하며 다시 받는다
  const token = await getAuthToken()
  const queryClient = createQueryClient()
  if (token) await queryClient.prefetchQuery(createServerApi(token).queryOptions('get', '/api/auth/me'))

  return (
    <GlassCard maxWidth="480px" topBar={<><BrandWordmark /><LogoutButton /></>}>
        {/* 헤더 섹션 */}
        <div className="flex flex-col items-center gap-2 mb-8">
          <Image src="/logo.png" alt="KISTA" width={44} height={44} className="rounded-[10px] mb-2 opacity-70" style={{ height: 44, width: 44 }} />
          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-status-error-bg">
            <XCircle className="size-3.5 text-status-error" />
            <span className="text-xs font-semibold text-status-error">신청 반려</span>
          </div>
          <h1 className="text-xl font-bold text-foreground mt-1">신청이 반려되었습니다</h1>
          <p className="text-sm text-muted-foreground text-center">
            관리자가 신청을 검토한 결과<br />현재 서비스 이용이 어렵습니다.
          </p>
        </div>

        <p className="text-sm text-muted-foreground text-center mb-6">
          재신청하거나 관리자에게 문의해주세요.
        </p>

        <HydrationBoundary state={dehydrate(queryClient)}>
          <ReapplyButton redirectTo="/pending" />
          <PendingStatusWatcher here="/rejected" />
        </HydrationBoundary>
        <p className="text-sm text-muted-foreground mt-2.5 text-center">
          재신청은 24시간에 한 번만 가능합니다.
        </p>
    </GlassCard>
  )
}
