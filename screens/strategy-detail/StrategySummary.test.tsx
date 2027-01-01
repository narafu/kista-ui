import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { strategyTypeMeta } from '@domains/meta/__fixtures__/testMeta'
import { strategy as buildStrategy, vrSummary } from '@domains/strategy/model/fixtures'
import type { Strategy } from '@domains/strategy/model/types'
import { orderPreview } from '@domains/strategy/order/model/fixtures'
import type { NextOrderPreview } from '@domains/strategy/order/model/types'
import { todayKst } from '@shared/lib/format/date'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { StrategyInfoCard } from './StrategyInfoCard'
import { StrategySummary } from './StrategySummary'

const infinite = buildStrategy({ type: 'INFINITE', cycleAutoStart: true, cycleReinvestPercent: 100, divisionCount: 20, ledgerDeposit: 3000, initialDeposit: 6000, startDate: '2026-10-21' })
const position = { currentRound: 10, unitAmount: 300, referencePrice: 30, targetPrice: 36 } as NonNullable<NextOrderPreview['position']>

// 요약 카드 칸 — 라벨 p → 칸
const cell = (label: string) => screen.getByText(label, { selector: 'p' }).parentElement!
// 전략 정보 목록 — 라벨 dt → 값 dd
const info = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling as HTMLElement

function renderBoth(strategy: Strategy, preview?: NextOrderPreview, isLoadingPreview = false) {
  const props = { strategy, preview, isLoadingPreview }
  return renderApp(<><StrategySummary {...props} /><StrategyInfoCard {...props} /></>, {
    meta: { strategyTypes: [strategyTypeMeta({ code: 'INFINITE', divisionCounts: [20, 40] })] },
  })
}

beforeEach(() => { mockApi({ 'GET /api/accounts/{accountId}/prices': { prices: [] } }) })

describe('INFINITE', () => {
  it('예수금·1회 매수, 진행 회차·목표가는 요약에, 나머지는 전략 정보에 보인다', () => {
    renderBoth(infinite, orderPreview({ position }))
    expect(cell('예수금')).toHaveTextContent('$3,000.00')
    expect(cell('예수금')).toHaveTextContent('1회 매수 $300.00')
    expect(cell('진행 회차')).toHaveTextContent('10.0 / 20회')
    expect(cell('진행 회차')).toHaveTextContent('목표가 $36.00')
    expect(info('기준가')).toHaveTextContent('$30.00')
    expect(info('분할')).toHaveTextContent('20분할')
    expect(info('다음 사이클')).toHaveTextContent('재투자 100%')
    expect(info('사이클 시작 자산')).toHaveTextContent('$6,000.00')
    expect(info('시작일')).toHaveTextContent('2026. 10. 21.')
  })

  it('회차가 분할 수를 넘어도 막대는 넘치지 않는다', () => {
    const { container } = renderBoth(infinite, orderPreview({ position: { ...position, currentRound: 25 } }))
    expect(container.querySelector<HTMLElement>('.bg-chart-1')!.style.width).toBe('100%')
  })

  it('미리보기에 포지션이 없으면 "-", 조회 중이면 "-"가 아니다', () => {
    const { unmount } = renderBoth(infinite, orderPreview({ position: null, skipReason: 'CYCLE_ENDED' }))
    expect(cell('진행 회차')).toHaveTextContent('-')
    expect(info('기준가')).toHaveTextContent('-')
    unmount()
    renderBoth(infinite, undefined, true)
    expect(cell('진행 회차')).not.toHaveTextContent('-')
    expect(info('기준가')).not.toHaveTextContent('-')
  })
})

describe('PRIVACY', () => {
  it('분할이 없는 유형은 사이클 시작 자산을 요약에 두고 운용 방식을 매매표로 적는다', () => {
    renderBoth({ ...infinite, type: 'PRIVACY', divisionCount: undefined })
    expect(cell('사이클 시작 자산')).toHaveTextContent('$6,000.00')
    expect(info('운용 방식')).toHaveTextContent('매매표')
    expect(info('다음 사이클')).toHaveTextContent('재투자 100%')
    expect(screen.queryByText('분할')).toBeNull()
    expect(screen.queryByText('진행 회차')).toBeNull()
  })
})

describe('VR', () => {
  // 오늘 기준 정확히 2주 뒤 롤오버 — todayKst()와 같은 KST 날짜에서 계산한다
  const nextRolloverDate = new Date(Date.parse(todayKst()) + 14 * 86_400_000).toISOString().slice(0, 10)
  const vr = (over: Parameters<typeof vrSummary>[0], startDate?: string): Strategy => ({ ...infinite, type: 'VR', divisionCount: undefined, startDate, vr: vrSummary(over) })

  it('Pool·V값은 요약에, 주기·운용 방식·G값은 전략 정보에 보인다', () => {
    renderBoth(vr({ value: 3000, bandWidth: 15, intervalWeeks: 4, recurringAmount: -100, currentPool: 2000, poolLimit: 500, poolLimitRate: 0.5, gradient: 20 }))
    expect(cell('Pool')).toHaveTextContent('$2,000.00')
    expect(cell('Pool')).toHaveTextContent('한도 $500.00 (50%)')
    expect(cell('V값')).toHaveTextContent('$3,000.00')
    expect(cell('V값')).toHaveTextContent('밴드 폭 15%')
    expect(info('주기')).toHaveTextContent('4주')
    expect(info('운용 방식')).toHaveTextContent('인출식($100.00)')
    expect(info('G값')).toHaveTextContent('20')
    expect(info('다음 사이클 시작')).toHaveTextContent('미설정')
    expect(info('시작일')).toHaveTextContent('미설정')
    expect(screen.queryByText('다음 사이클')).toBeNull()
  })

  it.each([[200, '적립식($200.00)'], [0, '거치식']])('적립·인출액 %s → %s', (recurringAmount, text) => {
    renderBoth(vr({ recurringAmount }))
    expect(info('운용 방식')).toHaveTextContent(text)
  })

  it('다음 사이클 시작일을 보이고, 시작일만 있으면 -', () => {
    const { unmount } = renderBoth(vr({ nextRolloverDate: '2026-08-29' }, '2026-08-01'))
    expect(info('다음 사이클 시작')).toHaveTextContent('2026. 8. 29.')
    expect(info('시작일')).toHaveTextContent('2026. 8. 1.')
    unmount()
    renderBoth(vr({}, '2026-08-01'))
    expect(info('다음 사이클 시작')).toHaveTextContent(/^-$/)
  })

  it('G값·Pool 한도의 예정 변화를 함께 보인다', () => {
    renderBoth(vr({ nextRolloverDate, gradient: 11, poolLimitRate: 0.7, nextGradient: 12, nextPoolLimitRate: 0.65 }))
    expect(info('G값')).toHaveTextContent('11(2주 후 +1)')
    expect(cell('Pool')).toHaveTextContent('(70%, 2주 후 -5%)')
  })
})
