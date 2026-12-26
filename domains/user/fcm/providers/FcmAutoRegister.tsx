'use client'

import { useEffect, useEffectEvent } from 'react'
import { toast } from 'sonner'
import { ensurePushRegistered, hasPushPermission, pushFailureMessage, type PushRegistration } from '../api'
import { PUSH_PROMPT_TOAST_ID } from '../pushPrompt'

interface Props {
  /** 이 기기가 등록될 때마다(토스트 버튼 포함) 부른다 */
  onRegistered?: () => void
}

// 안내를 닫으면(닫기 버튼·스와이프) 이 기간 동안 다시 띄우지 않는다
const SNOOZE_KEY = 'kista-push-prompt-snoozed-at'
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000
// 계속 떠 있으면 오른쪽 위 버튼(계좌 상세의 '수정' 등)을 가린다. 저절로 닫힌 것은 숨김 기간을 두지 않아 다음 진입에서 다시 알린다
const TOAST_MS = 10_000

function isSnoozed(): boolean {
  const at = Number(localStorage.getItem(SNOOZE_KEY))
  return at > 0 && Date.now() - at < SNOOZE_MS
}

function snooze() {
  try {
    localStorage.setItem(SNOOZE_KEY, String(Date.now()))
  } catch {}
}

// 토스트 action 클릭(사용자 제스처) 안에서 권한을 묻는다 — iOS는 제스처 밖 requestPermission을 막는다
async function enableFromToast(onRegistered: () => void) {
  const result = await ensurePushRegistered({ prompt: true }).catch((): PushRegistration => 'token-failed')
  if (result === 'registered') {
    toast.success('푸시 알림을 등록했습니다')
    onRegistered()
  } else toast.error(pushFailureMessage(result))
}

// isMounted: 푸시를 끄는 등으로 언마운트되며 닫힌 토스트는 사용자가 닫은 게 아니라 숨김 기간을 두지 않는다.
// 설정에서 이 기기를 등록해 거둔 것도 같다(sonner는 toast.dismiss()로 닫아도 onDismiss를 부른다) — 그때는 권한이 있다
function notify(result: PushRegistration, isMounted: () => boolean, onRegistered: () => void) {
  // FID 발급·서버 등록 실패는 일시적일 수 있어 다음 진입에서 다시 시도한다
  if (result === 'registered' || result === 'token-failed' || result === 'register-failed' || isSnoozed()) return
  const common = { id: PUSH_PROMPT_TOAST_ID, duration: TOAST_MS, closeButton: true, onDismiss: () => isMounted() && !hasPushPermission() && snooze() }
  if (result === 'needs-prompt') {
    toast.info('이 기기에서 푸시 알림이 꺼져 있습니다', {
      ...common,
      description: '알림을 받으려면 권한을 허용해주세요.',
      action: { label: '푸시 알림 켜기', onClick: () => void enableFromToast(onRegistered) },
    })
  } else {
    toast.warning('이 기기에서 푸시 알림을 받을 수 없습니다', { ...common, description: pushFailureMessage(result) })
  }
}

// 개인·관리자 알림 중 하나라도 푸시를 쓰는 사용자(FcmBridge가 판단): 이 기기를 푸시 대상으로 자동 등록한다(권한 팝업 없이).
// 등록할 수 없으면(미결정·차단·미지원) 토스트로 알리고, 미결정이면 토스트 버튼(사용자 제스처)으로 권한을 요청한다.
export function FcmAutoRegister({ onRegistered }: Props) {
  const registered = useEffectEvent(() => onRegistered?.())

  useEffect(() => {
    let mounted = true
    ensurePushRegistered({ prompt: false })
      .then((result) => {
        if (result === 'registered') registered()
        if (mounted) notify(result, () => mounted, () => registered())
      })
      .catch(() => {})
    // 푸시를 끄면 낡은 안내를 거둔다
    return () => {
      mounted = false
      toast.dismiss(PUSH_PROMPT_TOAST_ID)
    }
  }, [])

  return null
}
