import type { Currency } from '@shared/lib/api-schema'
import type { HousingBenchmarkPoint } from '../model/types'
import { fmtDecimal } from '@shared/lib/format'

export type HousingBenchmarkSeriesKey = 'investmentIndex' | 'benchmarkIndex'

// 비교 차트는 ETF(일별)·아파트(KB Land 주간 조사일 기준 주별) 두 케이스뿐이다 — 월별 원본 시세는
// 별도의 HousingBenchmarkQuintileTrendChart가 담당하므로 여기서는 등장하지 않는다.
export function housingBenchmarkChartNotice(isDaily: boolean) {
  return isDaily
    ? '일별 지수와 수익률은 서버 계산값입니다.'
    : '주간 지수와 수익률은 서버 계산값입니다.'
}

export function formatHousingBenchmarkSeriesLabel(label: string, currency: Currency) {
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

export function formatHousingBenchmarkMonth(value: string) {
  const parsed = parseYearMonth(value)
  return parsed ? `${parsed.year}년 ${parsed.month}월` : value
}

export function formatHousingBenchmarkAxisMonth(value: string) {
  const parsed = parseYearMonth(value)
  return parsed ? `${parsed.year}.${String(parsed.month).padStart(2, '0')}` : value
}

// 아래 일자 포맷터는 비교·원본 일별/주별 차트 전용이라 입력이 항상 YYYY-MM-DD다 — 형식이 다르면 그대로 보인다
export function formatHousingBenchmarkDate(value: string) {
  const parsed = parseDate(value)
  return parsed ? `${parsed.year}년 ${parsed.month}월 ${parsed.day}일` : value
}

export function formatHousingBenchmarkAxisDate(value: string) {
  const parsed = parseDate(value)
  return parsed
    ? `${String(parsed.month).padStart(2, '0')}.${String(parsed.day).padStart(2, '0')}`
    : value
}

// 아파트(주간) 축 전용 — 기본 조회 기간이 1~5년이라 연도 없는 MM.DD만으로는 축만 훑을 때
// 어느 해 데이터인지 구분이 안 된다. ETF(3M~1Y 기본)는 formatHousingBenchmarkAxisDate로 충분.
export function formatHousingBenchmarkAxisWeek(value: string) {
  const parsed = parseDate(value)
  return parsed
    ? `${parsed.year.slice(2)}.${String(parsed.month).padStart(2, '0')}.${String(parsed.day).padStart(2, '0')}`
    : value
}

function signedPercent(value: number) {
  const pct = value * 100
  return `${pct >= 0 ? '+' : ''}${fmtDecimal(pct, 1)}%`
}

// 원본 시세 배지 — 조회 기간이 1년 이상이면 연평균(서버 cagr), 그보다 짧으면 기간 상승률(서버 periodReturn)
export function formatGrowth(cagr: number | null | undefined, periodReturn: number | null | undefined) {
  if (cagr != null) return `${signedPercent(cagr)}/년`
  if (periodReturn != null) return `${signedPercent(periodReturn)} (기간)`
  return '-'
}

// 배지 색 기준 값 — 연평균이 있으면 그것, 없으면 기간 상승률
export function growthValue(cagr: number | null | undefined, periodReturn: number | null | undefined) {
  return cagr ?? periodReturn ?? null
}

export const GROWTH_BADGE_NOTE = '배지는 조회 기간이 1년 이상이면 연평균, 그보다 짧으면 기간 상승률입니다.'

// 비교 차트(투자·벤치마크 정규화 지수)와 '없음' 선택 시 단독 매매가격지수 차트가 함께 사용한다
export function formatHousingIndexValue(value: unknown) {
  return typeof value === 'number' ? fmtDecimal(value, 1) : '-'
}

function formatPeriodReturn(value: number | null | undefined, isDaily: boolean) {
  if (value == null) return isDaily ? '기준일' : '기준주'
  return `${value >= 0 ? '+' : ''}${fmtDecimal(value * 100, 1)}% ${isDaily ? '일간' : '주간'}`
}

export function formatHousingBenchmarkTooltipValue(
  value: unknown,
  seriesKey: HousingBenchmarkSeriesKey,
  point: HousingBenchmarkPoint,
  isDaily: boolean,
) {
  const periodReturn = seriesKey === 'investmentIndex'
    ? point.investmentPeriodReturn
    : point.benchmarkPeriodReturn

  return `${formatHousingIndexValue(value)} · ${formatPeriodReturn(periodReturn, isDaily)}`
}
