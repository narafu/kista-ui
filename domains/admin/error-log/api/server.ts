import { getApiBaseUrlOrNull } from '@shared/lib/env'
import { toClientErrorInput } from '../model/toClientErrorInput'

// 예상된 연결 끊김은 오류가 아니다 — 클라이언트가 이동·취소한 요청(ResponseAborted),
// api 재배포로 업스트림이 끊긴 체결 SSE(클라이언트 EventSource가 다시 연결한다).
// SSE 경로의 pipe 실패는 원인(cause)을 가리지 않고 거른다 — 장기 연결이 끊기는 건 어떤 이유든 재연결로 복구된다
function isExpectedDisconnect(error: unknown, routePath: string): boolean {
  if (!(error instanceof Error)) return false
  return error.name === 'ResponseAborted' || (routePath === '/api/trades/stream' && error.message === 'failed to pipe response')
}

// instrumentation.ts의 onRequestError에서 호출 — 자기 프록시(app/api)를 거치지 않고 api로 직접 보내 재귀를 막는다
export async function reportServerError(
  error: unknown,
  request: { path: string; method: string },
  context: { routePath: string; routeType: string },
): Promise<void> {
  if (isExpectedDisconnect(error, context.routePath)) return
  try {
    const base = getApiBaseUrlOrNull()
    if (!base) return
    // request.headers(쿠키·Authorization)는 받지도 보내지도 않고, 쿼리스트링(OAuth code 등)은 뗀다
    const input = toClientErrorInput(error, {
      pathname: request.path.split('?')[0],
      source: 'server',
      method: request.method,
      routePath: context.routePath,
      routeType: context.routeType,
    })
    await fetch(`${base}/api/client-errors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(3000),
    })
  } catch {
    // 리포트 실패는 무시
  }
}
