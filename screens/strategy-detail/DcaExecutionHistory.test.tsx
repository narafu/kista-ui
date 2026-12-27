import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderApp as render } from '@testing/renderApp'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { DcaExecution } from '@domains/strategy/model/types'
import { dcaExecution, dcaRule } from '@domains/strategy/model/fixtures'
import { testLabelOf } from '@domains/meta/__fixtures__/testMeta'
import { mockApi } from '@testing/mockApi'
import { DcaExecutionHistory } from './DcaExecutionHistory'

const rule = dcaRule({ frequency: 'DAILY', nextExecution: null })
const row = dcaExecution()

// 실행 이력 첫 페이지를 돌려준다. 커서가 실린 요청(더 보기)에는 빈 마지막 페이지를 준다
function serve(items: DcaExecution[], { hasMore = false } = {}) {
  return mockApi({
    'GET /api/trading-cycles/{id}/dca-executions': (req) =>
      req.query.get('cursor') ? { items: [], hasMore: false } : { items, hasMore, nextCursor: hasMore ? 'c1' : null },
  })
}

const table = () => within(screen.getByRole('region', { name: '회차별 실행 이력 표' }))
// 첫 응답 전에는 표 대신 스켈레톤을 그린다
const loaded = () => screen.findByRole('region', { name: '회차별 실행 이력 표' })

afterEach(() => window.history.replaceState(null, '', '/')) // 필터는 주소에 남는다

