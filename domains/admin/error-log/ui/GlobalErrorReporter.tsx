'use client'

import { useEffect } from 'react'
import { reportClientError } from '../api'
import { toClientErrorInput } from '../model/toClientErrorInput'

// 같은 오류가 루프·타이머에서 반복돼도 페이지 로드 동안 1회만 보낸다. 메시지가 매번 달라지는 오류(id·시각 포함)는
// 키로 못 막으므로 페이지 로드당 전송 수에도 상한을 둔다(서버 폭주 방지)
const MAX_REPORTS = 20
const sent = new Set<string>()

const EXTENSION_URL = /(?:chrome|moz|safari-web)-extension:\/\//

// 브라우저 확장(MetaMask 등)이 페이지에 주입한 스크립트의 오류는 앱 오류가 아니다. 확장이 fetch 등을 감싸면 앱 오류 stack에도
// 확장 프레임이 섞이므로, 앱 출처 프레임이 하나도 없을 때만 버린다
function isExtensionNoise(stack: string | null | undefined, filename = ''): boolean {
  const where = `${filename}\n${stack ?? ''}`
  return EXTENSION_URL.test(where) && !where.includes(location.origin)
}

function report(input: ReturnType<typeof toClientErrorInput>, filename?: string) {
  if (isExtensionNoise(input.stackTrace, filename)) return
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
      report(toClientErrorInput(event.error, { pathname: location.pathname, source: 'window' }), event.filename)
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
