import { CURRENCY_SCALE, type Currency } from '@shared/lib/api-schema'
import { pnlTextClass } from './pnl'

export function fmtUsd(n: number, digits = 2): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

// 부호는 표시할 자릿수로 반올림한 값으로 정한다 — 0으로 보이는 값에는 붙이지 않는다("+0.0%"·"-$0.00" 방지)
function signOf(value: number, digits: number): '+' | '-' | '' {
  const shown = Number(value.toFixed(digits))
  return shown > 0 ? '+' : shown < 0 ? '-' : ''
}

/** 부호 포함 금액. symbol을 주면 부호와 숫자 사이에 통화 기호를 삽입한다(예: "+$1,234.50"). */
export function fmtSignedUsd(n: number, digits = 2, symbol = ''): string {
  return `${signOf(n, digits)}${symbol}${fmtUsd(Math.abs(n), digits)}`
}

const compactUsdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 })
const narrowCompactUsdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumSignificantDigits: 2 })

/** 달러 축약 표기, 소수 최대 1자리(예: "$7.6B", "$12.3B") */
export function fmtCompactUsd(n: number): string {
  return compactUsdFormat.format(n)
}

const narrowCompactKrwFormat = new Intl.NumberFormat('ko-KR', { notation: 'compact', maximumSignificantDigits: 2 })

/** 계좌 통화 축약 표기, 유효숫자 2자리(예: "$12K", "12만원"; 좁은 칸용) */
export function fmtCompactMoneyNarrow(n: number, currency: Currency): string {
  if (currency === 'KRW') return `${narrowCompactKrwFormat.format(n)}원`
  return narrowCompactUsdFormat.format(n)
}

/** 0~1 비율을 부호 포함 %로. null/undefined는 '-' */
export function fmtSignedPercent(ratio: number | null | undefined, digits = 1): string {
  if (ratio == null) return '-'
  const percent = ratio * 100
  return `${signOf(percent, digits)}${Math.abs(percent).toFixed(digits)}%`
}

/** 부호 포함 % 옆에 쓰는 손익 색 — fmtSignedPercent와 같은 자릿수로 반올림해, "0.0%"로 보이는 값은 중립색이다 */
export function pnlRatioTextClass(ratio: number | null | undefined, digits = 1): string {
  return pnlTextClass(ratio == null ? 0 : Number((ratio * 100).toFixed(digits)))
}

/** 0~1 비율을 부호 포함 %p로. null/undefined는 '-' */
export function fmtSignedPercentPoint(ratio: number | null | undefined, digits = 1): string {
  return ratio == null ? '-' : `${fmtSignedPercent(ratio, digits)}p`
}

/**
 * Date → "2026. 8. 1." — ko-KR 기본 패턴은 CLDR 버전마다 다르다(CLDR 49부터 '2026/8/1').
 * 숫자만 받아 직접 조립해 런타임·브라우저와 무관하게 같은 표기를 낸다. 잘못된 날짜는 toLocale*처럼 'Invalid Date'
 */
export function fmtKoDate(date: Date, timeZone?: string): string {
  if (Number.isNaN(date.getTime())) return 'Invalid Date'
  const parts = new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value
  return `${part('year')}. ${part('month')}. ${part('day')}.`
}

export function fmtDate(dateStr: string): string {
  // 'yyyy-MM-dd'는 UTC 자정으로 파싱되므로 UTC로 포맷해야 뷰어 시간대(UTC 서쪽)에서 하루 밀리지 않는다
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
  return fmtKoDate(new Date(dateStr), dateOnly ? 'UTC' : undefined)
}

// 시각 표기는 보는 사람의 시간대가 아니라 KST로 한다 — 해외에서 열어도 관리자 로그·주문 시각이 서버 기준(KST)과 같게
const KST = 'Asia/Seoul'

