import { describe, expect, it, vi } from 'vitest'
import { $api, createServerApi } from '@shared/api/client'
import { assetSummaryQuery, assetTrendQuery, flowSummaryQuery, flowTrendQuery, latestTransactionQuery } from './aggregateQueries'

// 서버 prefetch와 브라우저가 같은 빌더로 같은 키를 만들고, 기간 정규화가 키·요청에 들어간다
describe('aggregateQueries', () => {
  it('서버 클라이언트와 $api가 같은 키를 만든다(hydration 공유)', () => {
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    expect(assetSummaryQuery(createServerApi('t'), undefined).queryKey).toEqual(assetSummaryQuery($api, undefined).queryKey)
  })

  it('연간 모드는 month를 YYYY-01로 정규화해 같은 연도를 한 키로 모은다', () => {
    const a = flowSummaryQuery($api, 'EXPENSE', { mode: 'yearly', month: '2026-07' }).queryKey
    const b = flowSummaryQuery($api, 'EXPENSE', { mode: 'yearly', month: '2026-11' }).queryKey
    expect(a).toEqual(b)
    expect(a[2]).toEqual({ params: { query: { type: 'EXPENSE', mode: 'YEARLY', month: '2026-01' } } })
    expect(flowSummaryQuery($api, 'EXPENSE', { mode: 'monthly', month: '2026-07' }).queryKey[2])
      .toEqual({ params: { query: { type: 'EXPENSE', mode: 'MONTHLY', month: '2026-07' } } })
  })

  it("TrendRange 'all'은 기간 파라미터를 생략한다", () => {
    expect(assetTrendQuery($api, 'all').queryKey[2]).toEqual({ params: { query: { months: undefined, endMonth: undefined } } })
    expect(flowTrendQuery($api, 'INCOME', { mode: 'monthly', month: '2026-07' }, 12).queryKey[2])
      .toEqual({ params: { query: { type: 'INCOME', mode: 'MONTHLY', month: '2026-07', range: 12 } } })
  })

  it('최신 거래일 조회는 오늘 달 기준 12개월 창 1건이다(서버 프리페치와 같은 키)', () => {
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    expect(latestTransactionQuery($api, '2026-12').queryKey[2])
      .toEqual({ params: { query: { from: '2026-01-01', to: '2026-12-31', sort: 'transactionDate,desc', size: 1 } } })
    expect(latestTransactionQuery(createServerApi('t'), '2026-12').queryKey).toEqual(latestTransactionQuery($api, '2026-12').queryKey)
  })

  it('이전 응답을 유지한다(placeholderData)', () => {
    expect(assetSummaryQuery($api).placeholderData).toBeDefined()
  })
})
