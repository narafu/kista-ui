import { useState } from 'react'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { useTableSort } from '@shared/lib/hooks/use-table-sort'
import { renderApp } from '@testing/renderApp'
import { OrderList } from './OrderList'
import type { SortKey } from './OrderRows'

const ladder = (perSide: number) => Array.from({ length: perSide }, (_, i) => [
  { ticker: 'TQQQ', direction: 'BUY', orderType: 'LIMIT', quantity: 1, price: 50 - i },
  { ticker: 'TQQQ', direction: 'SELL', orderType: 'LIMIT', quantity: 1, price: 60 + i },
]).flat()

function Harness({ perSide, count }: { perSide: number; count?: number }) {
  const [expanded, setExpanded] = useState(false)
  return <OrderList orders={ladder(perSide).slice(0, count)} sort={useTableSort<SortKey>('default')} expanded={expanded} onToggle={() => setExpanded((v) => !v)} />
}

// 모바일 목록만 센다(PC 표와 두 벌로 그려진다)
const mobileRows = () => screen.getAllByRole('listitem')

describe('OrderList', () => {
  it('8건 이하는 모두 보이고 펼치기 버튼이 없다', () => {
    renderApp(<Harness perSide={4} />)
    expect(mobileRows()).toHaveLength(8)
    expect(screen.queryByRole('button', { name: /전체/ })).toBeNull()
  })

  it('많으면 방향별 건수·가격 범위와 가까운 3건만 보이고, 펼치면 모두 보인다', async () => {
    renderApp(<Harness perSide={20} />)
    const buy = screen.getByRole('heading', { name: /매수 20건/ })
    expect(buy).toHaveTextContent('$50.00 ~ $31.00')
    expect(screen.getByRole('heading', { name: /매도 20건/ })).toHaveTextContent('$60.00 ~ $79.00')
    expect(mobileRows().map((li) => li.textContent?.match(/\$\d+/)?.[0])).toEqual(['$50', '$49', '$48', '$60', '$61', '$62'])

    const toggle = screen.getByRole('button', { name: '전체 40건 보기' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    expect(mobileRows()).toHaveLength(40)
    expect(screen.getByRole('button', { name: '접기' })).toHaveFocus()
  })

  it('펼친 목록이 9건에서 8건으로 줄어도 행을 다시 만들지 않는다(열린 취소 다이얼로그가 닫히지 않게)', async () => {
    const { rerender } = renderApp(<Harness perSide={5} count={9} />)
    await userEvent.click(screen.getByRole('button', { name: '전체 9건 보기' }))
    const first = mobileRows()[0]
    rerender(<Harness perSide={5} count={8} />)
    expect(mobileRows()).toHaveLength(8)
    expect(mobileRows()[0]).toBe(first)
  })
})
