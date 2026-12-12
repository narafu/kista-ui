import type { Metadata } from 'next'
import Image from 'next/image'
import { Clock } from 'lucide-react'
import { getAuthToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { GlassCard } from '@shared/ui/glass-card/GlassCard'
import { BrandWordmark } from '@shared/ui/glass-card/BrandWordmark'
import { Timeline } from '@shared/ui/timeline/Timeline'
import { PendingTelegramConnect } from '@domains/user/telegram-connect/PendingTelegramConnect'
import { PendingStatusWatcher } from '@screens/pending/PendingStatusWatcher'
import { ReapplyButton } from '@domains/user/reapply/ReapplyButton'
import { LogoutButton } from '@domains/user/logout/LogoutButton'

const STEPS = [
  { label: '신청 완료', description: '카카오 로그인 및 회원가입 완료', done: true },
  { label: '관리자 검토', description: '영업일 기준 1-2일 소요', done: false },
  { label: '계좌 연동', description: '증권사 API 자격증명 입력', done: false },
  { label: '운영 시작', description: '자동 매매 활성화', done: false },
]

export const metadata: Metadata = {
  title: '승인 대기',
  description: '관리자 승인을 기다리고 있습니다',
}

export default async function PendingPage() {
  const token = await getAuthToken()

  let hasTelegram = false
  let reapplyAvailableAt: string | null | undefined
  let currentChannel: import('@domains/user/model/types').NotificationChannel = 'NONE'
  if (token) {
    const user = await createQueryClient().fetchQuery(createServerApi(token).queryOptions('get', '/api/auth/me')).catch(() => null)
    hasTelegram = user?.hasTelegram ?? false
    reapplyAvailableAt = user?.reapplyAvailableAt
    currentChannel = user?.notificationChannel ?? (hasTelegram ? 'TELEGRAM' : 'NONE')
  }

  return (
    <GlassCard maxWidth="480px" topBar={<><BrandWordmark /><LogoutButton /></>}>
        {/* 헤더 섹션 */}
        <div className="flex flex-col items-center gap-2 mb-8">
          <Image src="/logo.png" alt="KISTA" width={44} height={44} className="rounded-[10px] mb-2" style={{ height: 44, width: 44 }} />
          <div
            className="flex items-center gap-2 px-3 py-1 rounded-full bg-warn-bg"
          >
            <Clock className="size-3.5 text-warn" />
            <span className="text-xs font-semibold text-warn">검토 대기중</span>
          </div>
          <h1 className="text-xl font-bold text-foreground mt-1">승인 대기 중입니다</h1>
          <p className="text-sm text-muted-foreground text-center">
            관리자가 신청을 검토하고 있습니다.<br />승인 후 자동으로 이동됩니다.
          </p>
        </div>

        {/* 타임라인 */}
        <Timeline steps={STEPS} />

        {/* 버튼 영역 */}
        <div className="mt-6 pt-6 border-t border-border flex flex-col gap-2.5">
          <PendingStatusWatcher />
          <ReapplyButton reapplyAvailableAt={reapplyAvailableAt} />
          <PendingTelegramConnect hasTelegram={hasTelegram} currentChannel={currentChannel} />
        </div>
    </GlassCard>
  )
}
