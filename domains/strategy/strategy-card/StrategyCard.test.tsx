import { screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { fmtDate, todayKst } from '@shared/lib/format'
import type { Strategy } from '@domains/strategy/model/types'
import { dcaRule, strategy as buildStrategy } from '@domains/strategy/model/fixtures'
import type { LedgerCheck, OrderWarning } from '@domains/strategy/order/model/types'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { strategyTypeMeta } from '@domains/meta/__fixtures__/testMeta'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { StrategyCard } from './StrategyCard'

// todayKst() 기준 며칠 뒤/전 날짜를 yyyy-MM-dd로 계산 (달력일 산술만 필요 — UTC로 취급해도 안전)
function addDaysToKstDate(days: number): string {
  const [y, m, d] = todayKst().split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

// 실제 DTO에서 파생 — 목 리터럴에서 필요한 필드만 채우고 나머지는 Partial로 생략
const SHORT: LedgerCheck = { remainingLedger: 50, requiredBuyUsd: 100, sufficient: false, trimmed: false, requiredBuyQuantity: 2, fittedBuyQuantity: 0 }
// 서버가 만든 경고 — 카드는 코드만 보고 문장(detail)은 쓰지 않는다
const w = (code: OrderWarning['code']): OrderWarning => ({ code, detail: `${code} 서버 문장` })
const OK: LedgerCheck = { remainingLedger: 500, requiredBuyUsd: 100, sufficient: true, trimmed: false, requiredBuyQuantity: 2, fittedBuyQuantity: 2 }

// 분할 수를 쓰는 전략 타입(INFINITE)만 divisionCounts가 있다
const CARD_META = { strategyTypes: [strategyTypeMeta({ code: 'INFINITE', divisionCounts: [20, 30, 40] })] }

// 카드가 읽는 단건 미리보기 캐시를 심어 둔다(신선한 캐시라 네트워크를 타지 않는다)
function renderCard(ui: ReactElement<{ strategy: Strategy }>) {
  const queryClient = createQueryClient()
  const { queryKey } = $api.queryOptions('get', '/api/trading-cycles/{id}/preview', { params: { path: { id: ui.props.strategy.id } } })
  queryClient.setQueryData(queryKey, previewState.data)
  return renderApp(ui, { queryClient, meta: CARD_META })
}

let previewState = {
  data: {
    orders: [] as Array<{ direction: string; price: number; quantity: number }>,
    todayOrders: [] as Array<{ status: 'PLANNED' | 'PLACED'; direction: 'BUY' | 'SELL' }>,
    otherStrategiesPlannedBuyUsd: 0,
    ledgerCheck: null as LedgerCheck | null,
    accountCashCheck: null as { availableUsd: number; requiredBuyUsd: number; correctionBuyUsd: number; sufficient: boolean } | null,
    accountHoldingsCheck: null as { availableQuantity: number; requiredSellQuantity: number; sufficient: boolean } | null,
    warnings: [] as OrderWarning[],
  },
}

const strategy: Strategy = {
  id: 'strategy-1',
  accountId: 'account-1',
  type: 'INFINITE',
  status: 'ACTIVE',
  ticker: 'MAGX',
  cycleAutoStart: true, cycleReinvestPercent: 100,
  initialDeposit: 2103,
  divisionCount: 20,
  isReverseMode: false,
  cycleInProgress: true,
  currentRound: 10.3,
  allowedActions: [],
  blockedActions: [],
}

describe('StrategyCard mobile row', () => {
  beforeEach(() => {
    previewState = {
      data: {
        orders: [],
        todayOrders: [],
        otherStrategiesPlannedBuyUsd: 0,
        ledgerCheck: null,
        accountCashCheck: null,
        accountHoldingsCheck: null,
        warnings: [],
      },
    }
  })

  it('keeps the round label on a single line in the mobile row', () => {
    renderCard(<StrategyCard accountId="account-1" strategy={strategy} />)

    const roundBadges = screen.getAllByText('10.3회차')

    expect(roundBadges[0]).toHaveClass('whitespace-nowrap')
    expect(roundBadges[0]).toHaveClass('shrink-0')
  })

  it('places only the seed badge in the mobile top row', () => {
    renderCard(<StrategyCard accountId="account-1" strategy={strategy} />)

    const topRow = screen.getByTestId('strategy-card-mobile-top-row')
    const mainRow = screen.getByTestId('strategy-card-mobile-main-row')

    expect(topRow).toHaveTextContent('INFINITE재투자 100%')
    expect(topRow).not.toHaveTextContent('20분할')
    expect(mainRow).not.toHaveTextContent('재투자')
    expect(mainRow).toHaveTextContent('20분할')
    expect(mainRow).toHaveTextContent('MAGX')
    expect(mainRow).toHaveTextContent('10.3회차')
    expect(screen.queryByRole('img', { name: 'ACTIVE' })).not.toBeInTheDocument()
  })

  it('shows VR marker without rendering division count', () => {
    renderCard(<StrategyCard
      accountId="account-1"
      strategy={{
        ...strategy,
        type: 'VR',
        ticker: 'TQQQ',
        divisionCount: undefined,
        currentRound: undefined,
        vr: {
          value: 3000,
          bandWidth: 15,
          intervalWeeks: 4,
          recurringAmount: 0,
          poolLimit: 1000,
          poolLimitRate: 0.5,
          gradient: 10,
          initialGradient: 10,
          gGraceWeeks: 52,
          gStepWeeks: 26,
          gMax: 20,
          initialPoolLimitRate: 0.5,
          pGraceWeeks: 52,
          pStepWeeks: 26,
          poolLimitFloor: 0.3,
        },
      }}
    />)

    expect(screen.getAllByText('VR')[0]).toBeInTheDocument()
    expect(screen.getAllByText('V $3,000.00')[0]).toBeInTheDocument()
    expect(screen.queryByText('undefined분할')).not.toBeInTheDocument()
    expect(screen.getByTestId('strategy-card-mobile-top-row')).not.toHaveTextContent('재투자')
  })

  it('VR 카드는 다음 사이클 시작일을 PC 정보 행과 모바일 배지 행에 보인다', () => {
    renderCard(<StrategyCard
      accountId="account-1"
      strategy={{
        ...strategy,
        type: 'VR',
        ticker: 'TQQQ',
        divisionCount: undefined,
        currentRound: undefined,
        vr: {
          value: 3000,
          nextRolloverDate: '2027-01-01',
          bandWidth: 15,
          intervalWeeks: 4,
          recurringAmount: 0,
          poolLimit: 1000,
          poolLimitRate: 0.5,
          gradient: 10,
          initialGradient: 10,
          gGraceWeeks: 52,
          gStepWeeks: 26,
          gMax: 20,
          initialPoolLimitRate: 0.5,
          pGraceWeeks: 52,
          pStepWeeks: 26,
          poolLimitFloor: 0.3,
        },
      }}
    />)

    expect(screen.queryByText('다음 사이클')).not.toBeInTheDocument()
    expect(screen.getByText(fmtDate('2027-01-01'))).toBeInTheDocument()
    expect(screen.getByTestId('strategy-card-mobile-top-row')).toHaveTextContent(`다음 사이클 시작 ${fmtDate('2027-01-01')}`)
  })

  it('marks borders green once every planned direction has been placed today', () => {
    previewState = {
      ...previewState,
      data: {
        ...previewState.data,
        orders: [{ direction: 'BUY', price: 1200, quantity: 1 }],
        todayOrders: [{ status: 'PLACED', direction: 'BUY' }],
        ledgerCheck: OK,
      },
    }

    renderCard(<StrategyCard accountId="account-1" strategy={strategy} />)

    // 정상은 테두리 없이 체크 + "접수됨" 배지로만 알린다
    expect(screen.queryByTestId('strategy-order-border-accent')).not.toBeInTheDocument()
    // 스크린리더에는 전체 문구만, 보이는 "접수됨"은 읽지 않는다
    const srTexts = screen.getAllByText('오늘 주문 접수됨')
    expect(srTexts.length).toBeGreaterThan(0)
    for (const el of srTexts) expect(el).toHaveClass('sr-only')
    for (const el of screen.getAllByText('접수됨')) expect(el).toHaveAttribute('aria-hidden', 'true')
  })

  it('marks borders red when the budget is insufficient before any order has been attempted', () => {
    previewState = {
      ...previewState,
      data: {
        ...previewState.data,
        orders: [{ direction: 'BUY', price: 1200, quantity: 1 }],
        todayOrders: [],
        ledgerCheck: SHORT, accountCashCheck: null, accountHoldingsCheck: null,
        warnings: [w('LEDGER_SHORTFALL')],
      },
    }

    renderCard(<StrategyCard accountId="account-1" strategy={strategy} />)

    expect(screen.getByTestId('strategy-order-border-accent')).toHaveAttribute('style', expect.stringContaining('border-color: var(--status-error);'))
    // 색만으로 전달하지 않도록 같은 판정을 배지 텍스트로도 보여준다 (모바일·PC 레이아웃 각각)
    expect(screen.getAllByText('전략 매수 가능 금액 부족')).toHaveLength(2)
  })

  it('marks borders red with an account-level badge when the account cash is short', () => {
    previewState = {
      ...previewState,
      data: {
        ...previewState.data,
        orders: [{ direction: 'BUY', price: 1200, quantity: 1 }],
        todayOrders: [],
        ledgerCheck: OK,
        accountCashCheck: { availableUsd: 300, requiredBuyUsd: 1200, correctionBuyUsd: 0, sufficient: false },
        warnings: [w('ACCOUNT_CASH_SHORTFALL')],
      },
    }

    renderCard(<StrategyCard accountId="account-1" strategy={strategy} />)

    expect(screen.getByTestId('strategy-order-border-accent')).toHaveAttribute('style', expect.stringContaining('border-color: var(--status-error);'))
    expect(screen.getAllByText('계좌 예수금 부족')).toHaveLength(2)
  })

  it('marks borders with a warn badge when only some buys may be rejected once correction orders are excluded', () => {
    previewState = {
      ...previewState,
      data: {
        ...previewState.data,
        orders: [{ direction: 'BUY', price: 326.41, quantity: 1 }],
        todayOrders: [],
        ledgerCheck: OK,
        accountCashCheck: { availableUsd: 250, requiredBuyUsd: 326.41, correctionBuyUsd: 115.6, sufficient: false },
        warnings: [w('ACCOUNT_CASH_PARTIAL')],
      },
    }

    renderCard(<StrategyCard accountId="account-1" strategy={strategy} />)

    expect(screen.getByTestId('strategy-order-border-accent')).toHaveAttribute('style', expect.stringContaining('border-color: var(--warn);'))
    expect(screen.getAllByText('보정 주문 거절 가능')).toHaveLength(2)
  })

  it('marks borders red with a holdings badge when the account holds fewer shares than today sells need', () => {
    previewState = {
      ...previewState,
      data: {
        ...previewState.data,
        orders: [{ direction: 'SELL', price: 1300, quantity: 12 }],
        todayOrders: [],
        accountHoldingsCheck: { availableQuantity: 5, requiredSellQuantity: 12, sufficient: false },
        warnings: [w('HOLDINGS_SHORTFALL')],
      },
    }

    renderCard(<StrategyCard accountId="account-1" strategy={strategy} />)

    expect(screen.getByTestId('strategy-order-border-accent')).toHaveAttribute('style', expect.stringContaining('border-color: var(--status-error);'))
    expect(screen.getAllByText('보유 수량 부족')).toHaveLength(2)
  })

  it('marks borders red when sell placed but buy is unplaced and still short on budget', () => {
    previewState = {
      ...previewState,
      data: {
        ...previewState.data,
        orders: [
          { direction: 'BUY', price: 1200, quantity: 1 },
          { direction: 'SELL', price: 1300, quantity: 1 },
        ],
        todayOrders: [{ status: 'PLACED', direction: 'SELL' }],
        ledgerCheck: SHORT, accountCashCheck: null, accountHoldingsCheck: null,
        warnings: [w('LEDGER_SHORTFALL'), w('BUY_UNPLACED')],
      },
    }

    renderCard(<StrategyCard accountId="account-1" strategy={strategy} />)

    expect(screen.getByTestId('strategy-order-border-accent')).toHaveAttribute('style', expect.stringContaining('border-color: var(--status-error);'))
  })

  it('marks borders yellow when sell placed, buy unplaced, but ledger is sufficient', () => {
    previewState = {
      ...previewState,
      data: {
        ...previewState.data,
        orders: [
          { direction: 'BUY', price: 1200, quantity: 1 },
          { direction: 'SELL', price: 1300, quantity: 1 },
        ],
        todayOrders: [{ status: 'PLACED', direction: 'SELL' }],
        ledgerCheck: OK,
        warnings: [w('BUY_UNPLACED')],
      },
    }

    renderCard(<StrategyCard accountId="account-1" strategy={strategy} />)

    const borderAccent = screen.getByTestId('strategy-order-border-accent')
    expect(borderAccent).not.toHaveAttribute('style', expect.stringContaining('border-color: var(--status-ok);'))
    expect(borderAccent).toHaveAttribute('style', expect.stringContaining('border-color: var(--warn);'))
  })

  it('marks borders yellow (not green) when sell is unplaced', () => {
    previewState = {
      ...previewState,
      data: {
        ...previewState.data,
        orders: [
          { direction: 'BUY', price: 155, quantity: 21 },
          { direction: 'SELL', price: 160, quantity: 9 },
        ],
        todayOrders: [{ status: 'PLACED', direction: 'BUY' }],
        warnings: [w('SELL_UNPLACED')],
      },
    }

    renderCard(<StrategyCard accountId="account-1" strategy={strategy} />)

    const borderAccent = screen.getByTestId('strategy-order-border-accent')
    expect(borderAccent).not.toHaveAttribute('style', expect.stringContaining('border-color: var(--status-ok);'))
    expect(borderAccent).toHaveAttribute('style', expect.stringContaining('border-color: var(--warn);'))
  })

  it('labels an unplaced direction with the server meta label', () => {
    previewState = {
      ...previewState,
      data: {
        ...previewState.data,
        orders: [
          { direction: 'BUY', price: 1200, quantity: 1 },
          { direction: 'SELL', price: 1300, quantity: 1 },
        ],
        todayOrders: [{ status: 'PLACED', direction: 'SELL' }],
        ledgerCheck: OK,
        warnings: [w('BUY_UNPLACED')],
      },
    }

    renderCard(<StrategyCard accountId="account-1" strategy={strategy} />)

    expect(screen.getAllByText('매수 미접수')).toHaveLength(2)
  })

  it('picks the highest-priority warning (ledger over holdings) and ignores warnings from missing fields', () => {
    previewState = {
      ...previewState,
      data: { ...previewState.data, orders: [{ direction: 'BUY', price: 1, quantity: 1 }], todayOrders: [], warnings: [w('HOLDINGS_SHORTFALL'), w('LEDGER_SHORTFALL')] },
    }

    renderCard(<StrategyCard accountId="account-1" strategy={strategy} />)

    expect(screen.getAllByText('전략 매수 가능 금액 부족')).toHaveLength(2)
    expect(screen.queryByText('보유 수량 부족')).not.toBeInTheDocument()
  })

  it('shows no border or badge when there are no warnings and nothing was placed (older responses without warnings behave the same)', () => {
    previewState = {
      ...previewState,
      data: { ...previewState.data, orders: [{ direction: 'BUY', price: 1, quantity: 1 }], todayOrders: [], ledgerCheck: SHORT, warnings: undefined as unknown as OrderWarning[] },
    }

    renderCard(<StrategyCard accountId="account-1" strategy={strategy} />)

    expect(screen.queryByTestId('strategy-order-border-accent')).not.toBeInTheDocument()
  })

  it('shows the reverse mode badge on mobile as well as PC', () => {
    renderCard(<StrategyCard accountId="account-1" strategy={{ ...strategy, isReverseMode: true }} />)

    expect(screen.getByTestId('strategy-card-mobile-top-row')).toHaveTextContent('리버스모드')
    expect(screen.getAllByText('리버스모드')).toHaveLength(2)
  })
})

describe('StrategyCard start seed label', () => {
  it('does not show the initial deposit on mobile or PC', () => {
    renderCard(<StrategyCard accountId="account-1" strategy={strategy} />)

    expect(screen.queryByText('시작 예수금')).not.toBeInTheDocument()
    expect(screen.queryByText('$2,103.00')).not.toBeInTheDocument()
  })
})

describe('StrategyCard scheduled start badge', () => {
  beforeEach(() => {
    previewState = {
      data: {
        orders: [],
        todayOrders: [],
        otherStrategiesPlannedBuyUsd: 0,
        ledgerCheck: null,
        accountCashCheck: null,
        accountHoldingsCheck: null,
        warnings: [],
      },
    }
  })

  it('shows the "시작예정" badge when startDate is in the future', () => {
    const futureDate = addDaysToKstDate(7)
    renderCard(<StrategyCard accountId="account-1" strategy={{ ...strategy, startDate: futureDate }} />)

    expect(screen.getAllByText(/시작예정$/)[0]).toBeInTheDocument()
  })

  it('hides the badge when startDate is today', () => {
    renderCard(<StrategyCard accountId="account-1" strategy={{ ...strategy, startDate: todayKst() }} />)

    expect(screen.queryByText(/시작예정$/)).not.toBeInTheDocument()
  })

  it('hides the badge when startDate is in the past', () => {
    const pastDate = addDaysToKstDate(-7)
    renderCard(<StrategyCard accountId="account-1" strategy={{ ...strategy, startDate: pastDate }} />)

    expect(screen.queryByText(/시작예정$/)).not.toBeInTheDocument()
  })

  it('hides the badge when startDate is absent', () => {
    renderCard(<StrategyCard accountId="account-1" strategy={strategy} />)

    expect(screen.queryByText(/시작예정$/)).not.toBeInTheDocument()
  })
})

describe('StrategyCard status', () => {
  beforeEach(() => {
    previewState = {
      data: {
        orders: [],
        todayOrders: [],
        otherStrategiesPlannedBuyUsd: 0,
        ledgerCheck: null,
        accountCashCheck: null,
        accountHoldingsCheck: null,
        warnings: [],
      },
    }
  })

  it('does not highlight an active strategy with a strip or status badge', () => {
    renderCard(<StrategyCard accountId="account-1" strategy={strategy} />)

    expect(screen.queryByTestId('strategy-status-strip')).not.toBeInTheDocument()
    expect(screen.queryByText('운영중')).not.toBeInTheDocument()
  })

  it('hides the order border for a paused strategy even when the preview reports a deficit', () => {
    previewState = {
      data: {
        orders: [{ direction: 'BUY', price: 0, quantity: 1 }],
        todayOrders: [],
        otherStrategiesPlannedBuyUsd: 0,
        ledgerCheck: SHORT, accountCashCheck: null, accountHoldingsCheck: null,
        warnings: [w('LEDGER_SHORTFALL')],
      },
    }
    renderCard(<StrategyCard accountId="account-1" strategy={{ ...strategy, status: 'PAUSED' }} />)

    expect(screen.queryByTestId('strategy-order-border-accent')).not.toBeInTheDocument()
  })

  it('marks a paused strategy with a muted strip and a localized badge', () => {
    renderCard(<StrategyCard accountId="account-1" strategy={{ ...strategy, status: 'PAUSED' }} />)

    expect(screen.getByTestId('strategy-status-strip')).toHaveAttribute('style', expect.stringContaining('background: var(--muted-foreground);'))
    expect(screen.getAllByText('일시중지').length).toBeGreaterThan(0)
  })
})

describe('StrategyCard DCA', () => {
  const dcaStrategy = buildStrategy({
    id: 'd1', type: 'DCA', ticker: 'UPRO',
    dca: {
      rules: [dcaRule({ lastExecution: { kstTradeDate: '2026-09-30', status: 'SKIPPED', skipReason: 'CONDITION_NOT_MET' } })],
      currentHoldings: null, avgPrice: null,
    },
  })

  // DCA 카드는 미리보기를 요청하지 않는다 — 등록하지 않은 요청은 mockApi가 실패시킨다
  let api: ReturnType<typeof mockApi>
  beforeEach(() => { api = mockApi({}) })

  it('일시중지된 DCA 카드는 회색 스트립과 상태 배지를 보여준다', () => {
    renderApp(<StrategyCard accountId="a1" strategy={{ ...dcaStrategy, status: 'PAUSED' }} />)
    expect(screen.getByTestId('strategy-status-strip')).toHaveAttribute('style', expect.stringContaining('background: var(--muted-foreground);'))
    expect(screen.getAllByText('일시중지')).toHaveLength(2) // 모바일·PC 배지 행
  })

  it('DCA 카드는 단건 미리보기를 호출하지 않는다', () => {
    renderApp(<StrategyCard accountId="a1" strategy={dcaStrategy} />)
    expect(api.requests).toHaveLength(0)
  })

  it('dca 요약이 없는 DCA 전략도 미리보기 없이 카드 셸을 렌더한다', () => {
    renderApp(<StrategyCard accountId="a1" strategy={{ ...dcaStrategy, dca: undefined }} />)
    expect(screen.getAllByText('DCA')).toHaveLength(2)
    expect(screen.getAllByText('UPRO')).toHaveLength(2)
    expect(api.requests).toHaveLength(0)
  })

  it('DCA 카드는 방향별 규칙 개수·다음 판정·최근 결과를 보여준다', () => {
    renderApp(<StrategyCard accountId="a1" strategy={dcaStrategy} />)
    expect(screen.getAllByText('매수 1')).toHaveLength(2)
    expect(screen.getByText('다음 판정')).toBeInTheDocument()
    expect(screen.getByText(fmtDate('2026-10-31'))).toBeInTheDocument()
    expect(screen.getAllByText('최근 건너뜀 · 조건 미충족')).toHaveLength(2)
  })
})
