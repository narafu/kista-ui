import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CycleSeedSection } from './CycleSeedSection'

function renderSection(over: Partial<Parameters<typeof CycleSeedSection>[0]> = {}) {
  const props = {
    cycleAutoStart: true,
    setCycleAutoStart: vi.fn(),
    cycleReinvestPercent: 100 as number | null,
    setCycleReinvestPercent: vi.fn(),
    loading: false,
    ...over,
  }
  render(<CycleSeedSection {...props} />)
  return props
}

describe('CycleSeedSection', () => {
  it('hidePercentWhenOff면 자동 시작을 끌 때 비율 칸을 감춘다', () => {
    renderSection({ cycleAutoStart: false, hidePercentWhenOff: true })

    expect(screen.queryByLabelText('수익 재투자 비율')).not.toBeInTheDocument()
  })

  it('자동 시작이면 재투자 비율 칸에 현재 값을 보인다', () => {
    renderSection({ cycleReinvestPercent: 50 })

    expect(screen.getByLabelText('수익 재투자 비율')).toHaveValue('50')
    expect(screen.getByText(/입력한 비율만 더하고/)).toBeInTheDocument()
  })

  it('비우면 100%로 처리되므로 전액 재투자로 안내한다', () => {
    renderSection({ cycleReinvestPercent: null })

    expect(screen.getByText(/전액으로 다음 사이클을 시작합니다/)).toBeInTheDocument()
    expect(screen.getByLabelText('수익 재투자 비율')).toHaveAttribute('placeholder', '100')
  })

  it('비율 입력을 숫자로 넘긴다', () => {
    const props = renderSection()

    fireEvent.change(screen.getByLabelText('수익 재투자 비율'), { target: { value: '30' } })

    expect(props.setCycleReinvestPercent).toHaveBeenLastCalledWith(30)
  })

  it('0%와 100%는 각자의 시작 금액 규칙을 안내한다', () => {
    renderSection({ cycleReinvestPercent: 0 })
    expect(screen.getByText(/수익은 빼고 시작 금액으로/)).toBeInTheDocument()
  })

  it('자동 시작을 꺼도 비율 칸을 보이고, 직접 재개할 때 적용된다고 안내한다', () => {
    renderSection({ cycleAutoStart: false, cycleReinvestPercent: 30 })

    expect(screen.getByLabelText('수익 재투자 비율')).toHaveValue('30')
    expect(screen.getByText(/전략을 직접 재개할 때 적용됩니다/)).toBeInTheDocument()
  })

  it('자동 시작이면 재개 안내를 덧붙이지 않는다', () => {
    renderSection({ cycleAutoStart: true })

    expect(screen.queryByText(/전략을 직접 재개할 때 적용됩니다/)).not.toBeInTheDocument()
  })

  it('비율 오류를 칸 아래에 보인다', () => {
    renderSection({ cycleReinvestPercent: 150, cycleReinvestPercentError: '0~100 사이로 입력하세요.' })

    expect(screen.getByRole('alert')).toHaveTextContent('0~100 사이로 입력하세요.')
    expect(screen.getByLabelText('수익 재투자 비율')).toHaveAttribute('aria-invalid', 'true')
  })
})
