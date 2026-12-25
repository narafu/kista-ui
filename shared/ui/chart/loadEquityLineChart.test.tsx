import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { loadEquityLineChart } from './loadEquityLineChart'

vi.mock('./EquityLineChart', () => { throw new Error('chunk') })

it('차트 코드를 받지 못하면 예외 대신 차트 자리에 안내를 그린다', async () => {
  const Chart = await loadEquityLineChart()
  render(<Chart rows={[]} title="x" />)
  expect(screen.getByRole('alert')).toHaveTextContent('차트를 불러오지 못했습니다.')
})
