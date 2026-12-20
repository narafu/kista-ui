import { describe, expect, it } from 'vitest'
import { buildComparisonQuery, effectiveStrategy, resolvePeriod, type TabFilter } from './useBenchmarkFilters'

const tab = (patch: Partial<TabFilter>): TabFilter => ({
  strategy: { kind: 'ALL' },
  period: 'LAST_1_YEAR',
  custom: { from: '', to: '' },
  ...patch,
})

describe('resolvePeriod', () => {
  it('프리셋이면 range만 보낸다', () => {
    expect(resolvePeriod('ETF', tab({ period: 'LAST_3_MONTHS' }), '2026-07-17')).toEqual({ range: 'LAST_3_MONTHS' })
  })

  it('ETF 직접 입력은 일 단위 그대로, 종료일이 비면 오늘이다', () => {
    expect(resolvePeriod('ETF', tab({ period: 'CUSTOM', custom: { from: '2026-01-02', to: '' } }), '2026-07-17'))
      .toEqual({ from: '2026-01-02', to: '2026-07-17' })
  })

  it('아파트 직접 입력은 월 첫날~월 말일(진행 중인 달은 오늘)로 바꾼다', () => {
    expect(resolvePeriod('HOUSING', tab({ period: 'CUSTOM', custom: { from: '2025-06', to: '2026-07' } }), '2026-07-17'))
      .toEqual({ from: '2025-06-01', to: '2026-07-17' })
  })

  it('시작이 비면 from 키를 보내지 않는다', () => {
    expect(resolvePeriod('HOUSING', tab({ period: 'CUSTOM', custom: { from: '', to: '2026-03' } }), '2026-07-17'))
      .toEqual({ to: '2026-03-31' })
  })
})

describe('effectiveStrategy', () => {
  it('목록에서 사라진 전략은 전체로 본다', () => {
    expect(effectiveStrategy({ kind: 'STRATEGY', id: 'gone' }, ['s1'])).toEqual({ kind: 'ALL' })
  })

  it('목록이 아직 확정되지 않았으면 고른 전략을 그대로 둔다', () => {
    expect(effectiveStrategy({ kind: 'STRATEGY', id: 's1' }, undefined)).toEqual({ kind: 'STRATEGY', id: 's1' })
  })
})

describe('buildComparisonQuery', () => {
  it('개별 전략·ETF는 scope=STRATEGY와 symbol만 보낸다', () => {
    expect(buildComparisonQuery({ type: 'ETF', symbol: 'QLD' }, { kind: 'STRATEGY', id: 's1' }, { range: 'LAST_3_MONTHS' }))
      .toEqual({ scope: 'STRATEGY', strategyId: 's1', benchmarkType: 'ETF', symbol: 'QLD', range: 'LAST_3_MONTHS' })
  })

  it('전체·아파트는 scope=PORTFOLIO와 regionCode만 보낸다', () => {
    expect(buildComparisonQuery({ type: 'HOUSING', regionCode: '11680' }, { kind: 'ALL' }, { range: 'LAST_1_YEAR' }))
      .toEqual({ scope: 'PORTFOLIO', benchmarkType: 'HOUSING', regionCode: '11680', range: 'LAST_1_YEAR' })
  })
})
