type SignalSource = { once: (event: 'SIGTERM', listener: () => void) => unknown }

/**
 * 서버가 SIGTERM을 받으면 abort되는 신호 — 스스로 끝나지 않는 장기 응답(SSE)을 먼저 닫는 데 쓴다.
 * Next.js start-server는 SIGTERM에 server.close()로 처리 중 요청이 끝나길 기다리는데, SSE는 끝나지 않아
 * blue/green 교체 때마다 stop_grace_period(35s)를 다 채우고 SIGKILL됐다. 스트림을 끊으면 EventSource가 onerror로
 * 다시 연결하고, Caddy는 연결 거부를 새 컨테이너로 재시도한다(kista-infra Caddyfile upstream-common)
 */
export function createShutdownSignal(source: SignalSource): AbortSignal {
  const controller = new AbortController()
  source.once('SIGTERM', () => controller.abort(new Error('server shutting down')))
  return controller.signal
}

// 프로세스당 하나 — dev HMR로 모듈이 다시 평가돼도 리스너가 쌓이지 않게 globalThis에 둔다
const globalForShutdown = globalThis as { __kistaShutdownSignal?: AbortSignal }

export function shutdownSignal(): AbortSignal {
  globalForShutdown.__kistaShutdownSignal ??= createShutdownSignal(process)
  return globalForShutdown.__kistaShutdownSignal
}