// KST 기준 시·분·초(24시간)
function kstClock(date: Date): { hours: number; minutes: string; seconds: string } {
  const parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: KST }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '00'
  return { hours: Number(part('hour')), minutes: part('minute'), seconds: part('second') }
}

/** 날짜+시각(KST) → "2026. 8. 1. 오전 6:05:09" — 오전/오후 표기는 CLDR 버전마다 달라(CLDR 48은 'AM') fmtKoDate처럼 직접 조립한다 */
export function fmtDateTime(dateStr: string): string {
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return 'Invalid Date'
  const { hours, minutes, seconds } = kstClock(date)
  return `${fmtKoDate(date, KST)} ${hours < 12 ? '오전' : '오후'} ${hours % 12 || 12}:${minutes}:${seconds}`
}

/** M월 D일 축약형 — 차트 축 등 */
export function fmtMonthDay(dateStr: string): string {
  // 'yyyy-MM-dd'는 UTC 자정으로 파싱되므로 fmtDate와 같이 UTC로 포맷한다
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
  return new Date(dateStr).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric', ...(dateOnly && { timeZone: 'UTC' }) })
}

/** 'YYYY-MM' → "2026년 8월" — 문장 속 대상월 표기용(차트 축 축약형은 fmtShortYearMonth) */
export function fmtYearMonthKo(month: string): string {
  const [year, monthPart] = month.split('-')
  return `${year}년 ${Number(monthPart)}월`
}

/**
 * 'YYYY-MM' → "26.3월" — 월별 차트 축·툴팁용. 기록이 뜸하면 연도를 건너뛸 수 있어
 * (예: 2025-03, 2026-03) 연도 없이 "3월"만 쓰면 두 달이 같은 눈금으로 보인다.
 */
export function fmtShortYearMonth(month: string): string {
  const [year, monthPart] = month.split('-')
  const parsedMonth = Number(monthPart)
  if (!year || Number.isNaN(parsedMonth)) return month
  return `${year.slice(2)}.${parsedMonth}월`
}

const EOK = 100_000_000
const MAN = 10_000

/**
 * 차트 Y축 원화 눈금 — fmtKrw("1,000,000원")는 좁은 축 폭(44px)에 맞지 않아 만원 단위로 줄인다.
 * 1억 이상은 "60,000만"처럼 길어져 앞자리가 잘리므로 억 단위로 줄인다. 정확한 금액은 툴팁의 fmtKrw로 보여준다.
 * 소수 자릿수는 krwAxisScale의 최소 눈금 간격과 짝이다 — 한쪽만 바꾸면 눈금 표기가 겹친다.
 */
export function fmtKrwAxisTick(value: number): string {
  const abs = Math.abs(value)
  if (abs >= EOK) return `${(value / EOK).toLocaleString('ko-KR', { maximumFractionDigits: 2 })}억`
  if (abs >= MAN) return `${(value / MAN).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}만`
  return value === 0 ? '0' : `${value.toLocaleString('ko-KR', { maximumFractionDigits: 0 })}원`
}

/** fmtKrwAxisTick이 서로 다르게 적을 수 있는 최소 간격 — 1억 이상 100만원, 1만 이상 1천원, 그 아래 1원 */
function axisLabelUnit(largest: number, span: number): number {
  // 눈금은 값보다 위까지 나간다 — 1억·1만 바로 아래 값이면 넘어간 눈금의 표기 단위를 쓴다
  if (largest + Math.max(span, MAN / 5) >= EOK) return EOK / 100
  if (largest + Math.max(span, 2) >= MAN) return MAN / 10
  return 1
}

/**
 * 원화 축의 범위·눈금 — 값의 폭이 좁으면 recharts가 표기 단위보다 잘게 눈금을 나눠 "207만, 207만"처럼 겹치거나
 * "207.25만"이 "207.3만"으로 어긋난다. 그럴 때만 표기 단위의 1·2·5배 간격으로 눈금을 직접 준다.
 * 폭이 넉넉하면 빈 객체를 돌려줘 recharts가 고르게 둔다(krwYAxis의 snap125가 단위의 5배 이상으로 나눈다).
 */
