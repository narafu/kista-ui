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

// 직접 입력 기간을 조회에 쓸 수 없는 이유 — 쓸 수 있으면 null. max는 오늘(월 단위 입력이면 이번 달)
export function customRangeError({ from, to }: { from: string; to: string }, max: string): string | null {
  if (!from || !to) return '시작일과 종료일을 모두 입력하세요.'
  if (from > to) return '시작일은 종료일보다 늦을 수 없습니다.'
  if (to > max) return '종료일은 오늘보다 늦을 수 없습니다.'
  return null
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
