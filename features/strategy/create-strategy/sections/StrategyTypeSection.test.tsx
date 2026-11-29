import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { StrategyTypeSection } from './StrategyTypeSection'

// 전략 타입 라벨은 메타(description)가 SSOT — 테스트에선 코드를 그대로 돌려준다
vi.mock('@entities/meta', () => ({
  useMeta: () => ({ labelOf: (_category: string, code: string) => code }),
}))

describe('StrategyTypeSection', () => {
  it('shows a genuine all-disabled state when no enabled type remains', () => {
    render(<StrategyTypeSection type="" setType={vi.fn()} loading={false} strategyTypes={[]} />)
    expect(screen.getByText('현재 등록 가능한 전략이 없습니다.')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
  it('does not show the removed single-strategy hint', () => {
    render(
      <StrategyTypeSection
        type="VR"
        setType={vi.fn()}
        loading={false}
        strategyTypes={[{
          code: 'VR',
          label: 'VR',
          description: 'VR',
          supportedBrokers: [],
          availableTickers: ['TQQQ'],
          requiresPrivacyBase: false,
          tickerFixed: true,
          supportsReverseMode: false,
          divisionCounts: [],
          orderTypes: [],
          directions: [],
          frequencies: [],
          conditionIndicators: [],
          enabled: true,
          fields: { ticker: { customizable: false, allowedValues: ['TQQQ'], defaultValue: 'TQQQ' } },
        }]}
      />,
    )

    expect(screen.queryByText('종목당 1개')).not.toBeInTheDocument()
    expect(screen.getByText('매매 전략')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'VR' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByTestId('selection-indicator')).not.toBeInTheDocument()
  })
})
