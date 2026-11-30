// 브라우저 쪽 세션 동작 — 401 갱신과 로그아웃의 단일 구현. 클라이언트 fetch(clientFetch·$api)와 LogoutButton이 이 함수를 쓴다(체결 SSE는 auth-error 이벤트로 따로 멈춘다).
// 진행 중 요청을 모듈 상태로 공유해 동시 다발 401이 RT를 한 번만 쓰고, 로그아웃도 한 번만 보낸다.

// unavailable: 갱신 결과를 알 수 없다(네트워크 실패, 401 외 상태 — Route Handler의 503, 그 사이 프록시의 502·504·408·429 등).
// 호출부는 로그아웃하지 않고 503으로 알린다. 응답만 잃었어도 kista-api가 같은 RT 재시도에 같은 후계를 주므로 다음 갱신이 안전하다.
// rejected: Route Handler가 RT 없음·서버 거절에 내는 401만 해당하며 로그아웃한다
export type RefreshOutcome = 'ok' | 'rejected' | 'unavailable'

let refreshInFlight: Promise<RefreshOutcome> | null = null

export function refreshSession(): Promise<RefreshOutcome> {
  refreshInFlight ??= fetch('/api/auth/refresh', { method: 'POST' })
    .then((r): RefreshOutcome => (r.ok ? 'ok' : r.status === 401 ? 'rejected' : 'unavailable'))
    .catch((): RefreshOutcome => 'unavailable')
    .finally(() => { refreshInFlight = null })
  return refreshInFlight
}

// 리다이렉트는 호출마다 그대로 해 bfcache로 복원된 페이지의 이후 401도 다시 logout·이동한다
let logoutInFlight: Promise<void> | null = null

export async function logout(reason?: string): Promise<never> {
  logoutInFlight ??= fetch('/api/auth/logout', { method: 'POST' })
    .then(() => {}, () => {})
    .finally(() => { logoutInFlight = null })
  await logoutInFlight
  window.location.href = reason ? `/dashboard?error=${reason}` : '/dashboard'
  await new Promise(() => {}) // 리다이렉트 완료 전까지 중단
  throw new Error('unreachable')
}
