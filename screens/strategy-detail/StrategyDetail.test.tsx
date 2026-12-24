import { cloneElement, type ReactElement } from 'react'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import type { Strategy } from '@domains/strategy/model/types'
import { vrSummary } from '@domains/strategy/model/fixtures'
import type { NextOrderPreview } from '@domains/strategy/order/model/types'
import { orderPreview } from '@domains/strategy/order/model/fixtures'
import { strategyTypeMeta } from '@domains/meta/__fixtures__/testMeta'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { apiError, mockApi, type ApiHandlers } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { StrategyDetail } from './StrategyDetail'

const mockPush = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}))

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}))

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }: React.ComponentProps<'button'>) => <button {...props}>{children}</button>,
}))

vi.mock('@/components/ui/button-variants', () => ({
  buttonVariants: () => '',
}))

// 내용은 늘 그리고(data-open으로 열림 표시), 열림 상태만 트리거·닫기로 흉내 낸다 — ConfirmDialog 확인 버튼은 열려 있을 때만 눌린다
vi.mock('@/components/ui/alert-dialog', async () => {
  const { createContext, useContext } = await import('react')
  const Ctx = createContext<{ open: boolean; onOpenChange: (open: boolean) => void }>({ open: false, onOpenChange: () => {} })
  return {
    AlertDialog: ({ children, open, onOpenChange }: { children: React.ReactNode; open: boolean; onOpenChange: (open: boolean) => void }) => <Ctx.Provider value={{ open, onOpenChange }}>{children}</Ctx.Provider>,
    AlertDialogTrigger: function Trigger({ children, render, ...props }: React.ComponentProps<'button'> & { render?: React.ReactElement<React.ComponentProps<'button'>> }) {
      const { onOpenChange } = useContext(Ctx)
      if (!render) return <button {...props}>{children}</button>
      return cloneElement(render, {
        ...props,
        onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
          render.props.onClick?.(e)
          if (render.props['aria-disabled'] !== true) onOpenChange(true)
        },
      })
    },
    AlertDialogContent: function Content({ children }: { children: React.ReactNode }) {
      const { open } = useContext(Ctx)
      return <div role="alertdialog" data-open={open}>{children}</div>
    },
    AlertDialogHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    AlertDialogTitle: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    AlertDialogDescription: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    AlertDialogFooter: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    AlertDialogCancel: function Cancel({ children, ...props }: React.ComponentProps<'button'>) {
      const { onOpenChange } = useContext(Ctx)
      return <button {...props} onClick={() => onOpenChange(false)}>{children}</button>
    },
    AlertDialogAction: ({ children, ...props }: React.ComponentProps<'button'>) => <button {...props}>{children}</button>,
  }
})

// 다이얼로그 내용이 늘 그려지므로 같은 이름의 버튼이 둘 생긴다 — 트리거는 다이얼로그 밖의 버튼이다
function triggerButton(name: string) {
  const found = screen.getAllByRole('button', { name }).find((b) => !b.closest('[role="alertdialog"]'))
  if (!found) throw new Error(`트리거 없음: ${name}`)
  return found
}

function openDialog() {
  return screen.getAllByRole('alertdialog').find((d) => d.dataset.open === 'true')
}

vi.mock('@shared/ui/kpi-card/KpiCard', () => ({
  KPI_TILE_VALUE_CLASS: '',
  KpiCard: ({ label, value, sub }: { label: string; value?: React.ReactNode; sub?: React.ReactNode }) => (
    <div>
      {label}
      {value}
      {sub}
    </div>
  ),
}))

vi.mock('@domains/strategy/cycle-history/StrategyTradesTab', () => ({
  StrategyTradesTab: () => <div>strategy-trades-tab</div>,
}))

vi.mock('./OrderRows', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./OrderRows')>()),
  OrderRows: ({ orders }: { orders: Array<{ ticker: string; direction: string }> }) => (
    <div data-testid="order-rows">{orders.map((o) => `${o.direction}-${o.ticker}`).join(',')}</div>
  ),
}))

vi.mock('./StrategyOrderHistory', () => ({
  StrategyOrderHistory: () => <div>strategy-order-history</div>,
}))

const DEFAULT_PREVIEW: Partial<NextOrderPreview> = orderPreview({ skipReason: 'NO_CYCLE_HISTORY' })
let previewData: Partial<NextOrderPreview> | undefined = DEFAULT_PREVIEW

// 이 테스트가 보는 미리보기 응답을 정한다(렌더 때 단건 미리보기 캐시에 심는다)
function seedPreview({ data }: { data?: Partial<NextOrderPreview> }) {
  previewData = data
}

afterEach(() => { previewData = DEFAULT_PREVIEW })

// 분할 수를 쓰는 전략 타입(INFINITE)만 divisionCounts가 있다
const DETAIL_META = { strategyTypes: [strategyTypeMeta({ code: 'INFINITE', divisionCounts: [20, 30, 40] })] }
const SESSION = 'GET /api/market/session' as const
const HOLIDAYS = 'GET /api/market/holidays' as const
const never = () => new Promise<never>(() => {}) // 응답을 주지 않아 조회 중으로 남긴다

