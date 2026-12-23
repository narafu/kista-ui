import { describe, expect, it } from 'vitest'
import { buildComparisonQuery, effectiveStrategy, parseCustomRange, resolvePeriod, type TabFilter } from './useBenchmarkFilters'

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

  it('ETF 직접 입력은 일 단위 그대로 보낸다', () => {
    expect(resolvePeriod('ETF', tab({ period: 'CUSTOM', custom: { from: '2026-01-02', to: '2026-07-16' } }), '2026-07-17'))
      .toEqual({ from: '2026-01-02', to: '2026-07-16' })
  })

  it('아파트 직접 입력은 월 첫날~월 말일(진행 중인 달은 오늘)로 바꾼다', () => {
    expect(resolvePeriod('HOUSING', tab({ period: 'CUSTOM', custom: { from: '2025-06', to: '2026-07' } }), '2026-07-17'))
      .toEqual({ from: '2025-06-01', to: '2026-07-17' })
  })
})

describe('parseCustomRange', () => {
  const fallback = { from: '2026-04-17', to: '2026-07-17' }

  it('주소의 기간이 올바르면 그대로 쓴다', () => {
    expect(parseCustomRange({ from: '2026-01-02', to: '2026-02-03' }, fallback)).toEqual({ from: '2026-01-02', to: '2026-02-03' })
  })

  it.each([
    ['빠진 값', { from: null, to: '2026-02-03' }],
    ['순서가 뒤집힌 값', { from: '2026-03-01', to: '2026-02-03' }],
    ['오늘 이후', { from: '2026-01-02', to: '2026-07-18' }],
    ['없는 날짜', { from: '2026-02-31', to: '2026-04-03' }],
    ['날짜가 아닌 값', { from: 'abc', to: '2026-04-03' }],
    ['월 단위 값', { from: '2026-01', to: '2026-04' }],
  ])('%s이면 기본 기간으로 돌린다', (_, raw) => {
    expect(parseCustomRange(raw, fallback)).toEqual(fallback)
  })

  it('기본 기간이 월 단위면 월만 받는다', () => {
    const months = { from: '2025-07', to: '2026-07' }
    expect(parseCustomRange({ from: '2026-01', to: '2026-03' }, months)).toEqual({ from: '2026-01', to: '2026-03' })
    expect(parseCustomRange({ from: '2026-13', to: '2026-14' }, months)).toEqual(months)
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
