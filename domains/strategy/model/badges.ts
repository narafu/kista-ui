// 사이클 재시작 정책 — 자동 시작 여부 + 다음 사이클에 넣을 직전 사이클 수익 비율(%)
export interface CycleRestart {
  cycleAutoStart: boolean
  cycleReinvestPercent: number
}

// 배지 문구 — 서버 CycleRestartPolicy.label()(알림 문구)과 같은 표기
export function cycleRestartLabel(s: CycleRestart): string {
  return s.cycleAutoStart ? `재투자 ${s.cycleReinvestPercent}%` : '연속 안 함'
}

// 연속 안 함은 무채색, 수익을 빼는 0%는 초록, 수익을 넣는 비율은 파랑
export function cycleRestartBadgeClass(s: CycleRestart): string {
  if (!s.cycleAutoStart) return 'bg-muted text-foreground'
  return s.cycleReinvestPercent === 0 ? 'bg-status-ok-bg text-status-ok' : 'bg-info-bg text-info'
}

/**
 * 전략 상태에 따른 CSS 색 토큰 값을 반환한다. (인라인 style용)
 * ACTIVE(정상)는 강조하지 않아 undefined, 그 외(PAUSED 등)는 --muted-foreground (회색).
 * 주문 상태 테두리(초록·주황·빨강)와 색 의미가 겹치지 않도록 상태색에는 상태 계열 색을 쓰지 않는다
 */
export function strategyStatusAccent(status: string): string | undefined {
  return status === 'ACTIVE' ? undefined : 'var(--muted-foreground)'
}

/** 전략 타입 축약 표기 — 배지용 (PRIVACY→P, INFINITE→I, 그 외 원문) */
export function strategyTypeShort(type: string): string {
  if (type === 'PRIVACY') return 'P'
  if (type === 'INFINITE') return 'I'
  return type
}