// 미리보기는 신선한 캐시로 심어 네트워크를 타지 않는다(previewData가 없으면 비워 둬 mockApi 응답을 받는다).
// 기본 응답: 보유 그리드 시세 없음, 서버 거래일(장 열림), 이달 휴장일 없음. 미리보기 GET은 mutation 뒤 재조회용이다.
// 렌더 뒤 조회가 끝날 때까지 기다린다 — pending은 일부러 응답을 주지 않은 조회 수
async function renderDetail(ui: ReactElement<{ strategy: Strategy }>, { api = {}, queryClient = createQueryClient(), pending = 0 }: { api?: ApiHandlers; queryClient?: QueryClient; pending?: number } = {}) {
  if (previewData) {
    const { queryKey } = $api.queryOptions('get', '/api/trading-cycles/{id}/preview', { params: { path: { id: ui.props.strategy.id } } })
    queryClient.setQueryData(queryKey, previewData)
  }
  const { requests } = mockApi({
    'GET /api/trading-cycles/{id}/preview': orderPreview({ skipReason: 'NO_CYCLE_HISTORY' }),
    'GET /api/accounts/{accountId}/prices': { prices: [] },
    [SESSION]: { tradeDateKst: '2026-07-21', tradingDay: true },
    [HOLIDAYS]: { items: [] },
    ...api,
  })
  const view = renderApp(ui, { queryClient, meta: DETAIL_META })
  await waitFor(() => expect(queryClient.isFetching()).toBe(pending))
  return { ...view, requests }
}

const baseStrategy: Strategy = {
  id: 'strategy-1',
  accountId: 'account-1',
  type: 'INFINITE',
  status: 'ACTIVE',
  ticker: 'TQQQ',
  cycleAutoStart: true, cycleReinvestPercent: 100,
  initialDeposit: 1200,
  divisionCount: 20,
  isReverseMode: false,
  cycleInProgress: true,
  allowedActions: [],
  blockedActions: [],
  currentRound: 0,
}

