// 이상 징후의 "비활성" 기준 — 이 일수 동안 접수된 주문이 없는 ACTIVE 전략 계좌. 서버 기본값(7)과 같은 값이 기본이다
export const INACTIVE_DAYS_OPTIONS = [7, 14, 30] as const
export type InactiveDays = (typeof INACTIVE_DAYS_OPTIONS)[number]
export const DEFAULT_INACTIVE_DAYS: InactiveDays = 7

export function parseInactiveDays(value?: string): InactiveDays {
  return INACTIVE_DAYS_OPTIONS.find((days) => String(days) === value) ?? DEFAULT_INACTIVE_DAYS
}
