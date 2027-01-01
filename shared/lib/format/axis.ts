// 차트 축 눈금 — 원화 축 단위·범위, 날짜 축 포맷터·월 첫 눈금
import { fmtMonthDay } from './date'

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
