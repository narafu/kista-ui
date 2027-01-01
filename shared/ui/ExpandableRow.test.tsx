import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ExpandableRow } from './ExpandableRow'

const renderRow = (props: Partial<Parameters<typeof ExpandableRow>[0]> = {}) => {
  const onToggle = vi.fn()
  render(
    <table><tbody>
      <ExpandableRow open={false} onToggle={onToggle} detailsId="d1" toggleLabel="계좌 A 전략별 금액" {...props}>
        <td>계좌 A</td>
      </ExpandableRow>
    </tbody></table>,
  )
  return onToggle
}

describe('ExpandableRow', () => {
  it('행을 누르거나 펼침 버튼을 누르면 한 번만 토글한다', () => {
    const onToggle = renderRow()
    fireEvent.click(screen.getByText('계좌 A'))
    fireEvent.click(screen.getByRole('button', { name: '계좌 A 전략별 금액' }))
    expect(onToggle).toHaveBeenCalledTimes(2)
  })

  it('열렸을 때만 펼친 내용과 aria-controls로 잇는다', () => {
    renderRow({ open: true })
    const button = screen.getByRole('button', { name: '계좌 A 전략별 금액' })
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(button).toHaveAttribute('aria-controls', 'd1')
  })

  it('닫혀 있으면 aria-controls를 두지 않는다', () => {
    renderRow()
    expect(screen.getByRole('button', { name: '계좌 A 전략별 금액' })).not.toHaveAttribute('aria-controls')
  })

  it('펼칠 내용이 없으면 버튼도 행 클릭도 없다', () => {
    const onToggle = renderRow({ expandable: false })
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('계좌 A'))
    expect(onToggle).not.toHaveBeenCalled()
  })
})
