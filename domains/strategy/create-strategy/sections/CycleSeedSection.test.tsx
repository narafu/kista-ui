import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CycleSeedSection } from './CycleSeedSection'

function renderSection(over: Partial<Parameters<typeof CycleSeedSection>[0]> = {}) {
  const props = {
    autoStart: true,
    setAutoStart: vi.fn(),
    reinvestRate: 100 as number | null,
    setReinvestRate: vi.fn(),
    loading: false,
    ...over,
  }
  render(<CycleSeedSection {...props} />)
  return props
}

describe('CycleSeedSection', () => {
  it('자동 시작이면 재투자 비율 칸에 현재 값을 보인다', () => {
    renderSection({ reinvestRate: 50 })

    expect(screen.getByLabelText('수익 재투자 비율')).toHaveValue('50')
    expect(screen.getByText(/입력한 비율만 더하고/)).toBeInTheDocument()
  })

  it('비율 입력을 숫자로 넘긴다', () => {
    const props = renderSection()

    fireEvent.change(screen.getByLabelText('수익 재투자 비율'), { target: { value: '30' } })

    expect(props.setReinvestRate).toHaveBeenLastCalledWith(30)
  })

  it('0%와 100%는 각자의 시작 금액 규칙을 안내한다', () => {
    renderSection({ reinvestRate: 0 })
    expect(screen.getByText(/수익은 빼고 시작 금액으로/)).toBeInTheDocument()
  })

  it('자동 시작을 끄면 비율 칸을 숨긴다', () => {
    renderSection({ autoStart: false })

    expect(screen.queryByLabelText('수익 재투자 비율')).not.toBeInTheDocument()
  })

  it('비율 오류를 칸 아래에 보인다', () => {
    renderSection({ reinvestRate: 150, reinvestRateError: '0~100 사이로 입력하세요.' })

    expect(screen.getByRole('alert')).toHaveTextContent('0~100 사이로 입력하세요.')
    expect(screen.getByLabelText('수익 재투자 비율')).toHaveAttribute('aria-invalid', 'true')
  })
})
