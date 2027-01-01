import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '@testing/renderApp'
import { apiError, mockApi, type ApiHandlers } from '@testing/mockApi'
import { strategyTypeMeta, testMeta } from '@domains/meta/__fixtures__/testMeta'
import { usLastSettledDate } from '@shared/lib/date-range'
import { fmtDate } from '@shared/lib/format/date'
import { BacktestForm } from './BacktestForm'
import { useBacktestForm } from './model/useBacktestForm'

// testMeta.strategyTypes는 비어 있어 전략 유형·종목만 이 테스트가 채운다
const META = {
  strategyTypes: [
    strategyTypeMeta({
      code: 'INFINITE', label: '무한매수법', availableTickers: ['TQQQ', 'SOXL'], divisionCounts: [20, 30, 40],
      fields: { ticker: { customizable: true, allowedValues: ['TQQQ', 'SOXL'], defaultValue: 'TQQQ' } },
    }),
    strategyTypeMeta({
      code: 'VR', label: 'VR', availableTickers: ['TQQQ'],
      fields: { ticker: { customizable: false, allowedValues: ['TQQQ'], defaultValue: 'TQQQ' } },
    }),
    strategyTypeMeta({ code: 'DCA', label: '적립식', availableTickers: ['UPRO'] }),
  ],
  // 현금 흐름 설명은 서버 meta가 준다
  dcaCashFlowModes: testMeta.dcaCashFlowModes.map((m) => ({ ...m, description: `${m.label} 설명` })),
}

// 실제 폼 hook을 붙여 그린다 — 실행 요청은 응답이 오지 않게 둔다
function Harness() {
  return <BacktestForm backtest={useBacktestForm()} />
}

function setup(handlers: ApiHandlers = {}, meta: object = META) {
  const { requests } = mockApi({
    'GET /api/backtest': () => new Promise<never>(() => {}),
    'POST /api/backtest/dca': () => new Promise<never>(() => {}),
    ...handlers,
  })
  renderApp(<Harness />, { meta })
  return { requests, user: userEvent.setup() }
}

describe('BacktestForm 전략 유형 선택', () => {
  it('DCA도 전략 카드로 고를 수 있다', () => {
    setup()

    expect(screen.getByText('무한매수법')).toBeInTheDocument()
    expect(screen.getByText('VR')).toBeInTheDocument()
    expect(screen.getByText('적립식')).toBeInTheDocument()
  })
})

describe('BacktestForm 종목 선택', () => {
  it('메타에 종목 설명이 있어도 티커만 보인다', () => {
    setup({}, { ...META, tickers: [{ code: 'TQQQ', description: 'PROSHARES QQQ 3X', targetProfitRate: 0.15 }] })

    expect(screen.getByRole('combobox', { name: '종목' })).toHaveTextContent('TQQQ')
    expect(screen.queryByText(/PROSHARES/)).not.toBeInTheDocument()
  })

  it('종목이 하나뿐이면 선택칸 대신 읽기 전용으로 보인다', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'VR' }))

    expect(screen.getByText('TQQQ')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: '종목' })).not.toBeInTheDocument()
  })
})

describe('BacktestForm 기간', () => {
  it('종료일은 확정 일봉이 있는 마지막 날까지만 고를 수 있고 그 날짜를 안내한다', () => {
    setup()
    const maxTo = usLastSettledDate()

    expect(screen.getByLabelText('종료일')).toHaveAttribute('max', maxTo)
    expect(screen.getByLabelText('종료일')).toHaveValue(maxTo)
    expect(screen.getByText(`확정된 일봉은 ${fmtDate(maxTo)}까지입니다.`)).toBeInTheDocument()
  })
})

describe('BacktestForm 제출', () => {
  it('실행 버튼은 입력이 비어도 누를 수 있고, 누르면 빈 칸에 오류를 붙이고 보내지 않는다', async () => {
    const { requests, user } = setup()

    await user.clear(screen.getByLabelText('시작일'))
    const run = screen.getByRole('button', { name: '실행' })
    expect(run).toBeEnabled()
    await user.click(run)

    expect(await screen.findByText('시작일을 선택하세요.')).toBeInTheDocument()
    expect(screen.getByLabelText('시작일')).toHaveAttribute('aria-invalid', 'true')
    expect(requests).toHaveLength(0)
  })

  it('입력이 맞으면 실행 요청을 보내고, 진행 중에는 실행 버튼을 잠근다', async () => {
    const { requests, user } = setup()

    await user.click(screen.getByRole('button', { name: '실행' }))

    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0].path).toBe('/api/backtest')
    expect(screen.getByRole('button', { name: /실행 중/ })).toBeDisabled()
  })
})

