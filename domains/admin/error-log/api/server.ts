import { getApiBaseUrlOrNull } from '@shared/lib/env'
import { toClientErrorInput } from '../model/toClientErrorInput'

// instrumentation.ts의 onRequestError에서 호출 — 자기 프록시(app/api)를 거치지 않고 api로 직접 보내 재귀를 막는다
export async function reportServerError(
  error: unknown,
  request: { path: string; method: string },
  context: { routePath: string; routeType: string },
): Promise<void> {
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
