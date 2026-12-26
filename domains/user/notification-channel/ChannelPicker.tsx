'use client'

import { useState, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { devicePushState, ensurePushRegistered, pushFailureMessage } from '@domains/user/fcm/api'
import { PUSH_PROMPT_TOAST_ID } from '@domains/user/fcm/pushPrompt'
import { releaseDeviceIfUnused } from '@domains/user/fcm/releaseDevice'
import type { NotificationChannel } from '@domains/user/model/types'
import { Spinner } from '@shared/ui/Spinner'
import { SelectionCard } from '@shared/ui/selection-card/SelectionCard'

const NOTIFICATION_CHANNELS: { value: NotificationChannel; label: string; desc: string }[] = [
  { value: 'NONE', label: '끄기', desc: '알림 받지 않음' },
  { value: 'FCM', label: '푸시 알림', desc: '브라우저 / 모바일 푸시' },
  { value: 'TELEGRAM', label: '텔레그램', desc: '텔레그램 봇 알림' },
  { value: 'ALL', label: '모두', desc: '텔레그램 + 푸시 동시 수신' },
]

interface Props {
  currentChannel: NotificationChannel
  hasTelegram: boolean
  /** 서버의 수단을 바꾼다. 내 정보(/api/auth/me)까지 다시 받아야 한다 — 기기 해지를 pushEnabled로 판단한다 */
  onChange: (channel: NotificationChannel) => Promise<unknown>
  /** 수단은 그대로 두고 이 기기만 등록했을 때 */
  onDeviceRegistered?: () => void
}

// 권한은 바뀌어도 알려 주는 이벤트가 없어 그릴 때마다 읽는다
const noSubscription = () => () => {}

/** 알림 수단 카드와 이 기기의 푸시 상태. 개인 설정과 관리자 알림 설정이 함께 쓴다 */
export function ChannelPicker({ currentChannel, hasTelegram, onChange, onDeviceRegistered }: Props) {
  const queryClient = useQueryClient()
  const [pendingChannel, setPendingChannel] = useState<NotificationChannel | null>(null)
  const [pushIssue, setPushIssue] = useState<'denied' | 'error' | null>(null)

  const [enablingDevice, setEnablingDevice] = useState(false)
  // 권한만 허용되고 등록은 실패한 상태 — 권한만 보면 켜진 것으로 보여 다시 시도할 버튼이 사라진다
  const [registrationFailed, setRegistrationFailed] = useState(false)
  // 채널은 계정 설정이고 푸시 등록은 기기마다 따로다. 서버 렌더에서는 기기를 알 수 없어 비운다
  const deviceState = useSyncExternalStore(noSubscription, devicePushState, () => null)
  const usesPush = currentChannel === 'FCM' || currentChannel === 'ALL'
  const deviceProblem = deviceState !== 'granted' ? deviceState : registrationFailed ? 'needs-prompt' : null
  const deviceIssue = usesPush ? deviceProblem : null

  // 채널은 그대로 두고 이 기기만 등록한다 — iOS는 클릭 안에서 바로 권한을 물어야 한다
  async function enableThisDevice() {
    setEnablingDevice(true)
    try {
      const result = await ensurePushRegistered({ prompt: true })
      setRegistrationFailed(result !== 'registered')
      if (result === 'registered') {
        toast.dismiss(PUSH_PROMPT_TOAST_ID)
        toast.success('푸시 알림을 등록했습니다')
        onDeviceRegistered?.()
      } else toast.error(pushFailureMessage(result))
    } catch {
      setRegistrationFailed(true)
      toast.error(pushFailureMessage('token-failed'))
    } finally {
      setEnablingDevice(false)
    }
  }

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
          toast.error(pushFailureMessage(result))
          return
        }
        setPushIssue(null)
        setRegistrationFailed(false)
        toast.dismiss(PUSH_PROMPT_TOAST_ID)
        await onChange(next)
        toast.success('푸시 알림을 등록했습니다')
        return
      }

      await onChange(next)
      if (wasFcm) void releaseDeviceIfUnused(queryClient)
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

      {currentChannel === 'NONE' && (
        <p className="text-sm mt-2 text-muted-foreground">
          알림이 꺼져 있습니다. 아래 알림을 받으려면 알림 수단을 선택하세요.
        </p>
      )}
      {needsTelegram && (
        <p className="text-sm mt-2 text-warn">
          텔레그램 알림을 받으려면 위에서 텔레그램 봇을 먼저 연결해주세요.
        </p>
      )}
      {deviceIssue === 'needs-prompt' && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-warn">이 기기에서는 푸시 알림이 꺼져 있습니다.</p>
          <Button type="button" variant="outline" size="sm" onClick={enableThisDevice} disabled={enablingDevice || pendingChannel !== null}>
            {enablingDevice ? '켜는 중…' : '이 기기에서 켜기'}
          </Button>
        </div>
      )}
      {deviceIssue === 'unsupported' && <p className="text-sm mt-2 text-warn">{pushFailureMessage('unsupported')}</p>}
      {(pushIssue === 'denied' || deviceIssue === 'denied') && (
        <p className="text-sm mt-2 text-status-error">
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
