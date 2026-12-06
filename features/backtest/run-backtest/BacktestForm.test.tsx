import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderApp } from '@testing/renderApp'
import { strategyTypeMeta } from '@entities/meta/__fixtures__/testMeta'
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

function makeForm(codes: string[]): UseBacktestFormResult {
  return {
    meta: { cycleSeedTypes: [], strategyTypes: codes.map((code) => ({ code, availableTickers: ['TQQQ', 'SOXL'] })) },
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
  } as unknown as UseBacktestFormResult
}

describe('BacktestForm 전략 유형 선택', () => {
  it('DCA는 백테스트 미지원이라 전략 카드에서 제외한다', () => {
    renderApp(<BacktestForm form={makeForm(['INFINITE', 'VR', 'DCA'])} />, { meta: META })

    expect(screen.getByText('무한매수법')).toBeInTheDocument()
    expect(screen.getByText('VR')).toBeInTheDocument()
    expect(screen.queryByText('적립식')).not.toBeInTheDocument()
  })
})
