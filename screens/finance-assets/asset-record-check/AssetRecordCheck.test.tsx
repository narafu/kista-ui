import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { apiError, mockApi, type ApiHandlers } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { AssetRecordCheck } from './AssetRecordCheck'

vi.mock('@domains/finance/toggle-monthly-check/ToggleMonthlyCheckButton', () => ({
  ToggleMonthlyCheckButton: ({ month, completed }: { month: string; completed: boolean }) => (
    <div data-testid="toggle-monthly-check">{month} / {completed ? '완료' : '미완료'}</div>
  ),
}))

const ALL_L1 = [
  'f1000000-0000-4000-8000-000000000403',
  'f1000000-0000-4000-8000-000000000401',
  'f1000000-0000-4000-8000-000000000404',
  'f1000000-0000-4000-8000-000000000402',
]

// 서버 점검 응답 — 기본은 전 카테고리 기록·전월 없음·단일 기준일.
function check(overrides: Record<string, unknown> = {}) {
  return {
    month: '2026-08',
    previousMonth: null,
    missingCategoryIds: [],
    missingAccounts: [],
    dateGroups: [{ date: '2026-08-01', count: 4 }],
    ...overrides,
  } as never
}

type Closing = { month: string; completed: boolean; groupId?: string }
const pending = () => new Promise<never>(() => {})

function setup({ checkReply = check(), closings = [] as Closing[], handlers = {} as ApiHandlers } = {}) {
  return mockApi({
    'GET /api/finance/asset-snapshots/check': checkReply,
    'GET /api/finance/monthly-closings': { items: closings } as never,
    'GET /api/finance/categories': { items: ALL_L1.map((id, i) => ({ id, name: ['투자', '예적금', '대출', '부동산'][i], parentId: null })) } as never,
    ...handlers,
  })
}

