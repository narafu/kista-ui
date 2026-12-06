'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { $api } from '@shared/api/client'
import { ensurePushRegistered, unregisterPush } from '@domains/user/fcm/api'
import type { PushRegistration } from '@domains/user/fcm/api'
import type { NotificationChannel } from '@domains/user/model/types'
import { Spinner } from '@shared/ui/Spinner'
import { SelectionCard } from '@shared/ui/selection-card/SelectionCard'

const NOTIFICATION_CHANNELS: { value: NotificationChannel; label: string; desc: string }[] = [
  { value: 'NONE', label: '끄기', desc: '알림 받지 않음' },
  { value: 'FCM', label: '푸시 알림', desc: '브라우저 / 모바일 푸시' },
  { value: 'TELEGRAM', label: '텔레그램', desc: '텔레그램 봇 알림' },
  { value: 'ALL', label: '모두', desc: '텔레그램 + 푸시 동시 수신' },
]

const PUSH_FAILURE_MESSAGES: Record<Exclude<PushRegistration, 'registered'>, string> = {
  unsupported: '이 기기/브라우저에서는 푸시 알림이 지원되지 않습니다. 데스크탑 브라우저를 이용하세요.',
  denied: '알림이 차단되어 있습니다. 브라우저 설정 > 알림에서 허용 후 다시 시도해주세요.',
  'token-failed': '푸시 알림 토큰 발급에 실패했습니다. 잠시 후 다시 시도해주세요.',
  'register-failed': '푸시 알림 등록에 실패했습니다',
}

interface Props {
  currentChannel: NotificationChannel
  hasTelegram: boolean
}

export function NotificationSettings({ currentChannel, hasTelegram }: Props) {
  const mutation = $api.useMutation('patch', '/api/settings/notification-channel', { meta: { invalidates: ['/api/auth/me'] } })
  const [pendingChannel, setPendingChannel] = useState<NotificationChannel | null>(null)
  const [pushIssue, setPushIssue] = useState<'denied' | 'error' | null>(null)

  async function handleChannelSelect(next: NotificationChannel) {
    if (next === currentChannel || pendingChannel !== null) return
    if ((next === 'TELEGRAM' || next === 'ALL') && !hasTelegram) {
      toast.error('텔레그램 봇을 먼저 연결해주세요')
      return
    }

    setPendingChannel(next)

    try {
      const wasFcm = currentChannel === 'FCM' || currentChannel === 'ALL'
      const willBeFcm = next === 'FCM' || next === 'ALL'

      if (willBeFcm) {
        // 켜기: 사용자 제스처 안에서 권한 요청·토큰 등록을 먼저 끝낸 뒤 채널을 바꾼다(등록 실패 시 채널 유지)
        const result = await ensurePushRegistered({ prompt: true })
        if (result !== 'registered') {
          // 기존 동작: 차단·토큰 발급 실패만 문단을 남기고 미지원·서버 등록 실패는 토스트만
          setPushIssue(result === 'denied' ? 'denied' : result === 'token-failed' ? 'error' : null)
          toast.error(PUSH_FAILURE_MESSAGES[result])
          return
        }
        setPushIssue(null)
        await mutation.mutateAsync({ body: { channel: next } })
        toast.success('푸시 알림을 등록했습니다')
        return
      }

      await mutation.mutateAsync({ body: { channel: next } })
      if (wasFcm) unregisterPush().catch(() => {})
    } catch {
      // mutation 에러는 React Query가 처리
    } finally {
      setPendingChannel(null)
    }
  }

  const needsTelegram = !hasTelegram && (currentChannel === 'TELEGRAM' || currentChannel === 'ALL')

  return (
    <div className="mt-4 pt-4 border-t border-border">
      <div className="text-sm font-semibold text-muted-foreground mb-2">알림 수단</div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {NOTIFICATION_CHANNELS.map((c) => (
          <SelectionCard
            key={c.value}
            selected={currentChannel === c.value}
            onClick={() => handleChannelSelect(c.value)}
            disabled={pendingChannel !== null}
            className="min-w-0 px-3 py-3 text-sm"
          >
            {pendingChannel === c.value ? (
              <div className="flex items-center gap-1.5">
                <Spinner size={12} className="shrink-0" />
                <div className="font-medium text-sm">적용 중…</div>
              </div>
            ) : (
              <>
                <div className="font-medium text-sm break-keep">{c.label}</div>
                <div className="text-sm text-muted-foreground break-keep">{c.desc}</div>
              </>
            )}
          </SelectionCard>
        ))}
      </div>

      {needsTelegram && (
        <p className="text-sm mt-2 text-warn">
          텔레그램 알림을 받으려면 위에서 텔레그램 봇을 먼저 연결해주세요.
        </p>
      )}
      {pushIssue === 'denied' && (
        <p className="text-sm mt-2 text-destructive">
          알림이 차단되어 있습니다. 브라우저 설정 &gt; 알림에서 이 사이트를 허용해주세요.
        </p>
      )}
      {pushIssue === 'error' && (
        <p className="text-sm mt-2 text-warn">
          푸시 알림 설정에 실패했습니다. 새로고침 후 다시 시도해주세요.
        </p>
      )}
    </div>
  )
}