export function krwAxisScale(values: readonly number[]): { domain?: [number, number]; ticks?: number[] } {
  if (values.length === 0) return {}
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min
  const unit = axisLabelUnit(Math.max(Math.abs(min), Math.abs(max)), span)
  // 눈금 5개(간격 4개) 기준 간격이 단위의 몇 배인가
  const unitsPerInterval = span / 4 / unit
  if (unitsPerInterval > 2.5) return {}

  const step = unit * (unitsPerInterval <= 1 ? 1 : unitsPerInterval <= 2 ? 2 : 5)
  let first = Math.floor(min / step)
  let last = Math.ceil(max / step)
  // 값이 거의 같으면 위아래로 한 칸씩 벌려 선을 가운데에 둔다
  if (last - first < 2) {
    first -= 1
    last += 1
  }
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step)
  return { domain: [first * step, last * step], ticks }
}

const DAY_MS = 86_400_000
const LONG_AXIS_DAYS = 300

/**
 * 날짜('YYYY-MM-DD') 축 눈금 포맷터를 고른다 — 범위가 300일을 넘으면 "26.03"(연·월), 300일 이하인데 해가 바뀌면
 * "25.12.28", 그 밖에는 fmtMonthDay("3. 15."). 1년·전체 기간 차트에서 월·일만 보이면 어느 해인지 구분할 수 없다.
 */
export function dateAxisTickFormatter(dates: readonly string[]): (value: string) => string {
  const first = dates[0]
  const last = dates[dates.length - 1]
  if (!first || !last) return fmtMonthDay
  const spanDays = Math.abs(Date.parse(last) - Date.parse(first)) / DAY_MS
  const crossesYear = first.slice(0, 4) !== last.slice(0, 4)
  if (spanDays > LONG_AXIS_DAYS) {
    return (value: string) => {
      const match = /^(\d{4})-(\d{2})/.exec(value)
      return match ? `${match[1].slice(2)}.${match[2]}` : value
    }
  }
  if (!crossesYear) return fmtMonthDay
  // 짧은 기간이 해를 넘으면 연·월만으로는 눈금이 겹쳐 연도를 붙인 일자로
  return (value: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
    return match ? `${match[1].slice(2)}.${Number(match[2])}.${Number(match[3])}` : value
  }
}

/**
 * 300일을 넘는 날짜 축의 눈금 — 각 달의 첫 데이터 날짜만 고른다. 일별 점을 그대로 두면 recharts가 고른 눈금이
 * 같은 달에 둘씩 걸려 "26.02, 26.02, 26.03"처럼 반복된다. 300일 이하는 undefined(recharts가 고른다).
 * dateAxisTickFormatter와 같은 기준이라 둘을 함께 쓴다.
 */
export function monthStartTicks(dates: readonly string[]): string[] | undefined {
  const first = dates[0]
  const last = dates[dates.length - 1]
  if (!first || !last) return undefined
  if (Math.abs(Date.parse(last) - Date.parse(first)) / DAY_MS <= LONG_AXIS_DAYS) return undefined
  const ticks: string[] = []
  let month = ''
  for (const date of dates) {
    const ym = date.slice(0, 7)
    if (ym !== month) {
      ticks.push(date)
      month = ym
    }
  }
  return ticks
}

/** 시각만 (KST, 24시간제) */
export function fmtTime(dateStr: string | Date): string {
  return new Date(dateStr).toLocaleTimeString('ko-KR', { hour12: false, timeZone: KST })
}

/** 만원 단위 입력값을 억원 단위 문자열로 변환 (예: 344468.13 → "34.4억") */
export function fmtKrwEok(manwon: number, digits = 1): string {
  return `${(manwon / 10000).toFixed(digits)}억`
}

