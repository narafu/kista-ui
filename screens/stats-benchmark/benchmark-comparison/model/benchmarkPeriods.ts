import type { DateRangeCode } from '@shared/lib/date-range'

// 프리셋은 서버 range 코드 그대로(시작일 계산은 서버), CUSTOM만 사용자 입력 from/to
export type Period = Extract<DateRangeCode, 'LAST_3_MONTHS' | 'LAST_1_YEAR' | 'LAST_5_YEARS' | 'ALL'> | 'CUSTOM'

// ETF·아파트 탭 공용 기간 토글 순서 — 라벨은 메타 dateRangePresets, CUSTOM만 ui 문구
export const BENCHMARK_PERIOD_CODES = ['LAST_3_MONTHS', 'LAST_1_YEAR', 'LAST_5_YEARS', 'ALL'] as const satisfies readonly Period[]

export function toMonthInput(date: string) {
  return date.slice(0, 7)
}

export function fromMonthInput(month: string) {
  return `${month}-01`
}

// 종료월의 말일 — 단, 진행 중인 달은 오늘(max)을 넘기지 않는다
export function toMonthEnd(month: string, max: string) {
  const [year, monthIndex] = month.split('-').map(Number)
  const lastDay = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate()
  const end = `${month}-${String(lastDay).padStart(2, '0')}`
  return end > max ? max : end
}

export function subtractMonths(date: string, months: number) {
  const [year, month, day] = date.split('-').map(Number)
  const totalMonths = year * 12 + (month - 1) - months
  const targetYear = Math.floor(totalMonths / 12)
  const targetMonth = (totalMonths % 12) + 1
  const isLeapYear = targetYear % 4 === 0 && (targetYear % 100 !== 0 || targetYear % 400 === 0)
  const daysInMonth = targetMonth === 2
    ? (isLeapYear ? 29 : 28)
    : [4, 6, 9, 11].includes(targetMonth) ? 30 : 31
  const targetDay = Math.min(day, daysInMonth)

  return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`
}

export function emptyMessage(reason: string | null | undefined, isDaily: boolean) {
  if (reason === 'INSUFFICIENT_OVERLAP' || reason === 'INSUFFICIENT_COMMON_MONTHS') {
    return isDaily
      ? '투자 기록과 벤치마크 데이터가 겹치는 기간이 부족합니다(최소 2개 거래일). 비교 기간을 넓혀 보세요.'
      : '투자 기록과 벤치마크 데이터가 겹치는 기간이 부족합니다(최소 2주). 비교 기간을 넓혀 보세요.'
  }
  if (reason === 'NO_INVESTMENT_DATA') {
    return "선택한 기간에 전략 운용 기록이 없습니다. 기간을 넓히거나 전략을 '없음'으로 바꾸면 벤치마크 시세만 볼 수 있습니다."
  }
  return '비교할 수 있는 데이터가 충분하지 않습니다.'
}

export function uniqueSymbols(symbols: string[]) {
  return Array.from(new Set(symbols.flatMap((symbol) => {
    const normalized = symbol.trim().toUpperCase()
    return normalized ? [normalized] : []
  })))
}
