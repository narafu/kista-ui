import { $api } from '@shared/api/client'
import type { PeriodQuery } from '@shared/lib/date-range'
import { subtractMonths } from '../benchmark-comparison/model/benchmarkPeriods'

const PRESET_MONTHS: Partial<Record<NonNullable<PeriodQuery['range']>, number>> = {
  LAST_3_MONTHS: 3,
  LAST_1_YEAR: 12,
  LAST_5_YEARS: 60,
}

/**
 * 5분위 시세는 월간 자료다. 서버 `range`는 오늘에서 N개월을 빼므로 자료가 아직 없는 이번 달과 시작 달이 빠져
 * "최근 1년"이 10~11개월치가 되고 1년 상승률이 비어 버린다. 받은 자료의 최신 기준월에서 N개월 전부터 다시 받는다.
 */
export function useQuintileSeriesQuery(period: PeriodQuery, regionCode: string) {
  const byToday = $api.useQuery('get', '/api/stats/housing-benchmark/series', {
    params: { query: { ...period, regionCode } },
  })
  const months = period.range && PRESET_MONTHS[period.range]
  const latestMonth = byToday.data?.points.at(-1)?.baseMonth
  const from = months && latestMonth ? subtractMonths(latestMonth, months) : undefined
  const byLatestMonth = $api.useQuery('get', '/api/stats/housing-benchmark/series', {
    params: { query: { from, regionCode } },
  }, { enabled: from !== undefined })
  return from === undefined ? byToday : byLatestMonth
}