describe('StrategyDetail header card', () => {
  beforeEach(() => mockPush.mockClear())

  it('shows strategy type and next cycle in the header metadata cards', async () => {
    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />)

    expect(screen.queryByText('123-45')).not.toBeInTheDocument()
    expect(screen.getByTestId('strategy-meta-grid')).toHaveTextContent('전략타입')
    expect(screen.getByTestId('strategy-meta-grid')).toHaveTextContent('INFINITE')
    expect(screen.getByTestId('strategy-meta-grid')).toHaveTextContent('다음 사이클')
    expect(screen.getByTestId('strategy-meta-grid')).toHaveTextContent('재투자 100%')
    expect(screen.getByTestId('strategy-summary-grid')).toHaveTextContent('분할')
    expect(screen.getByTestId('strategy-summary-grid')).toHaveTextContent('20분할')
    expect(screen.queryByText('ACTIVE')).not.toBeInTheDocument()
  })

  it('shows the "시작예정" badge when startDate is in the future', async () => {
    const future = new Date()
    future.setDate(future.getDate() + 7)
    const futureDate = future.toISOString().slice(0, 10)

    await renderDetail(<StrategyDetail accountId="account-1" strategy={{ ...baseStrategy, startDate: futureDate }} />)

    expect(screen.getByTestId('strategy-status-group')).toHaveTextContent('시작예정')
  })

  it('hides the "시작예정" badge when startDate is today or absent', async () => {
    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />)

    expect(screen.getByTestId('strategy-status-group')).not.toHaveTextContent('시작예정')
  })

  it('shows the localized paused badge and keeps reverse mode as a badge near status', async () => {
    await renderDetail(<StrategyDetail accountId="account-1" strategy={{ ...baseStrategy, status: 'PAUSED', isReverseMode: true }} />)

    expect(screen.getByTestId('strategy-status-group')).toHaveTextContent('일시중지')
    expect(screen.queryByText('PAUSED')).not.toBeInTheDocument()
    expect(screen.getByTestId('strategy-status-group')).toHaveTextContent('리버스모드')
    expect(screen.getByText('리버스모드')).toBeInTheDocument()
  })

  it('switches to the synchronized paused status and resume action from its query-owned parent', async () => {
    const paused = { ...baseStrategy, status: 'PAUSED' }
    const { rerender, requests } = await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />, {
      api: { 'PATCH /api/trading-cycles/{id}/pause': undefined, 'PATCH /api/trading-cycles/{id}/resume': undefined },
    })

    fireEvent.click(triggerButton('일시중지'))
    const pauseDialog = openDialog()!
    expect(pauseDialog).toHaveTextContent('오늘 접수된 미체결 주문을 취소합니다')
    fireEvent.click(within(pauseDialog).getByRole('button', { name: '일시중지' }))
    await waitFor(() => expect(requests.find((r) => r.method === 'PATCH')?.path).toBe('/api/trading-cycles/strategy-1/pause'))
    await waitFor(() => expect(openDialog()).toBeUndefined())
    rerender(<StrategyDetail accountId="account-1" strategy={paused} />)

    expect(screen.getByTestId('strategy-status-group')).toHaveTextContent('일시중지')
    fireEvent.click(triggerButton('재개'))
    fireEvent.click(within(openDialog()!).getByRole('button', { name: '재개' }))
    await waitFor(() => expect(requests.filter((r) => r.method === 'PATCH').at(-1)?.path).toBe('/api/trading-cycles/strategy-1/resume'))
  })

  it('일시중지는 확인 전에 요청하지 않고, 닫기를 누르면 요청 없이 닫힌다', async () => {
    const { requests } = await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />, {
      api: { 'PATCH /api/trading-cycles/{id}/pause': undefined },
    })

    // 열기 전에는 확인 버튼이 잠겨 있다
    const confirm = screen.getAllByRole('button', { name: '일시중지' }).find((b) => b.closest('[role="alertdialog"]'))
    expect(confirm).toBeDisabled()
    fireEvent.click(triggerButton('일시중지'))
    const dialog = openDialog()!
    expect(requests.some((r) => r.method === 'PATCH')).toBe(false)
    fireEvent.click(within(dialog).getByRole('button', { name: '닫기' }))
    expect(openDialog()).toBeUndefined()
    expect(requests.some((r) => r.method === 'PATCH')).toBe(false)
  })

  describe('주문이 없는 사유 안내 위치', () => {
    it('일시중지 + 사이클 종료 사유는 다음 주문 카드에만 보이고 전략 정보에는 없다', async () => {
      seedPreview({
        data: { todayOrders: [], position: null, orders: [], skipReason: 'CYCLE_ENDED', otherStrategiesPlannedBuyUsd: 0, ledgerCheck: null } as Partial<NextOrderPreview>,
      })
      await renderDetail(<StrategyDetail accountId="account-1" strategy={{ ...baseStrategy, status: 'PAUSED' }} />)

      expect(screen.getAllByText(/사이클이 종료되었습니다/)).toHaveLength(1)
      expect(screen.getByText(/재개하면 새 사이클이 시작됩니다/)).toBeInTheDocument()
      expect(screen.queryByText(/일시중지 후 재개/)).not.toBeInTheDocument()
      expect(screen.queryByText(/다음 주문 시점부터 매매합니다/)).not.toBeInTheDocument()
    })

    it('미리보기 오류 문구는 화면에 한 번만 나온다', async () => {
      previewData = undefined
      await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />, { api: { 'GET /api/trading-cycles/{id}/preview': apiError(500) } })

      expect(await screen.findAllByText('주문 미리보기를 불러오는 중 오류가 발생했습니다.')).toHaveLength(1)
    })
  })

  it('shows an alternate operating mode label when the strategy type has no division count', async () => {
    await renderDetail(<StrategyDetail accountId="account-1" strategy={{ ...baseStrategy, type: 'PRIVACY', divisionCount: undefined }} />)

    expect(screen.getByTestId('strategy-summary-grid')).toHaveTextContent('운용 방식')
    expect(screen.getByTestId('strategy-summary-grid')).toHaveTextContent('매매표')
    expect(screen.getByTestId('strategy-summary-grid')).not.toHaveTextContent('분할')
  })

  it('보유 수량이 없으면 기본 선택이 기록 남기고 종료이고 확인 시 보관 요청 뒤 계좌 화면으로 이동한다', async () => {
    const { requests } = await renderDetail(<StrategyDetail accountId="account-1" strategy={{ ...baseStrategy, currentHoldings: 0 }} />, {
      api: { 'PATCH /api/trading-cycles/{id}/archive': undefined },
    })

    expect(screen.getByRole('radio', { name: /^기록 남기고 종료/ })).toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: '종료' })) // 모킹된 다이얼로그는 항상 열려 있다
    await waitFor(() => expect(requests.find((r) => r.method === 'PATCH')?.path).toBe('/api/trading-cycles/strategy-1/archive'))
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/accounts/account-1'))
  })

  it('삭제를 고르고 확인하면 삭제 요청 뒤 계좌 화면으로 이동한다', async () => {
    const { requests } = await renderDetail(<StrategyDetail accountId="account-1" strategy={{ ...baseStrategy, currentHoldings: 0 }} />, {
      api: { 'DELETE /api/trading-cycles/{id}': undefined },
    })

    fireEvent.click(screen.getByRole('radio', { name: /^삭제/ }))
    fireEvent.click(screen.getByRole('button', { name: '삭제' }))
    await waitFor(() => expect(requests.find((r) => r.method === 'DELETE')?.path).toBe('/api/trading-cycles/strategy-1'))
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/accounts/account-1'))
  })

  it('보유 수량이 있으면 종료 선택지를 막고 삭제가 선택된다', async () => {
    await renderDetail(<StrategyDetail accountId="account-1" strategy={{ ...baseStrategy, currentHoldings: 5 }} />)

    expect(screen.getByText('보유 수량이 남아 있으면 기록을 남기고 종료할 수 없습니다.')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /^기록 남기고 종료/ })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('radio', { name: /^삭제/ })).toBeChecked()
  })

  it('shows recurring withdrawal mode in the operating-mode card without duplicating the strategy type', async () => {
    await renderDetail(<StrategyDetail
      accountId="account-1"
      strategy={{
        ...baseStrategy,
        type: 'VR',
        ticker: 'TQQQ',
        divisionCount: undefined,
        initialDeposit: 2000,
        vr: {
          value: 3000,
          bandWidth: 15,
          intervalWeeks: 4,
          recurringAmount: -100,
          currentPool: 2000,
          poolLimit: 500,
          poolLimitRate: 0.5,
          gradient: 20,
          initialGradient: 20,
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

    expect(screen.getByTestId('strategy-meta-grid')).toHaveTextContent('전략타입')
    expect(screen.getByTestId('strategy-meta-grid')).toHaveTextContent('VR')
    expect(screen.getByTestId('strategy-meta-grid')).toHaveTextContent('운용 방식')
    expect(screen.getByTestId('strategy-meta-grid')).toHaveTextContent('인출식($100.00)')
    expect(screen.getByTestId('strategy-meta-grid')).not.toHaveTextContent('다음 사이클')
    expect(screen.queryByTestId('strategy-summary-grid')).not.toBeInTheDocument()

    const vrGrid = screen.getByTestId('strategy-vr-grid')
    expect(vrGrid).toHaveTextContent('밴드 폭')
    expect(vrGrid).toHaveTextContent('15%')
    expect(vrGrid).toHaveTextContent('주기')
    expect(vrGrid).toHaveTextContent('4주')
    expect(vrGrid).toHaveTextContent('시작일')
    expect(vrGrid).toHaveTextContent('다음 사이클 시작')
    expect(vrGrid).toHaveTextContent('미설정')
    expect(vrGrid).toHaveTextContent('G값')
    expect(vrGrid).toHaveTextContent('V값')
    expect(vrGrid).toHaveTextContent('$3,000.00')
    expect(vrGrid).toHaveTextContent('Pool')
    expect(vrGrid).toHaveTextContent('$2,000.00')
    expect(vrGrid).toHaveTextContent('Pool 한도')
    expect(vrGrid).toHaveTextContent('$500.00')
    expect(vrGrid).toHaveTextContent('50%')
    expect(screen.queryByText('매매표')).not.toBeInTheDocument()
  })

  it('shows the VR start date and next rollover date when startDate is set', async () => {
    await renderDetail(<StrategyDetail
      accountId="account-1"
      strategy={{
        ...baseStrategy,
        type: 'VR',
        ticker: 'TQQQ',
        divisionCount: undefined,
        initialDeposit: 2000,
        startDate: '2026-08-01',
        vr: {
          value: 3000,
          bandWidth: 15,
          intervalWeeks: 4,
          nextRolloverDate: '2026-08-29',
          recurringAmount: -100,
          poolLimit: 500,
          poolLimitRate: 0.5,
          gradient: 20,
          initialGradient: 20,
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

    const vrGrid = screen.getByTestId('strategy-vr-grid')
    expect(vrGrid).toHaveTextContent('시작일')
    expect(vrGrid).toHaveTextContent('2026. 8. 1.')
    expect(vrGrid).toHaveTextContent('다음 사이클 시작')
    expect(vrGrid).toHaveTextContent('2026. 8. 29.')
  })

  it('shows a dash for the next rollover when the server gives none but startDate is set', async () => {
    await renderDetail(<StrategyDetail
      accountId="account-1"
      strategy={{ ...baseStrategy, type: 'VR', ticker: 'TQQQ', divisionCount: undefined, initialDeposit: 2000, startDate: '2026-08-01', vr: vrSummary() }}
    />)

    expect(screen.getByTestId('strategy-vr-grid')).toHaveTextContent(/다음 사이클 시작-/)
  })

  it('shows the saving mode amount when recurringAmount is positive', async () => {
    await renderDetail(<StrategyDetail
      accountId="account-1"
      strategy={{
        ...baseStrategy,
        type: 'VR',
        ticker: 'TQQQ',
        divisionCount: undefined,
        initialDeposit: 2000,
        vr: {
          value: 3000,
          bandWidth: 15,
          intervalWeeks: 4,
          recurringAmount: 200,
          poolLimit: 1500,
          poolLimitRate: 0.75,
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

    expect(screen.getByTestId('strategy-meta-grid')).toHaveTextContent('적립식($200.00)')
  })

  it('shows the hold mode label when recurringAmount is zero', async () => {
    await renderDetail(<StrategyDetail
      accountId="account-1"
      strategy={{
        ...baseStrategy,
        type: 'VR',
        ticker: 'TQQQ',
        divisionCount: undefined,
        initialDeposit: 2000,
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

    expect(screen.getByTestId('strategy-meta-grid')).toHaveTextContent('거치식')
  })
})

describe('StrategyDetail server trading day (KST 토요일 새벽 = 미국 금요일 장 중)', () => {
  const previewWithOrder = {
    data: {
      todayOrders: [],
      position: null,
      orders: [{ ticker: 'TQQQ', timing: 'AT_OPEN', orderType: 'LOC', direction: 'BUY', quantity: 1, price: 20 } as const],
      skipReason: null,
      otherStrategiesPlannedBuyUsd: 0,
      ledgerCheck: null,
      warnings: [],
    },
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] }) // 조회 응답은 실제 타이머로 흐르게 날짜만 고정
    vi.setSystemTime(new Date('2026-11-07T00:50:00+09:00')) // KST 토요일
    vi.mocked(toast.info).mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('KST 주말이어도 서버가 거래일이라 하면 휴장 배너를 띄우지 않는다', async () => {
    seedPreview(previewWithOrder)

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />, { api: { [SESSION]: { tradeDateKst: '2026-11-07', tradingDay: true } } })

    expect(screen.queryByText('오늘은 휴장일입니다')).not.toBeInTheDocument()
  })

  it('서버가 거래일이 아니라고 하면 휴장 배너를 띄운다', async () => {
    seedPreview(previewWithOrder)

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />, { api: { [SESSION]: { tradeDateKst: '2026-11-07', tradingDay: false } } })

    expect(screen.getByText('오늘은 휴장일입니다')).toBeInTheDocument()
  })

  it('서버 거래일이 null이면 KST 날짜 판정으로 폴백한다', async () => {
    seedPreview(previewWithOrder)
    // 구버전 서버 응답 — 스펙(tradeDateKst: string) 밖의 null이라 원문 JSON으로 준다
    const legacySession = JSON.parse('{"tradeDateKst":null,"tradingDay":false}')

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />, { api: { [SESSION]: legacySession } })

    expect(screen.getByText('오늘은 휴장일입니다')).toBeInTheDocument()
  })
})

describe('StrategyDetail market-holiday failure', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] }) // 조회 응답은 실제 타이머로 흐르게 날짜만 고정
    vi.setSystemTime(new Date('2026-07-21T10:00:00+09:00'))
    vi.mocked(toast.info).mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // 서버 거래일을 못 받아 KST 날짜(평일) + 월간 휴장일 조회로 판정하는 경로
  const NO_SESSION = { [SESSION]: apiError(500) }

  it('does not classify an unknown weekday market status as a confirmed trading day', async () => {
    seedPreview({
      data: {
        todayOrders: [],
        position: null,
        orders: [{ ticker: 'TQQQ', timing: 'AT_OPEN', orderType: 'LOC', direction: 'BUY', quantity: 1, price: 20 }],
        skipReason: null,
        otherStrategiesPlannedBuyUsd: 0,
        ledgerCheck: null,
        warnings: [],
      },
    })

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />, { api: { ...NO_SESSION, [HOLIDAYS]: apiError(500) } })

    expect(screen.getByText('미국 증시 휴장 여부를 확인하지 못했습니다')).toBeInTheDocument()
  })

  it('shows the loading reason while weekday holiday status is still loading', async () => {
    seedPreview({
      data: {
        todayOrders: [],
        position: null,
        orders: [{ ticker: 'TQQQ', timing: 'AT_OPEN', orderType: 'LOC', direction: 'BUY', quantity: 1, price: 20 }],
        skipReason: null,
        otherStrategiesPlannedBuyUsd: 0,
        ledgerCheck: null,
        warnings: [],
      },
    })

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />, { api: { ...NO_SESSION, [HOLIDAYS]: never }, pending: 1 })

    expect(screen.getByText('미국 증시 휴장 여부를 확인하는 중입니다')).toBeInTheDocument()
  })

  it('keeps the loading reason when a refetch retains today as a cached holiday', async () => {
    seedPreview({
      data: {
        todayOrders: [],
        position: null,
        orders: [{ ticker: 'TQQQ', timing: 'AT_OPEN', orderType: 'LOC', direction: 'BUY', quantity: 1, price: 20 }],
        skipReason: null,
        otherStrategiesPlannedBuyUsd: 0,
        ledgerCheck: null,
        warnings: [],
      },
    })

    // 오늘이 휴장일로 캐시돼 있지만 오래돼 다시 받는 중이다
    const queryClient = createQueryClient()
    const { queryKey } = $api.queryOptions('get', '/api/market/holidays', { params: { query: { year: 2026, month: 7 } } })
    queryClient.setQueryData(queryKey, { items: ['2026-07-21'] }, { updatedAt: 0 })
    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />, { api: { ...NO_SESSION, [HOLIDAYS]: never }, queryClient, pending: 1 })

    expect(screen.getByText('미국 증시 휴장 여부를 확인하는 중입니다')).toBeInTheDocument()
  })
})

describe('StrategyDetail unplaced order banner', () => {
  it('lists an AT_CLOSE buy as pending (not unplaced) while only the AT_OPEN sell is pre-placed', async () => {
    seedPreview({
      data: {
        todayOrders: [
          { id: 'o1', ticker: 'TQQQ', direction: 'SELL', orderType: 'LIMIT', timing: 'AT_OPEN', quantity: 1, price: 25, status: 'PLACED' },
        ],
        position: null,
        orders: [
          { ticker: 'TQQQ', orderType: 'LOC', timing: 'AT_CLOSE', direction: 'BUY', quantity: 5, price: 20 },
          { ticker: 'TQQQ', orderType: 'LIMIT', timing: 'AT_OPEN', direction: 'SELL', quantity: 1, price: 25 },
        ],
        skipReason: null,
        otherStrategiesPlannedBuyUsd: 0,
        ledgerCheck: null,
        warnings: [],
      },
    })

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />)

    expect(screen.queryByText(/미접수/)).not.toBeInTheDocument()
    expect(screen.getByText('장마감 30분 전 접수 예정')).toBeInTheDocument()
    const orderTables = screen.getAllByTestId('order-rows')
    expect(orderTables).toHaveLength(2)
    expect(orderTables[0]).toHaveTextContent('SELL-TQQQ')
    expect(orderTables[1]).toHaveTextContent('BUY-TQQQ')
  })

  it('shows a buy-unplaced banner when today plan has BUY but no BUY was placed', async () => {
    seedPreview({
      data: {
        todayOrders: [
          { id: 'o1', ticker: 'TQQQ', timing: 'AT_OPEN', direction: 'SELL', orderType: 'LIMIT', quantity: 1, price: 25, status: 'PLACED' },
        ],
        position: null,
        orders: [
          { ticker: 'TQQQ', timing: 'AT_OPEN', orderType: 'LOC', direction: 'BUY', quantity: 5, price: 20 },
          { ticker: 'TQQQ', timing: 'AT_OPEN', orderType: 'LIMIT', direction: 'SELL', quantity: 1, price: 25 },
        ],
        skipReason: null,
        otherStrategiesPlannedBuyUsd: 0,
        ledgerCheck: { remainingLedger: 100, requiredBuyUsd: 200, sufficient: false, trimmed: false },
        warnings: [
          { code: 'LEDGER_SHORTFALL', detail: '전략 원장 예수금 $100.00로는 매수 $200.00를 접수할 수 없습니다.' },
          { code: 'BUY_UNPLACED', detail: '접수 시점이 지난 매수 주문이 오늘 접수되지 않았습니다.' },
        ],
      },
    })

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />)

    expect(screen.getByText('전략 원장 예수금 부족으로 매수 미접수')).toBeInTheDocument()
    // 배너는 서버 문장 그대로
    expect(screen.getByText('전략 원장 예수금 $100.00로는 매수 $200.00를 접수할 수 없습니다.')).toBeInTheDocument()
    // 접수된 SELL 테이블 아래에 아직 마감 대기 중인 BUY 계획 주문 테이블도 별도로 렌더한다 —
    // 접수 테이블엔 SELL만, 미접수 테이블엔 BUY만 들어가는지 실제 필터 결과로 검증
    const orderTables = screen.getAllByTestId('order-rows')
    expect(orderTables).toHaveLength(2)
    expect(orderTables[0]).toHaveTextContent('SELL-TQQQ')
    expect(orderTables[1]).toHaveTextContent('BUY-TQQQ')
  })

  it('does not show a banner when every planned direction was placed', async () => {
    seedPreview({
      data: {
        todayOrders: [
          { id: 'o1', ticker: 'TQQQ', timing: 'AT_OPEN', direction: 'BUY', orderType: 'LOC', quantity: 5, price: 20, status: 'PLACED' },
          { id: 'o2', ticker: 'TQQQ', timing: 'AT_OPEN', direction: 'SELL', orderType: 'LIMIT', quantity: 1, price: 25, status: 'PLACED' },
        ],
        position: null,
        orders: [
          { ticker: 'TQQQ', timing: 'AT_OPEN', orderType: 'LOC', direction: 'BUY', quantity: 5, price: 20 },
          { ticker: 'TQQQ', timing: 'AT_OPEN', orderType: 'LIMIT', direction: 'SELL', quantity: 1, price: 25 },
        ],
        skipReason: null,
        otherStrategiesPlannedBuyUsd: 0,
        ledgerCheck: null,
        warnings: [],
      },
    })

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />)

    expect(screen.queryByText(/미접수/)).not.toBeInTheDocument()
  })

  it('does not show a banner in preview mode even if the plan has a BUY order', async () => {
    // 오늘 아무것도 접수되지 않은 상태(preview) — "아직 시도 안 함"과 "전량 거절"을 구분 못하므로 숨긴다
    seedPreview({
      data: {
        todayOrders: [],
        position: null,
        orders: [{ ticker: 'TQQQ', timing: 'AT_OPEN', orderType: 'LOC', direction: 'BUY', quantity: 5, price: 20 }],
        skipReason: null,
        otherStrategiesPlannedBuyUsd: 0,
        ledgerCheck: null,
        warnings: [],
      },
    })

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />)

    expect(screen.queryByText(/미접수/)).not.toBeInTheDocument()
  })
})

