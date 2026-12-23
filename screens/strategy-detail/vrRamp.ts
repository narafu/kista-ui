import type { Strategy } from '@domains/strategy/model/types'

type Vr = NonNullable<Strategy['vr']>

// 오늘(KST)부터 롤오버 예정일까지 — 주 단위로 떨어지면 "N주 후", 아니면 "N일 후". 지났거나 오늘이면 "다음 사이클"(롤오버 대기)
export function rolloverIn(rolloverDate: string, today: string): string {
  const days = Math.round((Date.parse(rolloverDate) - Date.parse(today)) / 86_400_000)
  if (days <= 0) return '다음 사이클'
  return days % 7 === 0 ? `${days / 7}주 후` : `${days}일 후`
}

/** 다음 사이클에 램프로 바뀔 변화량("2주 후 +1") — 표시값이 달라지는 항목만 담는다 */
export function vrRampNotice(vr: Vr, today: string): { gradient?: string; poolLimitRate?: string } {
  if (!vr.nextRolloverDate) return {}
  const until = rolloverIn(vr.nextRolloverDate, today)
  const notice = (diff: number | null, unit = '') => (diff ? `${until} ${diff > 0 ? '+' : ''}${diff}${unit}` : undefined)
  return {
    gradient: notice(vr.nextGradient == null ? null : vr.nextGradient - vr.gradient),
    poolLimitRate: notice(vr.nextPoolLimitRate == null ? null : Math.round(vr.nextPoolLimitRate * 100) - Math.round(vr.poolLimitRate * 100), '%'),
  }
}
