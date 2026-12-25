'use client'

import { useEffect } from 'react'
import { unstable_rethrow } from 'next/navigation'
import { reportClientError } from './client'
import { toClientErrorInput } from './toClientErrorInput'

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

// notFound()·redirect()는 오류가 아니라 화면 전환이다. 로딩 화면을 보낸 뒤 404가 되면 React가 다시 그리며 같은 digest의
// 복구 오류(#419)를 window로 던진다 — Next가 내부 오류만 다시 던지는 unstable_rethrow로 알아본다
function isNextControlFlow(thrown: unknown): boolean {
  try {
    unstable_rethrow(thrown)
    return false
  } catch {
    return true
  }
}

function report(input: ReturnType<typeof toClientErrorInput>, filename?: string) {
  if (isExtensionNoise(input.stackTrace, filename)) return
  const key = `${input.errorType}:${input.message}`
  if (sent.has(key) || sent.size >= MAX_REPORTS) return
  sent.add(key)
  void reportClientError(input)
}

// CSP 위반 보고에 실을 주소는 쿼리·해시를 뗀다 — 토큰·검색어 같은 값이 오류 로그에 남지 않게 한다
const withoutQuery = (uri: string) => uri.split(/[?#]/)[0]

// CSP 위반(차단·Report-Only 둘 다)을 오류 로그로 모은다 — 콘솔에만 남으면 막힌 기능과 nonce 정책의 전환 시점을 알 수 없다.
// 확장이 주입한 리소스·스크립트의 위반은 앱 정책과 무관해 보내지 않는다
function reportCspViolation(directive: string, blockedUrl: string, sourceFile: string) {
  if (EXTENSION_URL.test(blockedUrl) || EXTENSION_URL.test(sourceFile)) return
  const message = [directive, withoutQuery(blockedUrl)].filter(Boolean).join(' ')
  report(toClientErrorInput(message, {
    pathname: location.pathname,
    source: 'csp',
    sourceFile: sourceFile ? withoutQuery(sourceFile) : undefined,
  }, 'CspViolation'))
}

const onCspViolation = (event: SecurityPolicyViolationEvent) =>
  reportCspViolation(event.effectiveDirective, event.blockedURI, event.sourceFile)

// 이벤트 리스너는 hydration 뒤에 붙어 초기 로딩 중의 위반을 놓친다 — 브라우저가 쌓아 둔 보고(buffered)를 받아 메운다.
// 지원하지 않는 브라우저는 이벤트만 쓴다. 둘 다 받은 위반은 report()의 중복 제거가 거른다
function observeCspReports(): ReportingObserver | undefined {
  if (typeof ReportingObserver === 'undefined') return undefined
  const observer = new ReportingObserver((reports) => {
    for (const { body } of reports) {
      const violation = body as CSPViolationReportBody | null
      if (violation) reportCspViolation(violation.effectiveDirective, violation.blockedURL ?? '', violation.sourceFile ?? '')
    }
  }, { types: ['csp-violation'], buffered: true })
  observer.observe()
  return observer
}

export function GlobalErrorReporter() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      // 교차 출처 "Script error."·리소스 로드 실패는 error 객체가 없어 정보가 없다
      if (!event.error || isNextControlFlow(event.error)) return
      report(toClientErrorInput(event.error, { pathname: location.pathname, source: 'window' }), event.filename)
    }
    const onRejection = (event: PromiseRejectionEvent) => {
      if (isNextControlFlow(event.reason)) return
      report(toClientErrorInput(event.reason, { pathname: location.pathname, source: 'rejection' }, 'UnhandledRejection'))
    }
    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onRejection)
    document.addEventListener('securitypolicyviolation', onCspViolation)
    const cspObserver = observeCspReports()
    return () => {
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onRejection)
      document.removeEventListener('securitypolicyviolation', onCspViolation)
      cspObserver?.disconnect()
    }
  }, [])
  return null
}