describe('BacktestForm 사이클 연속', () => {
  const HINT = /전액으로 다음 사이클을 시작합니다/

  it('자동 시작이면 비율 칸과 재투자 안내를 보이고, 끄면 숨긴다', async () => {
    const { user } = setup()

    expect(screen.getByLabelText('수익 재투자 비율')).toBeInTheDocument()
    expect(screen.getByText(HINT)).toBeInTheDocument()

    await user.click(screen.getByRole('switch', { name: '다음 사이클 자동 시작' }))
    expect(screen.queryByLabelText('수익 재투자 비율')).not.toBeInTheDocument()
    expect(screen.queryByText(HINT)).not.toBeInTheDocument()
  })

  it('비율이 범위를 벗어나면 실행을 막고 그 칸으로 가며, 고치면 오류가 사라진다', async () => {
    const { requests, user } = setup()
    const ratio = () => screen.getByLabelText('수익 재투자 비율')

    await user.clear(ratio())
    await user.type(ratio(), '101')
    await user.click(screen.getByRole('button', { name: '실행' }))
    await waitFor(() => expect(ratio()).toHaveFocus())
    expect(ratio()).toBeInvalid()
    expect(requests).toHaveLength(0)

    await user.clear(ratio())
    await user.type(ratio(), '50')
    await waitFor(() => expect(ratio()).toBeValid())
  })
})

