// ponytail: 고정 1.5s 상한, 느린 증권사면 스트리밍(Suspense)으로
const SEED_TIMEOUT_MS = 1500

/**
 * 서버가 미리 받는 조회에 두는 상한 — 넘거나 실패하면 화면을 붙잡지 않고 fallback으로 넘어가 클라이언트가 조회한다.
 * 넘으면 onTimeout으로 그 조회를 취소한다(응답을 쓰지 않는데 api·증권사 조회가 끝까지 돌지 않게). 먼저 끝나면 타이머를 지운다
 */
export async function withinSeedTimeout<T>(promise: Promise<T>, fallback: T, onTimeout?: () => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => {
      onTimeout?.()
      resolve(fallback)
    }, SEED_TIMEOUT_MS)
  })
  try {
    return await Promise.race([promise, timeout])
  } catch {
    return fallback
  } finally {
    clearTimeout(timer)
  }
}
