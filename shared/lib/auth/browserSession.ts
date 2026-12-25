import { getKakaoClientId } from '@shared/lib/env'

// 브라우저 쪽 세션 동작 — 401 갱신과 로그아웃의 단일 구현. $api 브라우저 전송·reapply(AT 갱신)·체결 SSE(auth-error 이벤트)·LogoutButton이 이 함수를 쓴다.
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

// 자동 로그아웃의 기본 이유 — 대시보드(DashboardLogoutErrorToast)가 왜 로그아웃됐는지 알린다
export const SESSION_EXPIRED = 'session_expired'

// 리다이렉트는 호출마다 그대로 해 bfcache로 복원된 페이지의 이후 401도 다시 logout·이동한다
let logoutInFlight: Promise<void> | null = null
// 사용자가 로그아웃을 눌렀다. beforeEnd의 요청이 401로 자동 로그아웃을 먼저 일으켜도 카카오계정까지 끝내야 해서 호출 사이에 공유한다
let kakaoRequested = false

// withKakao: 사용자가 직접 로그아웃할 때만 카카오계정 세션까지 끝낸다 — 남겨 두면 공용 PC에서 다음 사람이
// 카카오 버튼만 눌러도 이 계정으로 들어온다. 401 자동 로그아웃은 KISTA 세션만 끝낸다.
// logout_redirect_uri는 카카오 개발자 콘솔 [카카오 로그인] > [고급] > [로그아웃 리다이렉트 URI]에 등록된 값과 같아야 한다
// beforeEnd: 세션이 살아 있는 동안 할 정리(푸시 토큰 삭제). 실패를 던지지 않고 스스로 끝나야 한다
export async function logout(
  reason?: string,
  { withKakao = false, beforeEnd }: { withKakao?: boolean; beforeEnd?: () => Promise<void> } = {},
): Promise<never> {
  if (withKakao) kakaoRequested = true
  await beforeEnd?.()
  logoutInFlight ??= fetch('/api/auth/logout', { method: 'POST' })
    .then(() => {}, () => {})
    .finally(() => { logoutInFlight = null })
  await logoutInFlight
  // 사용자가 직접 로그아웃한 것이면 도중의 401이 붙인 이유를 싣지 않는다 — 안내가 틀리고, 카카오에 등록한 리다이렉트 주소와도 달라진다
  const target = reason && !kakaoRequested ? `/dashboard?error=${reason}` : '/dashboard'
  const clientId = kakaoRequested ? getKakaoClientId() : undefined
  window.location.href = clientId
    ? `https://kauth.kakao.com/oauth/logout?client_id=${clientId}&logout_redirect_uri=${encodeURIComponent(`${window.location.origin}${target}`)}`
    : target
  await new Promise(() => {}) // 리다이렉트 완료 전까지 중단
  throw new Error('unreachable')
}

async function readErrorCode(res: Response): Promise<string | null> {
  try {
    return ((await res.json()) as { error?: string }).error ?? null
  } catch {
    return null
  }
}

// 401 처리 한 곳 — $api 브라우저 전송이 쓴다. send는 같은 요청을 다시 만들 수 있어야 한다(재시도).
// 401이면 갱신 한 번 뒤 재시도, 갱신 거절·재시도도 401이면 로그아웃, 갱신 결과를 알 수 없으면 빈 503 응답(로그아웃하지 않는다).
// 403은 갱신하지 않는다(권한·상태 거절이라 갱신해도 같다)
// reloadOnStale: 상태·역할 변경 거절(TOKEN_STALE_ROLE)을 갱신·재시도한 뒤 화면을 다시 부를지. 조회(GET)만 켠다 —
// 쓰기 재시도 뒤 다시 부르면 성공 토스트·이동이 끊겨 사용자가 같은 저장을 또 보낸다
export async function fetchWithSession(send: () => Promise<Response>, { reloadOnStale = false } = {}): Promise<Response> {
  const res = await send()
  if (res.status !== 401) return res
  // body 먼저 읽어서 이유 캡처 — 갱신 이후엔 이 응답에 접근하지 않는다
  const errorCode = await readErrorCode(res)
  const refreshed = await refreshSession()
  if (refreshed === 'unavailable') return new Response(null, { status: 503 })
  if (refreshed === 'rejected') return logout(errorCode === 'TOKEN_BLACKLISTED' ? 'token_blacklisted' : SESSION_EXPIRED)
  // 갱신 성공 → 브라우저 쿠키가 이미 교체됐으므로 원래 요청 재시도
  const retry = await send()
  if (retry.status === 401) return logout(SESSION_EXPIRED)
  // 상태·역할이 바뀌어 옛 AT가 거절됐다(승인·반려·재신청·역할 변경). 화면 분기는 proxy가 AT 클레임으로 하므로
  // 지금 화면을 다시 불러 새 클레임으로 가르게 한다 — 안 하면 반려된 사용자가 다음 이동까지 보호 화면에 머문다
  if (reloadOnStale && errorCode === 'TOKEN_STALE_ROLE') window.location.reload()
  return retry
}
