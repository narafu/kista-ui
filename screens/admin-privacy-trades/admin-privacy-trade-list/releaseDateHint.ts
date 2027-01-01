import { fmtDate } from '@shared/lib/format/date'

// 매매표는 발행일(미국 거래일) 다음 날 한국 세션에 적용된다(kista-api PrivacyDates.tradeDateOf) — 거래일로 알고 넣으면 하루 늦게 주문이 나간다.
// 서버가 발행일을 정확히 맞춰 찾으므로 미국 장이 없는 날짜로 넣은 매매표는 쓰이지 않는다
export function releaseDateHint(releaseDate: string): string | undefined {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(releaseDate) ? `${releaseDate}T00:00:00Z` : NaN)
  if (Number.isNaN(date.getTime())) return undefined
  if (date.getUTCDay() === 0 || date.getUTCDay() === 6) return '주말 발행일은 적용되는 거래일이 없습니다.'
  date.setUTCDate(date.getUTCDate() + 1)
  return `${fmtDate(date.toISOString().slice(0, 10))} 한국 거래일에 적용됩니다. 발행일이 미국 휴장일이면 적용되지 않습니다.`
}
