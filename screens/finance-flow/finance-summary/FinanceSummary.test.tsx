import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { FinanceSummary } from './FinanceSummary'
import type { FinanceCategoryType } from '@domains/finance/model/types'
import type { Period } from '@domains/finance/lib/period'
import type { Schema } from '@shared/lib/api-schema'

type FlowSummary = Schema<'FlowSummaryResponse'>

// 서버 FlowSummaryResponse — 기간 규칙(전월·전년 동기간·월평균·남은 금액·수입 대비 비율)은 서버가 계산한다.
function mockSummary(overrides: Partial<FlowSummary> = {}) {
  return mockApi({
    'GET /api/finance/transactions/summary': {
      total: 30000,
      count: 1,
      previousTotal: null,
      previousYearTotal: null,
      yearlyAverage: 30000,
      remaining: null,
      incomeRatio: null,
      ...overrides,
    },
  })
}

function renderSummary({ type = 'EXPENSE', period = { month: '2026-08', mode: 'monthly' }, isLoading = false }: {
  type?: FinanceCategoryType
  period?: Period
  isLoading?: boolean
} = {}) {
  return renderApp(
    <FinanceSummary type={type} isLoading={isLoading} period={period} onPeriodChange={() => {}} today="2026-08-23" />,
  )
}

describe('FinanceSummary 조회·상태', () => {
  it('일괄 등록으로 미리 넣은 기록을 볼 수 있게 내년까지 고른다', async () => {
    mockSummary()
    renderSummary({ period: { month: '2026-08', mode: 'yearly' } })
    await userEvent.setup().click(screen.getByRole('button', { name: '기준 연도 2026년' }))
    expect(await screen.findByRole('button', { name: '2027년' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '2028년' })).not.toBeInTheDocument()
  })

  it('유형·기간으로 서버 요약을 조회하고, 부모가 기간을 확정하기 전엔 조회를 미룬다', async () => {
    const { requests } = mockSummary()
    const { unmount } = renderSummary({ isLoading: true })
    expect(screen.getByText('불러오는 중…')).toBeInTheDocument()
    // 부모가 기간을 확정하기 전엔 요청 자체가 나가지 않는다
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(requests).toHaveLength(0)
    unmount()

    renderSummary()
    expect(await screen.findByText('올해 월평균')).toBeInTheDocument()
    expect(requests).toHaveLength(1)
    expect(requests[0].path).toBe('/api/finance/transactions/summary')
    expect(Object.fromEntries(requests[0].query)).toEqual({ type: 'EXPENSE', mode: 'MONTHLY', month: '2026-08' })
  })

  it('조회 실패 시 에러 섹션을 표시한다', async () => {
    mockApi({ 'GET /api/finance/transactions/summary': apiError(500) })
    renderSummary()
    expect(await screen.findByText('요약을 불러오지 못했습니다.')).toBeInTheDocument()
  })

  it('기간 내 거래가 없으면 빈 상태 문구를 표시한다', async () => {
    mockSummary({ total: 0, count: 0, yearlyAverage: 0 })
    renderSummary()
    expect(await screen.findByText('표시할 거래내역이 없습니다.')).toBeInTheDocument()
  })
})

describe('FinanceSummary 기간 선택', () => {
  it('네이티브 month input 대신 연월 팝오버 트리거를 렌더한다 (데스크탑 사파리 type="month" 미지원 대응)', async () => {
    mockSummary()
    renderSummary()
    await screen.findByText('올해 월평균')
    expect(document.querySelector('input[type="month"]')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /기준 연월/ })).toHaveTextContent('2026년 8월')
  })

  it('연간 모드일 때 월 캘린더 대신 연도 선택 팝오버 트리거를 렌더한다', async () => {
    mockSummary()
    renderSummary({ period: { month: '2026-08', mode: 'yearly' } })
    await screen.findByText('올해 월평균')
    expect(screen.queryByRole('button', { name: /기준 연월/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /기준 연도/ })).toHaveTextContent('2026년')
  })
})

