'use client'

import { useEffect } from 'react'
import { reportClientError } from '../api'
import { toClientErrorInput } from '../model/toClientErrorInput'

// 같은 오류가 루프·타이머에서 반복돼도 페이지 로드 동안 1회만 보낸다. 메시지가 매번 달라지는 오류(id·시각 포함)는
// 키로 못 막으므로 페이지 로드당 전송 수에도 상한을 둔다(서버 폭주 방지)
const MAX_REPORTS = 20
const sent = new Set<string>()

function report(input: ReturnType<typeof toClientErrorInput>) {
  const key = `${input.errorType}:${input.message}`
  if (sent.has(key) || sent.size >= MAX_REPORTS) return
  sent.add(key)
  void reportClientError(input)
}

export function GlobalErrorReporter() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      // 교차 출처 "Script error."·리소스 로드 실패는 error 객체가 없어 정보가 없다
      if (!event.error) return
      report(toClientErrorInput(event.error, { pathname: location.pathname, source: 'window' }))
    }
    const onRejection = (event: PromiseRejectionEvent) => {
      report(toClientErrorInput(event.reason, { pathname: location.pathname, source: 'rejection' }, 'UnhandledRejection'))
    }
    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onRejection)
    return () => {
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onRejection)
    }
  }, [])
  return null
}
