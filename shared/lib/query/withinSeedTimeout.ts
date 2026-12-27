// ponytail: 고정 1.5s 상한, 느린 증권사면 스트리밍(Suspense)으로
const SEED_TIMEOUT_MS = 1500

/** 서버가 미리 받는 조회에 두는 상한 — 넘거나 실패하면 화면을 붙잡지 않고 fallback으로 넘어가 클라이언트가 조회한다 */
export function withinSeedTimeout<T>(promise: Promise<T>, fallback: T): Promise<T> {
  return Promise.race([promise, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), SEED_TIMEOUT_MS))]).catch(() => fallback)
}