describe('AssetRecordCheck', () => {
  it('선택한 월에 기록이 없어도 크래시 없이 렌더링된다', async () => {
    setup({ checkReply: check({ missingCategoryIds: ALL_L1, dateGroups: [] }) })
    renderApp(<AssetRecordCheck month="2026-08" />)

    expect(await screen.findByText('미기록 카테고리')).toBeInTheDocument()
  })

  it('조회 중이면 로딩 문구를 표시한다', () => {
    setup({ checkReply: pending() as never })
    renderApp(<AssetRecordCheck month="2026-08" />)

    expect(screen.getByText('불러오는 중…')).toBeInTheDocument()
  })

  it('월 전환 중(placeholder) 이전 달 점검 결과 대신 로딩을 보이고 완료 토글은 남긴다', async () => {
    setup({
      checkReply: ((req: { query: URLSearchParams }) => (req.query.get('month') === '2026-09' ? pending() : check({ missingCategoryIds: ALL_L1 }))) as never,
    })
    const { rerender } = renderApp(<AssetRecordCheck month="2026-08" />)
    expect(await screen.findByText('미기록 카테고리')).toBeInTheDocument()

    rerender(<AssetRecordCheck month="2026-09" />)

    expect(screen.getByText('불러오는 중…')).toBeInTheDocument()
    expect(screen.queryByText('미기록 카테고리')).not.toBeInTheDocument()
    expect(screen.getByTestId('toggle-monthly-check')).toHaveTextContent('2026-09')
  })

  it('하나라도 에러면 에러 섹션을 표시한다', async () => {
    setup({ handlers: { 'GET /api/finance/monthly-closings': apiError(500) } })
    renderApp(<AssetRecordCheck month="2026-08" />)

    expect(await screen.findByText('기록 점검 정보를 불러오지 못했습니다.')).toBeInTheDocument()
  })

  it('이번 달 기록이 없는 카테고리를 한글 라벨로 표시한다', async () => {
    setup({ checkReply: check({ missingCategoryIds: ALL_L1.slice(1) }) })
    renderApp(<AssetRecordCheck month="2026-08" />)

    // 투자는 기록됐으므로 나머지 세 카테고리(예적금, 대출, 부동산)가 미기록으로 표시된다
    for (const label of ['예적금', '대출', '부동산']) expect(await screen.findByText(label)).toBeInTheDocument()
    expect(screen.getByText('3개')).toBeInTheDocument()
  })

  it('전월 데이터가 없으면(previousMonth null) 전월 대비 누락 계좌 섹션을 표시하지 않는다', async () => {
    setup()
    renderApp(<AssetRecordCheck month="2026-08" />)

    await screen.findByText('미기록 카테고리')
    expect(screen.queryByText('전월 대비 누락 계좌')).not.toBeInTheDocument()
  })

  it('계좌 미연결 누락 항목은 계좌 미지정으로 표시한다', async () => {
    setup({
      checkReply: check({
        previousMonth: '2026-07',
        missingAccounts: [{ accountName: null, categoryName: '전세보증금', assetClass: 'REAL_ESTATE' }],
      }),
    })
    renderApp(<AssetRecordCheck month="2026-08" />)

    expect(await screen.findByText(/^계좌 미지정 · 전세보증금 · /)).toBeInTheDocument()
  })

  it('전월 계좌가 이번 달에 없으면 누락 계좌로 표시한다', async () => {
    setup({
      checkReply: check({
        previousMonth: '2026-07',
        missingAccounts: [{ accountName: '미래에셋증권', categoryName: '일반계좌', assetClass: 'EQUITY' }],
      }),
    })
    renderApp(<AssetRecordCheck month="2026-08" />)

    expect(await screen.findByText('전월 대비 누락 계좌')).toBeInTheDocument()
    expect(screen.getByText('미래에셋증권 · 일반계좌 · 주식')).toBeInTheDocument()
  })

  it('이름이 같은 누락 계좌는 기관·소유자로 구분하고, 라벨까지 같아도 모두 보인다', async () => {
    const consoleError = vi.spyOn(console, 'error')
    const account = { accountName: '생활비', categoryName: '예적금', assetClass: 'CASH' }
    setup({
      checkReply: check({
        previousMonth: '2026-07',
        missingAccounts: [
          { ...account, accountInstitution: '국민은행', accountOwner: '홍길동' },
          { ...account, accountInstitution: '신한은행', accountOwner: null },
          { ...account, accountInstitution: null, accountOwner: null },
          { ...account, accountInstitution: null, accountOwner: null },
        ],
      }),
    })
    renderApp(<AssetRecordCheck month="2026-08" />)

    expect(await screen.findByText(/^생활비 · 국민은행 · 홍길동 · 예적금 · /)).toBeInTheDocument()
    expect(screen.getByText(/^생활비 · 신한은행 · 예적금 · /)).toBeInTheDocument()
    expect(screen.getAllByText(/^생활비 · 예적금 · /)).toHaveLength(2)
    expect(consoleError).not.toHaveBeenCalled()
  })

  it('이번 달 기록이 여러 날짜에 걸쳐 있으면 기준일 혼재 경고를 표시한다', async () => {
    setup({ checkReply: check({ dateGroups: [{ date: '2026-08-01', count: 1 }, { date: '2026-08-15', count: 1 }] }) })
    renderApp(<AssetRecordCheck month="2026-08" />)

    expect(await screen.findByText(/여러 날짜\(8\/1, 8\/15\)에 나뉘어 있습니다/)).toBeInTheDocument()
  })

  it('단일 날짜만 있으면 기준일 혼재 경고를 표시하지 않는다', async () => {
    setup()
    renderApp(<AssetRecordCheck month="2026-08" />)

    await screen.findByText('미기록 카테고리')
    expect(screen.queryByText('기준일 혼재 경고')).not.toBeInTheDocument()
  })

  it('해당 월의 완료 상태를 찾아 토글 버튼에 전달한다', async () => {
    setup({ closings: [{ month: '2026-08', completed: true }] })
    renderApp(<AssetRecordCheck month="2026-08" />)

    await waitFor(() => expect(screen.getByTestId('toggle-monthly-check')).toHaveTextContent('2026-08 / 완료'))
    expect(screen.getByText(/등록·수정·삭제가 잠겨/)).toBeInTheDocument()
  })

  it('해당 월 완료 레코드가 없으면 completed=false를 기본값으로 전달한다', async () => {
    setup()
    renderApp(<AssetRecordCheck month="2026-08" />)

    expect(await screen.findByTestId('toggle-monthly-check')).toHaveTextContent('2026-08 / 미완료')
  })

  it('마감 행에 groupId가 있어도 월로 완료를 판정한다', async () => {
    // 서버가 내 개인 행 ∪ 현재 그룹 행을 월마다 한 행으로 합쳐 주므로 UI는 groupId와 무관하게 월로만 판정한다.
    setup({ closings: [{ month: '2026-08', completed: true, groupId: 'g1' }] })
    renderApp(<AssetRecordCheck month="2026-08" />)

    expect(await screen.findByTestId('toggle-monthly-check')).toHaveTextContent('2026-08 / 완료')
  })
})
