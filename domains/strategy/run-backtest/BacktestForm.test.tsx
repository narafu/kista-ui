import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderApp } from '@testing/renderApp'
import { strategyTypeMeta } from '@domains/meta/__fixtures__/testMeta'
import { BacktestForm } from './BacktestForm'
import type { UseBacktestFormResult } from './model/useBacktestForm'

// testMeta.strategyTypes는 비어 있어 전략 유형 이름만 이 테스트가 채운다
const META = {
  strategyTypes: [
    strategyTypeMeta({ code: 'INFINITE', label: '무한매수법' }),
    strategyTypeMeta({ code: 'VR', label: 'VR' }),
    strategyTypeMeta({ code: 'DCA', label: '적립식' }),
  ],
}

function makeForm(codes: string[], over: Partial<UseBacktestFormResult> = {}): UseBacktestFormResult {
  return {
    meta: {
      cycleSeedTypes: [],
      strategyTypes: codes.map((code) => ({ code, availableTickers: ['TQQQ', 'SOXL'] })),
      dcaCashFlowModes: [
        { code: 'SEED_ONLY', label: '시작 예수금만 사용' },
        { code: 'DEPOSIT_PER_ROUND', label: '매수 회차마다 입금' },
      ],
    },
    type: 'INFINITE',
    setType: vi.fn(),
    ticker: 'TQQQ',
    availableTickers: ['TQQQ', 'SOXL'],
    isLoading: false,
    submitDisabledReason: null,
    errorMessage: null,
    vrSettings: undefined,
    divisionCountOptions: [20, 30, 40],
    vrRamp: {},
    rampDefaults: {},
    dcaRules: [],
    dcaCashFlowMode: 'DEPOSIT_PER_ROUND',
    dcaMinFrom: null,
    dcaFearGreedUnavailable: false,
    ...over,
  } as unknown as UseBacktestFormResult
}

describe('BacktestForm 전략 유형 선택', () => {
  it('DCA도 전략 카드로 고를 수 있다', () => {
    renderApp(<BacktestForm form={makeForm(['INFINITE', 'VR', 'DCA'])} />, { meta: META })

    expect(screen.getByText('무한매수법')).toBeInTheDocument()
    expect(screen.getByText('VR')).toBeInTheDocument()
    expect(screen.getByText('적립식')).toBeInTheDocument()
  })
})

describe('BacktestForm DCA', () => {
  it('현금 흐름 방식과 규칙 추가 버튼을 보이고, 사이클 연속 정책은 숨긴다', () => {
    const form = makeForm(['DCA'], {
      type: 'DCA',
      meta: {
        cycleSeedTypes: [{ code: 'MAX', label: '전액 이월' }],
        strategyTypes: [{ code: 'DCA', availableTickers: ['UPRO'] }],
        dcaCashFlowModes: [
          { code: 'SEED_ONLY', label: '시작 예수금만 사용' },
          { code: 'DEPOSIT_PER_ROUND', label: '매수 회차마다 입금' },
        ],
      },
    } as unknown as Partial<UseBacktestFormResult>)
    renderApp(<BacktestForm form={form} />, { meta: META })

    expect(screen.getByRole('group', { name: '현금 흐름' })).toBeInTheDocument()
    expect(screen.getByText('매수 회차마다 입금')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /매수 규칙 추가/ })).toBeInTheDocument()
    expect(screen.queryByText('사이클 연속')).not.toBeInTheDocument()
  })

  it('공포탐욕 이력 시작일을 시작일 입력의 최소값으로 둔다', () => {
    renderApp(<BacktestForm form={makeForm(['DCA'], { type: 'DCA', dcaMinFrom: '2021-01-23' })} />, { meta: META })

    expect(screen.getByLabelText('시작일')).toHaveAttribute('min', '2021-01-23')
  })

  it('공포탐욕 이력이 없으면 공포탐욕 조건을 쓸 수 없다고 안내한다', () => {
    renderApp(<BacktestForm form={makeForm(['DCA'], { type: 'DCA', dcaFearGreedUnavailable: true })} />, { meta: META })

    expect(screen.getByText('공포탐욕 지수 이력이 없어 공포탐욕 조건은 쓸 수 없습니다.')).toBeInTheDocument()
  })
})
