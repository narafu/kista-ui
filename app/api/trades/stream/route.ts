import { getAuthToken } from '@shared/lib/auth/token'
import { getApiBaseUrl } from '@shared/lib/env'
import { sseAuthErrorResponse } from '@shared/lib/proxy/routeHelpers'
import { shutdownSignal } from '@shared/lib/proxy/shutdownSignal'
import type { NextRequest } from 'next/server'
import { Agent, fetch as undiciFetch } from 'undici'

export const dynamic = 'force-dynamic'

// SSE는 장기 연결이므로 undici 기본 bodyTimeout(300s) 비활성화
const sseAgent = new Agent({ bodyTimeout: 0, headersTimeout: 0 })

export async function GET(request: NextRequest) {
  const token = await getAuthToken()
  if (!token) {
    // EventSource는 4xx를 onerror로만 받아 상태 코드를 알 수 없음
    // → 200 SSE 스트림으로 auth-error 이벤트를 보내 클라이언트가 세션을 갱신하거나 재연결을 중단하게 함
    return sseAuthErrorResponse()
  }

  // 서버가 내려갈 때(SIGTERM)도 스트림을 끊는다 — 안 끊으면 옛 컨테이너가 stop_grace_period를 다 채우고 강제 종료된다.
  // 끊긴 EventSource는 onerror로 다시 연결해 새 컨테이너로 간다
  const shutdown = shutdownSignal()
  const signal = AbortSignal.any([request.signal, shutdown])

  // undici fetch 사용 — dispatcher 옵션이 전역 fetch에서 지원되지 않아 TypeError 발생
  let upstream
  try {
    upstream = await undiciFetch(`${getApiBaseUrl()}/api/trades/stream`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'text/event-stream',
        'Cache-Control': 'no-cache',
      },
      dispatcher: sseAgent,
      signal,
    })
  } catch (error) {
    // api 재시작·연결 거부 — 처리되지 않은 예외(500) 대신 502로 알리고 EventSource가 재연결하게 둔다.
    // 브라우저가 먼저 끊은 경우(abort)는 응답을 받을 쪽이 없으니 로그를 남기지 않는다.
    // error 객체를 그대로 넘겨 cause(ECONNREFUSED 등)까지 남긴다
    // 서버 종료 중이면 오류가 아니라 다른 컨테이너로 다시 연결하라는 뜻이라 503으로 알린다
    if (shutdown.aborted) return new Response('Server shutting down', { status: 503 })
    if (!request.signal.aborted) console.error('[trades/stream] upstream connect failed:', error)
    return new Response('Upstream unavailable', { status: 502 })
  }

  if (!upstream.ok) {
    // 업스트림 401/403(토큰 만료·권한 상실) → no-token 분기와 동일하게 auth-error 이벤트로 알림(클라이언트가 갱신하거나 멈춘다)
    if (upstream.status === 401 || upstream.status === 403) {
      const body = (await upstream.json().catch(() => null)) as { error?: unknown } | null
      return sseAuthErrorResponse(body?.error === 'TOKEN_STALE_ROLE' ? 'TOKEN_STALE_ROLE' : undefined)
    }
    return new Response('Upstream error', { status: upstream.status })
  }

  return new Response(endOnShutdown(upstream.body, shutdown), {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
    },
  })
}

// 종료 신호로 끊긴 업스트림은 오류가 아니라 정상 종료로 끝낸다 — 오류로 끝내면 Next.js가 "failed to pipe response"를 남기고
// 오류 보고까지 간다. 닫힌 스트림은 EventSource가 곧바로 다시 연결한다
function endOnShutdown(source: AsyncIterable<Uint8Array> | null, shutdown: AbortSignal): ReadableStream<Uint8Array> | null {
  if (!source) return null
  const chunks = source[Symbol.asyncIterator]()
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await chunks.next()
        if (done) controller.close()
        else controller.enqueue(value)
      } catch (error) {
        if (shutdown.aborted) controller.close()
        else controller.error(error)
      }
    },
    // 브라우저가 끊으면 업스트림 읽기도 멈춘다
    cancel: async () => { await chunks.return?.() },
  })
}
