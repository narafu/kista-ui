import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderApp as render } from '@testing/renderApp'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DcaRule } from '@entities/strategy'
import { testLabelOf } from '@entities/meta/__fixtures__/testMeta'
import { DcaExecutionHistory } from './DcaExecutionHistory'

const { queryMock } = vi.hoisted(() => ({ queryMock: vi.fn() }))

vi.mock('@entities/meta', async () => {
  const { testLabelOf, testMeta } = await import('@entities/meta/__fixtures__/testMeta')
  return { ...(await vi.importActual<typeof import('@entities/meta')>('@entities/meta')), useMeta: () => ({ meta: testMeta, labelOf: testLabelOf }) }
})
vi.mock('@entities/strategy', async () => ({
  ...(await vi.importActual<typeof import('@entities/strategy')>('@entities/strategy')),
  useDcaExecutionsQuery: (...args: unknown[]) => queryMock(...args),
}))

const rule = { ruleKey: 'a', direction: 'BUY', frequency: 'DAILY', dayOfWeek: null, dayOfMonth: null, orderType: 'MOC', sizing: { type: 'AMOUNT', amount: 300, percent: null }, shortfall: 'PARTIAL', conditions: [], nextExecution: null, lastExecution: null } as DcaRule
const row = { ruleKey: 'a', direction: 'BUY', kstTradeDate: '2026-09-30', status: 'ORDERED', skipReason: null, detail: null, quantity: 3, order: null }

const base = { isLoading: false, isError: false, isPlaceholderData: false, hasNextPage: false, isFetchingNextPage: false, isFetchNextPageError: false, fetchNextPage: vi.fn() }
const table = () => within(screen.getByRole('region', { name: '회차별 실행 이력 표' }))

