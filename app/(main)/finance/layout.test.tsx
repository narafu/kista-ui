import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { useFinancePeriod } from '@domains/finance/ui/FinancePeriodProvider'
import FinanceLayout from './layout'

function MonthPicker() {
  const { userMonth, setMonth } = useFinancePeriod()
  return <button type="button" onClick={() => setMonth('2026-09')}>{userMonth ?? '자동'}</button>
}

function OtherScreen() {
  return <p>자산 수정 화면</p>
}

describe('finance/layout', () => {
  // 자산 등록·수정·복제, 예산, 일괄 등록은 (dashboard) 밖 형제 라우트다. 기간 상태가 이 레이아웃에 있어야
  // 그 화면을 다녀와도(자식만 바뀌고 레이아웃은 유지) 고른 월이 남는다
  it('하위 화면이 바뀌었다 돌아와도 고른 월을 유지한다', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<FinanceLayout><MonthPicker /></FinanceLayout>)
    await user.click(screen.getByRole('button', { name: '자동' }))

    rerender(<FinanceLayout><OtherScreen /></FinanceLayout>)
    expect(screen.getByText('자산 수정 화면')).toBeInTheDocument()

    rerender(<FinanceLayout><MonthPicker /></FinanceLayout>)
    expect(screen.getByRole('button', { name: '2026-09' })).toBeInTheDocument()
  })
})