// 전체 취소는 증권사 주문을 바로 취소하므로 확인 다이얼로그를 거친다
async function confirmCancelAll() {
  fireEvent.click(screen.getByRole('button', { name: '전체 취소' }))
  fireEvent.click(await screen.findByRole('button', { name: '모두 취소' }))
}

describe('StrategyDetail cancel-all toast', () => {
  it('전체 취소는 방향별 건수를 확인받기 전에는 요청하지 않는다', async () => {
    const data = orderPreview({
      todayOrders: [
        { id: 'o1', ticker: 'TQQQ', timing: 'AT_OPEN', direction: 'BUY', orderType: 'LOC', quantity: 5, price: 20, status: 'PLACED' },
        { id: 'o2', ticker: 'TQQQ', timing: 'AT_OPEN', direction: 'BUY', orderType: 'LOC', quantity: 3, price: 19, status: 'PLACED' },
        { id: 'o3', ticker: 'TQQQ', timing: 'AT_OPEN', direction: 'SELL', orderType: 'LOC', quantity: 2, price: 25, status: 'PLACED' },
      ],
    })
    seedPreview({ data })

    const { requests } = await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />, {
      api: { 'GET /api/trading-cycles/{id}/preview': data },
    })
    fireEvent.click(screen.getByRole('button', { name: '전체 취소' }))

    expect(await screen.findByText(/매수 2건·매도 1건 주문을 취소합니다/)).toBeInTheDocument()
    fireEvent.click(within(openDialog()!).getByRole('button', { name: '닫기' }))
    // 닫으면 확인 버튼이 다시 잠긴다
    expect(screen.getByRole('button', { name: '모두 취소' })).toBeDisabled()
    expect(requests.some((r) => r.method === 'DELETE')).toBe(false)
  })

  it('전체 취소 성공 시 로컬 상태 없이도 성공 토스트를 보여준다', async () => {
    const data = orderPreview({ todayOrders: [{ id: 'o1', ticker: 'TQQQ', timing: 'AT_OPEN', direction: 'BUY', orderType: 'LOC', quantity: 5, price: 20, status: 'PLANNED' }] })
    seedPreview({ data })

    const { requests } = await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />, {
      api: {
        'GET /api/trading-cycles/{id}/preview': data, // 취소 뒤 미리보기를 다시 받는다
        'DELETE /api/trading-cycles/{id}/execute': { cancelledCount: 1, failedCount: 0, credentialFailedCount: 0 },
      },
    })
    await confirmCancelAll()

    await waitFor(() => expect(vi.mocked(toast.success)).toHaveBeenCalledWith('1건을 모두 취소했습니다'))
    expect(requests.find((r) => r.method === 'DELETE')?.path).toBe('/api/trading-cycles/strategy-1/execute')
  })

  it('전체 취소로 취소할 주문이 사라지면 포커스를 카드 제목으로 옮긴다', async () => {
    const data = orderPreview({ todayOrders: [{ id: 'o1', ticker: 'TQQQ', timing: 'AT_OPEN', direction: 'BUY', orderType: 'LOC', quantity: 5, price: 20, status: 'PLANNED' }] })
    seedPreview({ data })

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />, {
      api: {
        'GET /api/trading-cycles/{id}/preview': orderPreview({ todayOrders: [] }), // 다시 받은 미리보기엔 취소할 주문이 없다
        'DELETE /api/trading-cycles/{id}/execute': { cancelledCount: 1, failedCount: 0, credentialFailedCount: 0 },
      },
    })
    await confirmCancelAll()

    await waitFor(() => expect(screen.queryByRole('button', { name: '전체 취소' })).not.toBeInTheDocument())
    expect(screen.getByRole('heading', { name: '다음 주문' })).toHaveFocus()
  })

  it('증권사 키 만료로 취소 실패하면 키 재등록을 안내한다', async () => {
    const data = orderPreview({ todayOrders: [{ id: 'o1', ticker: 'TQQQ', timing: 'AT_OPEN', direction: 'BUY', orderType: 'LOC', quantity: 5, price: 20, status: 'PLACED' }] })
    seedPreview({ data })

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />, {
      api: {
        'GET /api/trading-cycles/{id}/preview': data, // 취소 뒤 미리보기를 다시 받는다
        'DELETE /api/trading-cycles/{id}/execute': { cancelledCount: 0, failedCount: 1, credentialFailedCount: 1 },
      },
    })
    await confirmCancelAll()

    await waitFor(() => expect(vi.mocked(toast.error)).toHaveBeenCalledWith(expect.stringContaining('계좌 키를 다시 등록하세요')))
  })

  it.each([[undefined, '증권사에서 직접 확인하세요'], ['TOSS', '토스증권에서 직접 확인하세요']])('broker=%s로 일반 취소 실패하면 "%s"로 안내한다', async (broker, text) => {
    const data = orderPreview({ todayOrders: [{ id: 'o1', ticker: 'TQQQ', timing: 'AT_OPEN', direction: 'BUY', orderType: 'LOC', quantity: 5, price: 20, status: 'PLACED' }] })
    seedPreview({ data })

    await renderDetail(<StrategyDetail accountId="account-1" broker={broker} strategy={baseStrategy} />, {
      api: {
        'GET /api/trading-cycles/{id}/preview': data, // 취소 뒤 미리보기를 다시 받는다
        'DELETE /api/trading-cycles/{id}/execute': { cancelledCount: 0, failedCount: 1, credentialFailedCount: 0 },
      },
    })
    await confirmCancelAll()

    await waitFor(() => expect(vi.mocked(toast.warning)).toHaveBeenCalledWith(expect.stringContaining(text)))
  })
})