describe('BacktestForm DCA', () => {
  it('현금 흐름 방식과 meta 설명, 규칙 추가 버튼을 보이고, 사이클 연속 정책은 숨긴다', async () => {
    const { user } = setup()
    await user.click(screen.getByText('적립식'))

    expect(screen.getByRole('group', { name: '현금 흐름' })).toBeInTheDocument()
    for (const mode of testMeta.dcaCashFlowModes) {
      expect(screen.getByRole('button', { name: mode.label })).toBeInTheDocument()
    }
    // 기본 방식(meta 기본값)의 설명을 보이고, 고르면 그 방식 설명으로 바뀐다
    expect(screen.getByText('매수 회차마다 입금 설명')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '시작 예수금만 사용' }))
    expect(screen.getByText('시작 예수금만 사용 설명')).toBeInTheDocument()

    expect(screen.getByRole('button', { name: /매수 규칙 추가/ })).toBeInTheDocument()
    expect(screen.queryByText('사이클 연속여부')).not.toBeInTheDocument()
  })

  it('제출한 뒤 규칙을 지워 0개가 되면 규칙 목록 오류가 다시 뜬다', async () => {
    const { requests, user } = setup()
    await user.click(screen.getByText('적립식'))

    fireEvent.click(screen.getByRole('button', { name: '매수 규칙 추가' }))
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    const row = await screen.findByRole('button', { name: /금액 \$300/ })

    await user.click(screen.getByRole('button', { name: '실행' }))
    await waitFor(() => expect(requests.filter((r) => r.path === '/api/backtest/dca')).toHaveLength(1))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    fireEvent.click(row)
    fireEvent.click(screen.getByRole('button', { name: '규칙 삭제' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('규칙을 추가하세요.')
  })

  it('규칙 없이 실행하면 규칙 목록에 오류를 보이고 그 문장으로 포커스를 옮기며 보내지 않는다', async () => {
    const { requests, user } = setup()
    await user.click(screen.getByText('적립식'))
    await user.click(screen.getByRole('button', { name: '실행' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('규칙을 추가하세요.')
    expect(requests).toHaveLength(0)
    await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus())
  })
})

describe('BacktestForm 평단가·수량 짝', () => {
  it('평단가만 넣고 실행하면 수량 칸으로 가고, 평단가를 지우면 오류도 사라진다', async () => {
    const { requests, user } = setup()

    await user.type(screen.getByLabelText('평단가'), '87.5')
    await user.click(screen.getByRole('button', { name: '실행' }))
    await waitFor(() => expect(screen.getByLabelText('수량')).toHaveFocus())
    expect(screen.getByLabelText('수량')).toBeInvalid()
    expect(requests).toHaveLength(0)

    await user.clear(screen.getByLabelText('평단가'))
    await waitFor(() => expect(screen.getByLabelText('수량')).toBeValid())
  })
})

describe('BacktestForm 지난 실행 오류', () => {
  const detail = '예수금 또는 기존 보유(수량·평균단가) 중 하나는 있어야 합니다.'

  it('예수금 없이 실행해 받은 400 문구는 DCA로 바꾸면 사라진다 — "회차마다 입금" 설명과 모순되지 않게', async () => {
    const { user } = setup({ 'GET /api/backtest': apiError(400, { status: 400, title: 'Bad Request', detail }) })

    await user.click(screen.getByRole('button', { name: '실행' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(detail)

    await user.click(screen.getByText('적립식'))

    expect(screen.getByText('매수 회차마다 입금 설명')).toBeInTheDocument()
    expect(screen.queryByText(detail)).not.toBeInTheDocument()
  })

  it('400 뒤 예수금을 채워 다시 실행했는데 검증에서 막혀도 지난 문구는 사라진다', async () => {
    const { requests, user } = setup({ 'GET /api/backtest': apiError(400, { status: 400, title: 'Bad Request', detail }) })

    await user.click(screen.getByRole('button', { name: '실행' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(detail)

    await user.type(screen.getByLabelText('예수금'), '10000')
    await user.clear(screen.getByLabelText('시작일'))
    await user.click(screen.getByRole('button', { name: '실행' }))

    expect(await screen.findByText('시작일을 선택하세요.')).toBeInTheDocument()
    expect(screen.queryByText(detail)).not.toBeInTheDocument()
    expect(requests).toHaveLength(1)
  })
})

describe('BacktestForm VR 오류 칸 포커스', () => {
  // 램프 칸은 적립 모드별 자동 값표가 있어야 그린다
  const VR_META = {
    ...META,
    strategyTypes: [
      strategyTypeMeta({
        code: 'VR', label: 'VR', availableTickers: ['TQQQ'],
        vrRampDefaults: {
          DEPOSIT: { initialGradient: 10, gGraceWeeks: 52, gStepWeeks: 26, gMax: 20, initialPoolLimitRate: 1.0, pGraceWeeks: 52, pStepWeeks: 26, poolLimitFloor: 0.5 },
          HOLD: { initialGradient: 10, gGraceWeeks: 52, gStepWeeks: 26, gMax: 20, initialPoolLimitRate: 0.75, pGraceWeeks: 52, pStepWeeks: 26, poolLimitFloor: 0.5 },
          WITHDRAW: { initialGradient: 40, gGraceWeeks: 52, gStepWeeks: 26, gMax: 50, initialPoolLimitRate: 0.1, pGraceWeeks: 52, pStepWeeks: 26, poolLimitFloor: 0.1 },
        },
      }),
    ],
  }
  const summary = () => screen.getByText(/고급 설정/)
  const advanced = () => summary().closest('details')!

  it('접힌 고급 설정 안 칸(G값 상한)의 교차 오류로 막히면 고급 설정을 펼치고 그 칸으로 포커스한다', async () => {
    const { requests, user } = setup({}, VR_META)
    await user.click(screen.getByText('VR'))
    await user.type(screen.getByLabelText('예수금'), '10000')

    // 펼쳐 G값 상한을 초기 G값(자동 10)보다 작게 넣고 다시 접는다
    await user.click(summary())
    await user.type(screen.getByLabelText('G값 상한'), '5')
    await user.click(summary())
    expect(advanced().open).toBe(false)

    await user.click(screen.getByRole('button', { name: '실행' }))

    expect(await screen.findByText('G값 상한은 초기값 이상이어야 합니다.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText('G값 상한')).toHaveFocus())
    expect(advanced().open).toBe(true)
    expect(requests).toHaveLength(0)
  })

  it('서버 400이 고급 설정 안 칸(초기 V)에 붙인 오류도 고급 설정을 펼치고 그 칸으로 포커스한다', async () => {
    const message = '초기 V는 0 이상이어야 합니다.'
    const { user } = setup({
      'GET /api/backtest': apiError(400, { status: 400, title: 'Bad Request', detail: 'Validation Failed', fieldErrors: [{ field: 'vrInitialValue', detail: message }] }),
    }, VR_META)
    await user.click(screen.getByText('VR'))
    await user.type(screen.getByLabelText('예수금'), '10000')
    expect(advanced().open).toBe(false)

    await user.click(screen.getByRole('button', { name: '실행' }))

    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(advanced().open).toBe(true)
    await waitFor(() => expect(screen.getByLabelText('초기 V')).toHaveFocus())
  })
})
