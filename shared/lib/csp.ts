// CSP(허용하지 않은 스크립트·요청을 브라우저가 막는 정책). 둘 다 막는 정책이다.
// - ENFORCED_CSP: next.config.ts가 모든 응답에 붙인다. 'unsafe-inline'이 남아 있어 proxy를 거치지 않는 응답(정적 파일·서비스 워커)의 바닥이다
// - nonceCsp: proxy.ts가 화면 응답에 붙인다. 요청마다 바뀌는 nonce가 있는 인라인 스크립트만 돈다 — 같은 이름 헤더를 덮어 화면 응답에는 이 정책 하나만 실린다

function buildCsp(scriptSources: string): string {
  return [
    "default-src 'self'",
    `script-src ${scriptSources}`,
    // recharts·Base UI가 style 속성을 쓴다 — nonce는 속성에 붙일 수 없다
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    // FCM 기기 등록 — Firebase SDK가 부르는 두 호스트만 연다(sdk가 호스트를 바꾸면 GlobalErrorReporter의 CSP 위반 기록에 남는다)
    "connect-src 'self' https://firebaseinstallations.googleapis.com https://fcmregistrations.googleapis.com",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ')
}

// gstatic은 서비스 워커(app/firebase-messaging-sw.js)가 importScripts로 받는 Firebase 스크립트다 — 워커는 자기 응답의 정책을 따른다
export const ENFORCED_CSP = buildCsp("'self' 'unsafe-inline' https://www.gstatic.com")

export function nonceCsp(nonce: string): string {
  return buildCsp(`'self' 'nonce-${nonce}'`)
}

/** proxy.ts가 만든 nonce를 루트 레이아웃에 넘기는 요청 헤더 */
export const NONCE_HEADER = 'x-nonce'