const krwNumberFormat = new Intl.NumberFormat('ko-KR')

/** 원화 정수 금액 포맷 (예: 1000000 → "1,000,000원") */
export function fmtKrw(n: number): string {
  return `${krwNumberFormat.format(n)}원`
}

/** 계좌 통화 금액 — USD는 "$1,234.50", KRW는 "1,234원" */
export function fmtMoney(n: number, currency: Currency): string {
  // 서버가 KRW 합계를 소수 2자리로 줄 수 있다 — 원 단위로 반올림한다(-0은 0으로)
  if (currency === 'KRW') return fmtKrw(Math.round(n) || 0)
  return `$${fmtUsd(n)}`
}

/** 값이 없으면 '-', 있으면 계좌 통화 금액 */
export function fmtMoneyOrDash(n: number | null | undefined, currency: Currency): string {
  return n == null ? '-' : fmtMoney(n, currency)
}

/** 입력 칸 뒤에 붙이는 통화 단위 — KRW는 "원", 그 외는 통화 코드(USD) */
export function currencyUnit(currency: Currency): string {
  return currency === 'KRW' ? '원' : currency
}

/** 부호 포함 계좌 통화 금액 — 예: "+$1.50", "-1,000원" */
export function fmtSignedMoney(n: number, currency: Currency): string {
  const r = roundMoney(n, currency)
  return `${signOf(r, CURRENCY_SCALE[currency])}${fmtMoney(Math.abs(r), currency)}`
}

/** 계좌 통화 표시 단위로 반올림 — 소수 수량 × 가격의 단위 미만을 버린다 */
export function roundMoney(n: number, currency: Currency): number {
  const f = 10 ** CURRENCY_SCALE[currency]
  return Math.round(n * f) / f
}

/** 수량 — 정수는 그대로, 소수는 최대 8자리에서 끝의 0을 지운다 */
export function fmtQuantity(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(8).replace(/\.?0+$/, '')
}

/** 주식 수량 표시 — 앱 전역 수량 표기("12주")의 SSOT */
export function fmtShares(n: number): string {
  return `${fmtQuantity(n)}주`
}

/** 금액 표시 문자열의 숫자만 ●로 가린다 (예: "1,234,567원" → "●,●●●,●●●원") — 금액 감추기 설정용 */
export function maskAmount(display: string): string {
  return display.replace(/\d/g, '●')
}

/** 금액 입력 필드의 raw value에서 숫자만 남긴다 (AssetForm/TransactionFormDialog/BudgetForm 공용) */
export function digitsOnly(value: string): string {
  return value.replace(/[^0-9]/g, '')
}

/** digitsOnly 결과를 표시용 천단위 콤마 문자열로 변환 */
export function formatAmountDisplay(digits: string): string {
  return digits ? Number(digits).toLocaleString('ko-KR') : ''
}

/** 임의 시각을 KST 기준 'YYYY-MM-DD'로 — 문자열이면 Date로 파싱 후 적용 */
export function toKstDateString(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' })
}

export function todayKst(): string {
  return toKstDateString(new Date())
}

/** 0~1 비율을 정수 % 값으로 변환 — 부동소수점 오차 제거(NUMERIC(6,2) 정밀도 기준) */
export function ratioToPercent(ratio: number): number {
  return Math.round(ratio * 10000) / 100
}

/** 정수 % 값을 0~1 비율로 변환 */
export function percentToRatio(percent: number): number {
  return percent / 100
}

export { pnlTextClass }

// 고정 소수 자릿수 표기
export function fmtDecimal(n: number, digits: number): string {
  return n.toFixed(digits)
}

// 부호 없는 정수 % — 0~1 비율을 받는다
export function fmtPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`
}

// 부동소수 오차를 걷어 낸 숫자(표기가 아니라 계산용)
export function roundDecimal(n: number, digits: number): number {
  return Number(n.toFixed(digits))
}
