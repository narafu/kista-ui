import { useSyncExternalStore } from 'react'

const TICK_MS = 10_000

function remainingMinutes(availableAt: string | null | undefined): number {
  if (!availableAt) return 0
  return Math.max(0, Math.ceil((Date.parse(availableAt) - Date.now()) / 60_000))
}

function subscribeClock(onTick: () => void): () => void {
  const id = setInterval(onTick, TICK_MS)
  return () => clearInterval(id)
}

/** 서버가 준 재신청 가능 시각(reapplyAvailableAt)까지 남은 분. 시간이 지나면 스스로 줄고, 없거나 지났으면 0 */
export function useCooldownMinutes(availableAt: string | null | undefined): number {
  const read = () => remainingMinutes(availableAt)
  return useSyncExternalStore(subscribeClock, read, read)
}