describe('StrategyDetail ledger check', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] }) // 조회 응답은 실제 타이머로 흐르게 날짜만 고정
    vi.setSystemTime(new Date('2026-07-21T10:00:00+09:00')) // 화요일 — 휴장일 배지에 가려지지 않도록 평일 고정
    vi.mocked(toast.info).mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const BUY = { ticker: 'TQQQ', timing: 'AT_OPEN', orderType: 'LOC', direction: 'BUY', quantity: 5, price: 20 } as const
  const SELL = { ticker: 'TQQQ', timing: 'AT_OPEN', orderType: 'LIMIT', direction: 'SELL', quantity: 1, price: 25 } as const
  const PLACED_SELL = { id: 'o1', ticker: 'TQQQ', timing: 'AT_OPEN', direction: 'SELL', orderType: 'LIMIT', quantity: 1, price: 25, status: 'PLACED' } as const
  const SHORT = { remainingLedger: 50, requiredBuyUsd: 100, sufficient: false, trimmed: false }
  // 서버가 SHORT 점검값에서 만든 경고 — 문장은 서버 그대로
  const LEDGER_WARNING = { code: 'LEDGER_SHORTFALL', detail: '전략 원장 예수금 $50.00로는 매수 $100.00를 접수할 수 없습니다.' }
  const BUY_UNPLACED_WARNING = { code: 'BUY_UNPLACED', detail: '접수 시점이 지난 매수 주문이 오늘 접수되지 않았습니다.' }

  function mockPreview(overrides: Record<string, unknown>) {
    seedPreview({
      data: { todayOrders: [], position: null, orders: [BUY], skipReason: null, otherStrategiesPlannedBuyUsd: 0, ledgerCheck: null, warnings: [], ...overrides },
    })
  }

  it('preview 모드에서 원장 부족 배너에 남은 원장과 필요 금액을 보여준다', async () => {
    mockPreview({ ledgerCheck: SHORT, warnings: [LEDGER_WARNING] })

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />)

    expect(screen.getByText(LEDGER_WARNING.detail)).toBeInTheDocument()
  })

  it('warnings가 없는 구버전 응답이면 부족 배너 없이 그려진다', async () => {
    mockPreview({ ledgerCheck: SHORT, warnings: undefined })

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />)

    expect(screen.queryByText(/전략 원장 예수금/)).not.toBeInTheDocument()
  })

  it('원장이 충분하면 배너와 안내 문구를 보이지 않는다', async () => {
    mockPreview({ ledgerCheck: { remainingLedger: 500, requiredBuyUsd: 100, sufficient: true, trimmed: false } })

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />)

    expect(screen.queryByText(/전략 원장 예수금 부족/)).not.toBeInTheDocument()
    expect(screen.queryByText('전략 원장에 맞춰 매수 주문을 줄여 접수합니다.')).not.toBeInTheDocument()
  })

  it('trimmed이면 부족 배너 없이 정보성 안내 한 줄만 보여준다', async () => {
    mockPreview({ ledgerCheck: { remainingLedger: 80, requiredBuyUsd: 100, sufficient: true, trimmed: true } })

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />)

    expect(screen.getByText('전략 원장에 맞춰 매수 주문을 줄여 접수합니다.')).toBeInTheDocument()
    expect(screen.queryByText(/전략 원장 예수금 부족/)).not.toBeInTheDocument()
  })

  it('executed 모드에서 BUY가 원장 부족으로 미접수면 약속 문구 없이 배너와 사유를 보여준다', async () => {
    mockPreview({ todayOrders: [PLACED_SELL], orders: [BUY, SELL], ledgerCheck: SHORT, warnings: [LEDGER_WARNING, BUY_UNPLACED_WARNING] })

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />)

    expect(screen.getByText(LEDGER_WARNING.detail)).toBeInTheDocument()
    expect(screen.getByText('전략 원장 예수금 부족으로 매수 미접수')).toBeInTheDocument()
    expect(screen.queryByText('오늘 접수된 매수 주문이 없습니다')).not.toBeInTheDocument()
    // 접수된 SELL 테이블 아래에 미접수 BUY 계획 주문 테이블이 따로 렌더된다
    const orderTables = screen.getAllByTestId('order-rows')
    expect(orderTables).toHaveLength(2)
    expect(orderTables[0]).toHaveTextContent('SELL-TQQQ')
    expect(orderTables[1]).toHaveTextContent('BUY-TQQQ')
  })

  it('executed 모드에서 원장이 충분한 미접수 BUY는 접수된 매수가 없다고 안내한다', async () => {
    mockPreview({ todayOrders: [PLACED_SELL], orders: [BUY, SELL], ledgerCheck: { remainingLedger: 500, requiredBuyUsd: 100, sufficient: true, trimmed: false }, warnings: [BUY_UNPLACED_WARNING] })

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />)

    expect(screen.getByText('오늘 접수된 매수 주문이 없습니다')).toBeInTheDocument()
    expect(screen.queryByText(/전략 원장 예수금 부족/)).not.toBeInTheDocument()
  })

  it('executed 모드에서 미접수 SELL은 접수된 매도가 없다고 안내한다', async () => {
    mockPreview({ todayOrders: [{ ...PLACED_SELL, direction: 'BUY' }], orders: [BUY, SELL], warnings: [{ code: 'SELL_UNPLACED', detail: '접수 시점이 지난 매도 주문이 오늘 접수되지 않았습니다.' }] })

    await renderDetail(<StrategyDetail accountId="account-1" strategy={baseStrategy} />)

    expect(screen.getByText('오늘 접수된 매도 주문이 없습니다')).toBeInTheDocument()
  })

  describe('휴장 표시', () => {
    const SUBTITLE = '12/1(화) 거래일 예상 주문'
    const DEFAULT_SUBTITLE = '매 거래일 개장 시 자동실행'
    const BANNER = '오늘은 휴장일입니다'

    async function renderClosed(overrides: Record<string, unknown>, status = 'ACTIVE') {
      mockPreview({ tradeDate: '2026-12-01', marketClosedToday: true, ...overrides })
      await renderDetail(<StrategyDetail accountId="account-1" strategy={{ ...baseStrategy, status }} />, {
        api: { [SESSION]: { tradeDateKst: '2026-07-21', tradingDay: false } },
      })
    }

    it('휴장이면 배지·거래일 부제·점선 예상 주문을 보이고 휴장 배너는 겹치지 않는다', async () => {
      await renderClosed({ warnings: [LEDGER_WARNING], position: { currentRound: 3, unitAmount: 100, referencePrice: 24.1, targetPrice: 26 } })

      expect(screen.getByText('휴장')).toBeInTheDocument()
      expect(screen.getByText(SUBTITLE)).toBeInTheDocument()
      expect(screen.getByTestId('estimated-orders')).toHaveClass('border-dashed')
      expect(screen.getByTestId('estimated-orders')).toHaveTextContent('BUY-TQQQ')
      expect(screen.getByText(LEDGER_WARNING.detail)).toBeInTheDocument()
      expect(screen.queryByText(BANNER)).not.toBeInTheDocument()
      expect(screen.getByText(/3\.0회차/)).toBeInTheDocument()
    })

    it('거래일(false)이면 클라 판정이 휴장이어도 지금 모습 그대로다', async () => {
      await renderClosed({ marketClosedToday: false })

      expect(screen.queryByText('휴장')).not.toBeInTheDocument()
      expect(screen.queryByText(BANNER)).not.toBeInTheDocument()
      expect(screen.getByText(DEFAULT_SUBTITLE)).toBeInTheDocument()
      expect(screen.queryByTestId('estimated-orders')).not.toBeInTheDocument()
    })

    it('필드가 없는 구서버 응답이면 기존 휴장 배너만 보인다', async () => {
      await renderClosed({ marketClosedToday: undefined })

      expect(screen.getByText(BANNER)).toBeInTheDocument()
      expect(screen.queryByText('휴장')).not.toBeInTheDocument()
      expect(screen.getByText(DEFAULT_SUBTITLE)).toBeInTheDocument()
      expect(screen.queryByTestId('estimated-orders')).not.toBeInTheDocument()
    })

    it('NO_PRIVACY_BASE면 매매표 발행 안내를 보인다', async () => {
      await renderClosed({ orders: [], skipReason: 'NO_PRIVACY_BASE' })

      expect(screen.getByText(/거래일 P 매매표가 아직 없습니다/)).toHaveTextContent('거래일 전날 발행되면 예상 주문이 보입니다.')
      expect(screen.getByText('휴장')).toBeInTheDocument()
    })

    it('주문이 없고 사유도 없으면 기존 빈 상태 문구다', async () => {
      await renderClosed({ orders: [] })

      expect(screen.getByText('예정된 주문이 없습니다.')).toBeInTheDocument()
      expect(screen.queryByTestId('estimated-orders')).not.toBeInTheDocument()
    })

    it('개장일을 못 찾은 MARKET_CLOSED는 기존 문구이고 예상 주문 부제를 쓰지 않는다', async () => {
      await renderClosed({ orders: [], skipReason: 'MARKET_CLOSED' })

      expect(screen.getByText(/다음 거래일이 미국 증시 휴장일입니다/)).toBeInTheDocument()
      expect(screen.getByText(DEFAULT_SUBTITLE)).toBeInTheDocument()
      expect(screen.queryByText(SUBTITLE)).not.toBeInTheDocument()
    })

    it('일시중지 + PRIVACY_BASE_BLOCKED는 "오늘은"이라 하지 않는다', async () => {
      await renderClosed({ orders: [], skipReason: 'PRIVACY_BASE_BLOCKED' }, 'PAUSED')

      expect(screen.getByText('P 매매표 점검 이슈로 해당 거래일은 주문하지 않습니다.')).toBeInTheDocument()
    })

    it('사이클 종료는 거래일 예상 주문 부제를 쓰지 않는다', async () => {
      await renderClosed({ orders: [], skipReason: 'CYCLE_ENDED' })

      expect(screen.getByText(DEFAULT_SUBTITLE)).toBeInTheDocument()
      expect(screen.queryByText(SUBTITLE)).not.toBeInTheDocument()
    })

    it('일시중지면 주문을 숨기고 일시중지 부제를 쓴다', async () => {
      await renderClosed({}, 'PAUSED')

      expect(screen.getByText('휴장')).toBeInTheDocument()
      expect(screen.getByText('일시중지 중, 자동실행 되지 않음')).toBeInTheDocument()
      expect(screen.queryByText(SUBTITLE)).not.toBeInTheDocument()
      expect(screen.queryByTestId('order-rows')).not.toBeInTheDocument()
    })
  })
})
