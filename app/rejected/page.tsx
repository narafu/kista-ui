import Image from 'next/image'
import { XCircle } from 'lucide-react'
import { getAuthToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query'
import { GlassCard, BrandWordmark } from '@widgets/glass-card'
import { LogoutButton } from '@features/auth/logout'
import { RejectedReapplyButton } from '@features/auth/reapply'

export default async function RejectedPage() {
  // 반려 토큰은 /me가 401일 수 있어 서버에서 읽고, 실패하면 버튼이 서버 거절에 맡긴다
  const token = await getAuthToken()
  const me = token ? await createQueryClient().fetchQuery(createServerApi(token).queryOptions('get', '/api/auth/me')).catch(() => undefined) : undefined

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

        {/* 반려 사유 카드 */}
        <div className="rejected-reason-card rounded-[10px] p-4 mb-6">
          <div className="flex items-start gap-2">
            <span className="mt-0.5 text-base text-status-error">⚠</span>
            <div>
              <div className="text-sm font-bold mb-1 text-status-error">
                반려 사유
              </div>
              <div className="text-sm leading-relaxed text-foreground">
                관리자가 가입 신청을 반려했습니다. 재신청하거나 관리자에게 문의해주세요.
              </div>
            </div>
          </div>
        </div>

        <RejectedReapplyButton reapplyAvailableAt={me?.reapplyAvailableAt} />
    </GlassCard>
  )
}
