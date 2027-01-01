import type { Currency } from '@shared/lib/api-schema'
import type { BenchmarkPoint } from '../model/types'
import { fmtDecimal, fmtSignedPercent } from '@shared/lib/format/number'

export type BenchmarkSeriesKey = 'investmentIndex' | 'benchmarkIndex'

export function formatBenchmarkSeriesLabel(label: string, currency: Currency) {
  return `${label} (${currency})`
}

function parseYearMonth(value: string) {
  const match = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(value)
  if (!match) return null

  const month = Number(match[2])
  if (month < 1 || month > 12) return null

  return { year: match[1], month }
}

function parseDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null

  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null

  return { year: match[1], month, day }
}

export function formatBenchmarkMonth(value: string) {
  const parsed = parseYearMonth(value)
  return parsed ? `${parsed.year}년 ${parsed.month}월` : value
}

export function formatBenchmarkAxisMonth(value: string) {
  const parsed = parseYearMonth(value)
  return parsed ? `${parsed.year}.${String(parsed.month).padStart(2, '0')}` : value
}

// 아래 일자 포맷터는 비교·원본 일별/주별 차트 전용이라 입력이 항상 YYYY-MM-DD다 — 형식이 다르면 그대로 보인다
export function formatBenchmarkDate(value: string) {
  const parsed = parseDate(value)
  return parsed ? `${parsed.year}년 ${parsed.month}월 ${parsed.day}일` : value
}

// 원본 시세 배지 — 조회 기간이 1년 이상이면 연평균(서버 cagr), 그보다 짧으면 기간 상승률(서버 periodReturn).
// value는 배지 색(손익) 기준, text는 표시 문구
export function growthBadge(cagr: number | null | undefined, periodReturn: number | null | undefined): { value: number | null; text: string } {
  if (cagr != null) return { value: cagr, text: `${fmtSignedPercent(cagr)}/년` }
  if (periodReturn != null) return { value: periodReturn, text: `${fmtSignedPercent(periodReturn)} (기간)` }
  return { value: null, text: '-' }
}

export const GROWTH_BADGE_NOTE = '배지는 조회 기간이 1년 이상이면 연평균, 그보다 짧으면 기간 상승률입니다.'

// 비교 차트(투자·벤치마크 정규화 지수)와 '없음' 선택 시 단독 매매가격지수 차트가 함께 사용한다
export function formatIndexValue(value: unknown) {
  return typeof value === 'number' ? fmtDecimal(value, 1) : '-'
}

function formatPeriodReturn(value: number | null | undefined, isDaily: boolean) {
  if (value == null) return isDaily ? '기준일' : '기준주'
  return `${fmtSignedPercent(value)} ${isDaily ? '일간' : '주간'}`
}

export function formatBenchmarkTooltipValue(
  value: unknown,
  seriesKey: BenchmarkSeriesKey,
  point: BenchmarkPoint,
  isDaily: boolean,
) {
  const periodReturn = seriesKey === 'investmentIndex'
    ? point.investmentPeriodReturn
    : point.benchmarkPeriodReturn

  return `${formatIndexValue(value)} · ${formatPeriodReturn(periodReturn, isDaily)}`
}