describe('FinanceSummary 비교 카드', () => {
  it('올해 연간은 합계(12/31까지)가 아니라 comparableTotal(오늘까지)로 전년과 비교한다', async () => {
    const { requests } = mockSummary({ total: 30000, comparableTotal: 25000, previousYearTotal: 10000 })
    renderSummary({ period: { month: '2026-08', mode: 'yearly' } })
    expect(await screen.findByText(/전년 같은 기간 대비/)).toHaveTextContent('15,000')
    // 연간 모드 요청은 선택 연도의 1월로 정규화된다
    expect(Object.fromEntries(requests[0].query)).toEqual({ type: 'EXPENSE', mode: 'YEARLY', month: '2026-01' })
  })

  it('과거 연도는 전체끼리 비교하므로 "전년대비"로 쓴다', async () => {
    mockSummary({ comparableTotal: 30000, previousYearTotal: 10000 })
    renderSummary({ period: { month: '2025-08', mode: 'yearly' } })
    expect(await screen.findByText(/전년대비/)).toHaveTextContent('20,000')
  })

  it('수입 대비 비율(0~1)을 퍼센트로 보여준다', async () => {
    mockSummary({ incomeRatio: 0.3 })
    renderSummary()
    expect(await screen.findByText('수입 대비 비율')).toBeInTheDocument()
    expect(screen.getByText('30%')).toBeInTheDocument()
  })

  it('수입 대비 비율이 없으면(수입 탭·수입 0) 카드를 보여주지 않는다', async () => {
    mockSummary({ incomeRatio: null })
    renderSummary()
    await screen.findByText('올해 월평균')
    expect(screen.queryByText('수입 대비 비율')).not.toBeInTheDocument()
  })
})

describe('FinanceSummary 월평균 카드', () => {
  it('내년 연간은 월평균과 전년 비교를 숨기고, 내년 월간은 월평균을 보여준다', async () => {
    mockSummary({ comparableTotal: 30000, previousYearTotal: 10000 })
    const { unmount } = renderSummary({ period: { month: '2027-01', mode: 'yearly' } })
    expect(await screen.findByText('거래건수')).toBeInTheDocument()
    expect(screen.queryByText('2027년 월평균')).not.toBeInTheDocument()
    expect(screen.queryByText(/전년/)).not.toBeInTheDocument()
    unmount()

    renderSummary({ period: { month: '2027-01', mode: 'monthly' } })
    expect(await screen.findByText('2027년 월평균')).toBeInTheDocument()
  })

  it('서버가 준 선택 연도 월평균을 보여준다', async () => {
    mockSummary({ yearlyAverage: 37500 })
    renderSummary()
    expect(await screen.findByText('올해 월평균')).toBeInTheDocument()
    expect(screen.getByText('37,500원')).toBeInTheDocument()
  })

  it('올해가 아닌 연도를 보면 "올해" 대신 그 연도로 부른다', async () => {
    mockSummary()
    renderSummary({ period: { month: '2025-03', mode: 'monthly' } })
    expect(await screen.findByText('2025년 월평균')).toBeInTheDocument()
    expect(screen.queryByText('올해 월평균')).not.toBeInTheDocument()
  })
})

describe('FinanceSummary 남은 금액 카드', () => {
  it('남은 금액이 없으면(수입 외 탭) 카드를 보여주지 않는다', async () => {
    mockSummary({ remaining: null })
    renderSummary()
    await screen.findByText('올해 월평균')
    expect(screen.queryByText('남은 금액')).not.toBeInTheDocument()
  })

  it('INCOME 탭은 남은 금액 카드를 올해 월평균 카드보다 앞에 배치한다', async () => {
    mockSummary({ total: 100000, remaining: 70000 })
    renderSummary({ type: 'INCOME' })
    await screen.findByText('남은 금액')
    const labels = screen.getAllByText(/^(남은 금액|올해 월평균)$/).map((el) => el.textContent)
    expect(labels).toEqual(['남은 금액', '올해 월평균'])
  })
})