describe('DcaExecutionHistory', () => {
  it('더 보기는 hasMore일 때만 보이고 누르면 다음 페이지를 요청한다', async () => {
    const { requests } = serve([row], { hasMore: true })
    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    fireEvent.click(await screen.findByRole('button', { name: '더 보기' }))
    await waitFor(() => expect(requests).toHaveLength(2))
    expect(requests[0]).toMatchObject({ path: '/api/trading-cycles/d1/dca-executions' })
    expect(requests[0].query.get('size')).toBe('10')
    expect(requests[1].query.get('cursor')).toBe('c1')
  })

  it('기본 기간 프리셋(7일)은 range 코드만 싣고 from/to는 싣지 않는다', async () => {
    const { requests } = serve([row])
    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    await waitFor(() => expect(requests).toHaveLength(1))
    const query = requests[0].query
    expect(query.get('range')).toBe('LAST_7_DAYS')
    expect(query.has('from')).toBe(false)
    expect(query.has('to')).toBe(false)
  })

  it('다음 페이지가 없으면 더 보기를 그리지 않는다', async () => {
    serve([row])
    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    await loaded()
    expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
  })

  it('PC 표는 기준가 열 없이 수량·체결가 뒤 맨 오른쪽에 사유를 둔다', async () => {
    serve([row])
    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    await loaded()
    const heads = table().getAllByRole('columnheader').map((h) => h.textContent)
    expect(heads).toEqual(['날짜', '방향', '주기', '규칙', '상태', '수량', '체결가', '사유'])
  })

  it('같은 날 규칙별 행을 모두 보여주고 삭제된 규칙은 방향 배지와 함께 표시한다', async () => {
    const x = dcaExecution({ ruleKey: 'x', direction: 'SELL', status: 'SKIPPED', skipReason: 'INSUFFICIENT_HOLDINGS', quantity: undefined })
    serve([row, x])
    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    await loaded()
    const rows = table().getAllByRole('row').filter((tr) => tr.querySelector('td')) // 머리글 행 제외
    expect(rows).toHaveLength(2)
    expect([...rows[0].querySelectorAll('td')].slice(0, 3).map((c) => c.textContent)).toEqual(['매수', '매일', '-'])
    expect(rows[1]).toHaveTextContent('삭제된 규칙')
    expect(rows[1]).toHaveTextContent('매도')
    expect(rows[1]).toHaveTextContent('보유 수량 부족')
  })

  it('응답 순서 그대로 그리고 같은 거래일은 날짜 셀 하나(rowSpan)로 묶는다', async () => {
    const at = (ruleKey: string, kstTradeDate: string) => ({ ...row, ruleKey, kstTradeDate, direction: ruleKey === 'b' ? 'SELL' as const : 'BUY' as const })
    const ruleB = dcaRule({ ...rule, ruleKey: 'b', direction: 'SELL' })
    serve([at('a', '2026-10-01'), at('b', '2026-10-01'), at('gone', '2026-10-01'), at('a', '2026-09-30'), at('b', '2026-09-30')])
    render(<DcaExecutionHistory strategyId="d1" rules={[rule, ruleB]} />)
    await loaded()
    const order = table().getAllByRole('row').filter((tr) => tr.querySelector('td')).map((r) => (r.textContent?.includes('삭제된 규칙') ? '삭제' : (r.querySelectorAll('td')[r.querySelector('td[rowspan]') ? 1 : 0]).textContent))
    expect(order).toEqual(['매수', '매도', '삭제', '매수', '매도'])
    expect(table().getAllByRole('row').filter((tr) => tr.querySelector('th[rowspan]'))).toHaveLength(2)
  })

  it('모바일 카드에 날짜 그룹·규칙·결과·수량·체결가·사유를 표시한다', async () => {
    serve([dcaExecution({ kstTradeDate: '2026-10-18', status: 'SKIPPED', skipReason: 'CONDITION_NOT_MET', referencePrice: 86.5, quantity: 3, order: { id: 'o1', status: 'FILLED', filledPrice: 87.4 } })])
    const { container } = render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    await loaded()
    const card = within(container.querySelector('.p-4.lg\\:hidden') as HTMLElement)
    expect(card.getByText('3주')).toBeInTheDocument()
    expect(card.queryByText('$86.50')).not.toBeInTheDocument() // 기준가는 표시하지 않는다
    expect(card.getByText(testLabelOf('dcaExecutionStatuses', 'SKIPPED'))).toBeInTheDocument() // 실행 상태 배지
    expect(card.getByText('$87.40')).toBeInTheDocument() // 체결가 칸은 상태 라벨 없이 가격만
    expect(card.getByText('매일')).toBeInTheDocument() // 금액 요약 없이 주기만
    expect(card.getByText('규칙').nextElementSibling).toHaveTextContent('-') // 조건이 없으면 '-'
    expect(card.getByText(testLabelOf('dcaSkipReasons', 'CONDITION_NOT_MET'))).toBeInTheDocument()
  })
  it('모바일 카드: 조건이 있으면 조건, 체결가가 없으면 주문 상태, 주문이 없으면 -', async () => {
    const withCondition = dcaRule({ ...rule, conditions: [{ indicator: 'RSI', operator: 'LTE', threshold: 30 }] })
    serve([
      dcaExecution({ kstTradeDate: '2026-10-18', status: 'ORDERED', referencePrice: 100, quantity: 1, order: { id: 'o1', status: 'SUBMITTED' } }),
      dcaExecution({ ruleKey: 'gone', direction: 'SELL', kstTradeDate: '2026-10-17', status: 'SKIPPED', referencePrice: 100, quantity: null, order: null }),
    ])
    const { container } = render(<DcaExecutionHistory strategyId="d1" rules={[withCondition]} />)
    await loaded()
    const mobile = container.querySelector('.p-4.lg\\:hidden') as HTMLElement
    const [ordered, skipped] = [...mobile.querySelectorAll('dl')].map((dl) => dl.parentElement!)
    expect(within(ordered).getByText(/RSI\(14\) 30/)).toBeInTheDocument()
    expect(within(ordered).getByText('체결가').nextElementSibling).toHaveTextContent(testLabelOf('orderStatuses', 'SUBMITTED'))
    expect(within(skipped).getByText('체결가').nextElementSibling).toHaveTextContent('-')
  })

  it('방향·규칙 필터 선택을 요청 쿼리에 반영한다', async () => {
    const { requests } = serve([row])
    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    const last = () => requests.at(-1)!.query
    await selectOption('방향', '매도')
    await waitFor(() => expect(last().get('direction')).toBe('SELL'))
    expect(last().has('ruleKey')).toBe(false)
    expect(last().get('size')).toBe('10')
    await selectOption('규칙', '매일')
    await waitFor(() => expect(last().get('ruleKey')).toBe('a'))
    expect(last().get('direction')).toBe('SELL')
  }, 15000)

  it('고른 필터는 주소에 남아 다시 열어도 유지되고, 전체를 고르면 지운다', async () => {
    const { requests } = serve([row])
    const { unmount } = render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    await selectOption('방향', '매도')
    await selectOption('규칙', '매일')
    await waitFor(() => expect(window.location.search).toBe(`?dcaDirection=SELL&dcaRule=${rule.ruleKey}`))
    unmount()

    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    await loaded()
    expect(requests.at(-1)!.query.get('direction')).toBe('SELL')
    expect(requests.at(-1)!.query.get('ruleKey')).toBe(rule.ruleKey)

    await selectOption('방향', '전체 방향')
    await selectOption('규칙', '전체 규칙')
    await waitFor(() => expect(window.location.search).toBe(''))
  }, 20000)

  it('주소의 모르는 방향과 지워진 규칙은 전체로 읽는다', async () => {
    window.history.replaceState(null, '', '?dcaDirection=NOPE&dcaRule=NOPE')
    const { requests } = serve([row])
    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    await loaded()
    expect(requests[0].query.has('direction')).toBe(false)
    expect(requests[0].query.has('ruleKey')).toBe(false)
  })

  it('부분 체결은 체결/주문 수량을 함께 보여 준다', async () => {
    serve([dcaExecution({ order: { id: 'o1', status: 'PARTIALLY_FILLED', filledQuantity: 1, filledPrice: 87.4 } })])
    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    await loaded()
    expect(table().getByText('/3주')).toBeInTheDocument()
  })

  it('빈 결과 문구: 기본 7일 창은 기간, 전체는 회차 없음, 방향·규칙 필터는 조건', async () => {
    serve([])
    render(<DcaExecutionHistory strategyId="d1" rules={[rule]} />)
    expect(await screen.findByText('해당 기간에 실행 이력이 없습니다.')).toBeInTheDocument() // 기본 기간은 7일
    fireEvent.click(screen.getByRole('button', { name: '전체' }))
    expect(await screen.findByText('아직 실행된 회차가 없습니다.')).toBeInTheDocument()
    await selectOption('방향', '매수')
    expect(await screen.findByText('조건에 맞는 실행 이력이 없습니다.')).toBeInTheDocument()
  }, 15000)
})

// 모바일·PC 필터가 함께 DOM에 있어 첫 인스턴스를 쓴다
async function selectOption(label: string, option: string) {
  const user = userEvent.setup()
  await user.click(screen.getAllByLabelText(label)[0])
  await user.click(await screen.findByRole('option', { name: option }))
}
