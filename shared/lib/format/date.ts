// 날짜·시각 표기와 KST 날짜 문자열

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

/** 날짜+시각 → "2026. 8. 1. 오전 6:05:09" — 오전/오후 표기는 CLDR 버전마다 달라(CLDR 48은 'AM') fmtKoDate처럼 직접 조립한다 */
export function fmtDateTime(dateStr: string): string {
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return 'Invalid Date'
  const hours = date.getHours()
  const [minutes, seconds] = [date.getMinutes(), date.getSeconds()].map((n) => String(n).padStart(2, '0'))
  return `${fmtKoDate(date)} ${hours < 12 ? '오전' : '오후'} ${hours % 12 || 12}:${minutes}:${seconds}`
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

/** 시각만 (24시간제) */
export function fmtTime(dateStr: string | Date): string {
  return new Date(dateStr).toLocaleTimeString('ko-KR', { hour12: false })
}

/** 임의 시각을 KST 기준 'YYYY-MM-DD'로 — 문자열이면 Date로 파싱 후 적용 */
export function toKstDateString(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' })
}

export function todayKst(): string {
  return toKstDateString(new Date())
}
