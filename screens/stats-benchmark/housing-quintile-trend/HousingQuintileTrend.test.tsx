import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import type { HousingBenchmarkRegionsList, HousingBenchmarkSeries } from '@domains/stats/model/types'
import { HousingQuintileTrend } from './HousingQuintileTrend'

vi.mock('recharts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('recharts')>()),
  ResponsiveContainer: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  LineChart: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Line: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
}))

const SERIES: HousingBenchmarkSeries = { points: [], quintileCagr: {}, quintilePeriodReturn: {} }
const REGIONS: HousingBenchmarkRegionsList = {
  regions: [
    { code: '1100000000', name: '서울' },
    { code: '4100000000', name: '수도권' },
  ],
}

async function pick(user: ReturnType<typeof userEvent.setup>, name: string, option: string) {
  await user.click(screen.getByRole('combobox', { name }))
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('HousingQuintileTrend', () => {
  it('차트에서 지역을 변경하면 아래 안내 섹션의 지역명도 함께 바뀐다', async () => {
    const user = userEvent.setup()
    mockApi({
      'GET /api/stats/housing-benchmark/series': SERIES,
      'GET /api/stats/housing-benchmark/regions': REGIONS,
    })

    renderApp(<HousingQuintileTrend enabled />)

    expect(screen.getByText('서울 아파트 5분위 안내')).toBeInTheDocument()

    await pick(user, '5분위 지역', '수도권')

    expect(await screen.findByText('수도권 아파트 5분위 안내')).toBeInTheDocument()
  })
})