describe('DcaExecutionHistory', () => {
  beforeEach(() => queryMock.mockReset())

  it('더 보기는 hasMore일 때만 보이고 누르면 다음 페이지를 요청한다', () => {
    const fetchNextPage = vi.fn()
    queryMock.mockReturnValue({ ...base, items: [row], hasNextPage: true, fetchNextPage })
    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    expect(queryMock).toHaveBeenLastCalledWith('d1', expect.objectContaining({ size: 10 }), { enabled: true })
    fireEvent.click(screen.getByRole('button', { name: '더 보기' }))
    expect(fetchNextPage).toHaveBeenCalledTimes(1)
  })

  it('기본 기간 프리셋(7일)은 range 코드만 싣고 from/to는 싣지 않는다', () => {
    queryMock.mockReturnValue({ ...base, items: [row] })
    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    const filters = queryMock.mock.calls.at(-1)![1]
    expect(filters).toEqual(expect.objectContaining({ range: 'LAST_7_DAYS' }))
    expect(filters).not.toHaveProperty('from')
    expect(filters).not.toHaveProperty('to')
  })

  it('다음 페이지가 없으면 더 보기를 그리지 않는다', () => {
    queryMock.mockReturnValue({ ...base, items: [row] })
    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
  })

  it('PC 표는 기준가 열 없이 수량·체결가 뒤 맨 오른쪽에 사유를 둔다', () => {
    queryMock.mockReturnValue({
      ...base, items: [row],
    })
    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    const heads = table().getAllByRole('columnheader').map((h) => h.textContent)
    expect(heads).toEqual(['날짜', '방향', '주기', '규칙', '상태', '수량', '체결가', '사유'])
  })

  it('같은 날 규칙별 행을 모두 보여주고 삭제된 규칙은 방향 배지와 함께 표시한다', () => {
    const x = { ruleKey: 'x', direction: 'SELL', kstTradeDate: '2026-09-30', status: 'SKIPPED', skipReason: 'INSUFFICIENT_HOLDINGS', detail: null, order: null }
    queryMock.mockReturnValue({
      ...base, items: [row, x],
    })
    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    const rows = table().getAllByRole('row').filter((tr) => tr.querySelector('td')) // 머리글 행 제외
    expect(rows).toHaveLength(2)
    expect([...rows[0].querySelectorAll('td')].slice(0, 3).map((c) => c.textContent)).toEqual(['매수', '매일', '-'])
    expect(rows[1]).toHaveTextContent('삭제된 규칙')
    expect(rows[1]).toHaveTextContent('매도')
    expect(rows[1]).toHaveTextContent('보유 수량 부족')
  })

  it('응답 순서 그대로 그리고 같은 거래일은 날짜 셀 하나(rowSpan)로 묶는다', () => {
    const at = (ruleKey: string, kstTradeDate: string) => ({ ...row, ruleKey, kstTradeDate, direction: ruleKey === 'b' ? 'SELL' : 'BUY' })
    const ruleB = { ...rule, ruleKey: 'b', direction: 'SELL' } as DcaRule
    queryMock.mockReturnValue({ ...base, items: [at('a', '2026-10-01'), at('b', '2026-10-01'), at('gone', '2026-10-01'), at('a', '2026-09-30'), at('b', '2026-09-30')] })
    render(<DcaExecutionHistory strategyId="d1" rules={[rule, ruleB]} />)
    const order = table().getAllByRole('row').filter((tr) => tr.querySelector('td')).map((r) => (r.textContent?.includes('삭제된 규칙') ? '삭제' : (r.querySelectorAll('td')[r.querySelector('td[rowspan]') ? 1 : 0]).textContent))
    expect(order).toEqual(['매수', '매도', '삭제', '매수', '매도'])
    expect(table().getAllByRole('row').filter((tr) => tr.querySelector('th[rowspan]'))).toHaveLength(2)
  })

  it('모바일 카드에 날짜 그룹·규칙·결과·수량·체결가·사유를 표시한다', () => {
    queryMock.mockReturnValue({
      ...base, items: [{ ruleKey: 'a', direction: 'BUY', kstTradeDate: '2026-10-18', status: 'SKIPPED', skipReason: 'CONDITION_NOT_MET', detail: null, referencePrice: 86.5, quantity: 3, order: { id: 'o1', status: 'FILLED', filledPrice: 87.4 } }],
    })
    const { container } = render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    const card = within(container.querySelector('.p-4.lg\\:hidden') as HTMLElement)
    expect(card.queryByText('$86.50')).not.toBeInTheDocument() // 기준가는 표시하지 않는다
    expect(card.getByText(testLabelOf('dcaExecutionStatuses', 'SKIPPED'))).toBeInTheDocument() // 실행 상태 배지
    expect(card.getByText('3주')).toBeInTheDocument()
    expect(card.getByText('$87.40')).toBeInTheDocument() // 체결가 칸은 상태 라벨 없이 가격만
    expect(card.getByText('매일')).toBeInTheDocument() // 금액 요약 없이 주기만
    expect(card.getByText('규칙').nextElementSibling).toHaveTextContent('-') // 조건이 없으면 '-'
    expect(card.getByText(testLabelOf('dcaSkipReasons', 'CONDITION_NOT_MET'))).toBeInTheDocument()
  })
  it('모바일 카드: 조건이 있으면 조건, 체결가가 없으면 주문 상태, 주문이 없으면 -', () => {
    const withCondition = { ...rule, conditions: [{ indicator: 'RSI', operator: 'LTE', threshold: 30 }] } as DcaRule
    queryMock.mockReturnValue({
      ...base, items: [
        { ruleKey: 'a', direction: 'BUY', kstTradeDate: '2026-10-18', status: 'ORDERED', skipReason: null, detail: null, referencePrice: 100, quantity: 1, order: { id: 'o1', status: 'SUBMITTED' } },
        { ruleKey: 'gone', direction: 'SELL', kstTradeDate: '2026-10-17', status: 'SKIPPED', skipReason: null, detail: null, referencePrice: 100, quantity: null, order: null },
      ],
    })
    const { container } = render(<DcaExecutionHistory strategyId="d1" rules={[withCondition]} />)
    const [ordered, skipped] = [...(container.querySelector('.p-4.lg\\:hidden') as HTMLElement).querySelectorAll('dl')].map((dl) => dl.parentElement!)
    expect(within(ordered).getByText(/RSI\(14\) 30/)).toBeInTheDocument()
    expect(within(ordered).getByText('체결가').nextElementSibling).toHaveTextContent(testLabelOf('orderStatuses', 'SUBMITTED'))
    expect(within(skipped).getByText('체결가').nextElementSibling).toHaveTextContent('-')
  })

  it('방향·규칙 필터 선택을 훅 인자에 반영한다', async () => {
    queryMock.mockReturnValue({ ...base, items: [row], })
    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    await selectOption('방향', '매도')
    await waitFor(() => expect(queryMock).toHaveBeenLastCalledWith('d1', expect.objectContaining({ direction: 'SELL', ruleKey: undefined, size: 10 }), { enabled: true }))
    await selectOption('규칙', '매일')
    await waitFor(() => expect(queryMock).toHaveBeenLastCalledWith('d1', expect.objectContaining({ direction: 'SELL', ruleKey: 'a' }), { enabled: true }))
  }, 15000)

  it('부분 체결은 체결/주문 수량을 함께 보여 준다', () => {
    queryMock.mockReturnValue({ ...base, items: [{ ...row, order: { id: 'o1', status: 'PARTIALLY_FILLED', filledQuantity: 1, filledPrice: 87.4 } }], })
    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    expect(table().getByText('/3주')).toBeInTheDocument()
  })

  it('빈 결과 문구: 기본 7일 창은 기간, 전체는 회차 없음, 방향·규칙 필터는 조건', async () => {
    queryMock.mockReturnValue({ ...base, items: [], })
    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    expect(screen.getByText('해당 기간에 실행 이력이 없습니다.')).toBeInTheDocument() // 기본 기간은 7일
    fireEvent.click(screen.getByRole('button', { name: '전체' }))
    expect(screen.getByText('아직 실행된 회차가 없습니다.')).toBeInTheDocument()
    await selectOption('방향', '매수')
    expect(screen.getByText('조건에 맞는 실행 이력이 없습니다.')).toBeInTheDocument()
  }, 15000)
})

// 모바일·PC 필터가 함께 DOM에 있어 첫 인스턴스를 쓴다
async function selectOption(label: string, option: string) {
  const user = userEvent.setup()
  await user.click(screen.getAllByLabelText(label)[0])
  await user.click(await screen.findByRole('option', { name: option }))
}
