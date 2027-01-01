import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DcaRule, Strategy } from '@domains/strategy/model/types'
import { dcaExecution, dcaRule, strategy as buildStrategy } from '@domains/strategy/model/fixtures'
import { fmtDate, todayKst } from '@shared/lib/format/date'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { DcaStrategyDetail } from './DcaStrategyDetail'

const rule: DcaRule = dcaRule({ ruleKey: 'r1', conditions: [{ indicator: 'RSI', operator: 'LTE', threshold: 35 }] })
const strategy: Strategy = buildStrategy({
  id: 'd1', type: 'DCA', ticker: 'UPRO',
  dca: { rules: [rule], currentHoldings: 3, avgPrice: 80 },
})
function renderDetail(s: Strategy = strategy) {
  return renderApp(<DcaStrategyDetail accountId="a1" broker="TOSS" strategy={s} />)
}

// 한 테스트에 한 번 — 현재가·회차 실행 이력·잔고 이력(StrategyTradesTab)
function serve() {
  return mockApi({
    'GET /api/accounts/{accountId}/prices': { prices: [{ ticker: 'UPRO', price: 100 }] },
    'GET /api/trading-cycles/{id}/dca-executions': {
      hasMore: false,
      items: [
        dcaExecution({ ruleKey: 'r1', direction: 'BUY', kstTradeDate: '2026-09-30', status: 'ORDERED', quantity: 3, order: { id: 'o1', status: 'FILLED', filledQuantity: 3, filledPrice: 87.4 } }),
        dcaExecution({ ruleKey: 'gone', direction: 'SELL', kstTradeDate: '2026-08-29', status: 'SKIPPED', skipReason: 'CONDITION_NOT_MET', detail: 'RSI(14) 48.20 > 35', referencePrice: 86.5, quantity: undefined }),
      ],
    },
    'GET /api/trading-cycles/{id}/history': { items: [], hasMore: false },
  })
}

// 규칙 카드의 라벨(dt)에 딸린 값(dd)
const ruleSummary = () => screen.getByTestId('rule-summary')
const ruleFooter = () => screen.getByTestId('rule-footer')
const ruleField = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling as HTMLElement
// 요약 카드 칸 — 라벨 p → 칸
const tile = (label: string) => screen.getByText(label, { selector: 'p' }).parentElement!

describe('DcaStrategyDetail', () => {
  it('예수금: 원장 예수금을 계좌 통화로, 모르면 -', async () => {
    serve()
    const { unmount } = renderDetail({ ...strategy, ledgerDeposit: 1500 })
    expect(tile('예수금')).toHaveTextContent('$1,500.00')
    unmount()
    renderDetail()
    expect(tile('예수금')).toHaveTextContent('-')
  })
  it('주식: prices 현재가로 평가금액·수익률을 계산한다', async () => {
    serve()
    renderDetail()
    expect(await screen.findByText('+25.0%')).toBeInTheDocument()
    expect(screen.getByText('보유 3주 · 평단가 $80.00')).toBeInTheDocument()
    expect(screen.getAllByText('$300.00').length).toBeGreaterThan(0) // 보유 타일 + 규칙 금액
    expect(screen.queryByText('이 전략 체결 기준')).not.toBeInTheDocument()
  })
  it('currentHoldings·평단가가 null이면 보유 값은 모두 -', async () => {
    serve()
    renderDetail({ ...strategy, dca: { rules: [rule], currentHoldings: null, avgPrice: null } })
    expect(screen.getByTestId('strategy-summary')).toHaveTextContent('평가금액-보유 - · 평단가 -')
  })
  it('규칙 카드: 요약·조건·부족 정책·다음 판정, 옛 방향 타일·설정 그리드·추가 조건 카드는 없다', async () => {
    serve()
    renderDetail()
    const card = screen.getByRole('heading', { name: '규칙' }).parentElement!.parentElement!
    expect(within(card).getByText('$300.00')).toBeInTheDocument()
    // 주기·주문 방식은 배지 옆 요약 한 줄, 조건은 라벨 행이다
    expect(ruleSummary()).toHaveTextContent('매월 말일 · MOC')
    expect(within(card).getByText('매수')).toBeInTheDocument()
    expect(ruleField('조건')).toHaveTextContent('RSI(14) 35 이하')
    expect(ruleField('잔고 부족 시')).toHaveTextContent('잔량')
    expect(ruleFooter()).toHaveTextContent(`다음 판정 ${fmtDate('2026-10-31')} · 최근 -`)
    expect(within(card).queryByText('방향')).not.toBeInTheDocument()
    expect(screen.queryByTestId('dca-config-grid')).not.toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['규칙', '회차별 실행 이력', '잔고 이력', '전략 운영'])
  })
  it('규칙 카드: 최근 결과는 skip 사유만, 조건 없음 문구', async () => {
    serve()
    const r = { ...rule, conditions: [], shortfall: 'REJECT' as const, lastExecution: { kstTradeDate: '2026-10-21', status: 'SKIPPED', skipReason: 'CONDITION_NOT_MET' } }
    renderDetail({ ...strategy, dca: { ...strategy.dca!, rules: [r] } })
    expect(ruleFooter()).toHaveTextContent(`다음 판정 ${fmtDate('2026-10-31')} · 최근 조건 미충족`)
    expect(ruleFooter()).not.toHaveTextContent('건너뜀')
    expect(screen.getByText('조건 없이 매 회차 주문')).toBeInTheDocument()
    expect(ruleField('잔고 부족 시')).toHaveTextContent('주문 안 함')
  })
  it('규칙 카드: 주문된 최근 결과는 상태 라벨을 보여 준다', async () => {
    serve()
    renderDetail({ ...strategy, dca: { ...strategy.dca!, rules: [{ ...rule, lastExecution: { kstTradeDate: '2026-10-21', status: 'ORDERED', skipReason: null } }] } })
    expect(ruleFooter()).toHaveTextContent('최근 주문됨')
  })
  it('규칙 카드: 매도 규칙은 주식이어도 보유 부족 정책을 보여 준다', async () => {
    serve()
    renderDetail({ ...strategy, dca: { ...strategy.dca!, rules: [{ ...rule, direction: 'SELL' }] } })
    expect(ruleField('보유 부족 시')).toHaveTextContent('잔량')
  })
  it('nextExecution이 null이면 미정', async () => {
    serve()
    renderDetail({ ...strategy, dca: { ...strategy.dca!, rules: [{ ...rule, nextExecution: null }] } })
    expect(ruleFooter()).toHaveTextContent('다음 판정 미정')
  })
  it('일시중지면 다음 판정 날짜 대신 일시중지 중을 보여 준다', async () => {
    serve()
    renderDetail({ ...strategy, status: 'PAUSED' })
    expect(ruleFooter()).toHaveTextContent('다음 판정 일시중지 중 · 최근 -')
    expect(ruleFooter()).not.toHaveTextContent(fmtDate('2026-10-31'))
  })
  it('요약 카드: 가장 이른 다음 판정일과 시작일, 일시중지면 날짜 대신 일시중지 중', async () => {
    serve()
    const later = { ...rule, ruleKey: 'r2', nextExecution: { ...rule.nextExecution!, kstTradeDate: '2026-11-30' } }
    const s = { ...strategy, startDate: '2026-12-06', dca: { ...strategy.dca!, rules: [later, rule] } }
    const { unmount } = renderDetail(s)
    expect(tile('다음 판정일')).toHaveTextContent('2026. 10. 31.')
    expect(tile('다음 판정일')).toHaveTextContent('시작일 2026. 12. 6.')
    unmount()
    renderDetail({ ...s, status: 'PAUSED' })
    expect(tile('다음 판정일')).toHaveTextContent('일시중지 중')
  })
  it('공포탐욕지수 조건은 (CNN) 출처를 붙인다', async () => {
    serve()
    const fg = { indicator: 'FEAR_GREED' as const, operator: 'LTE' as const, threshold: 20 }
    renderDetail({ ...strategy, dca: { ...strategy.dca!, rules: [{ ...rule, conditions: [fg] }] } })
    expect(ruleField('조건')).toHaveTextContent(/공포탐욕지수\(CNN\) 20/)
  })
  it('회차 이력: 건너뜀 사유·detail (결과 열 없음)', async () => {
    serve()
    renderDetail()
    const region = await screen.findByRole('region', { name: '회차별 실행 이력 표' })
    expect(within(region).getByText('조건 미충족')).toBeInTheDocument()
    expect(within(region).getByText('RSI(14) 48.20 > 35')).toBeInTheDocument()
    expect(region).toHaveAttribute('tabindex', '0')
  })
  it('회차 이력 표: 방향·주기·규칙(조건)을 칸으로 나누고, 삭제된 규칙은 주기 자리에 표시·조건은 -', async () => {
    serve()
    renderDetail()
    const region = await screen.findByRole('region', { name: '회차별 실행 이력 표' })
    const [ordered, skipped] = within(region).getAllByRole('row').filter((tr) => tr.querySelector('td')) // 머리글 행 제외
    const cells = (row: HTMLElement) => within(row).getAllByRole('cell').map((c) => c.textContent)
    expect(cells(ordered).slice(0, 3)).toEqual(['매수', '매월 말일', 'RSI(14) 35 이하'])
    expect(cells(skipped).slice(0, 3)).toEqual(['매도', '삭제된 규칙', '-'])
  })
  it('dca가 없어도 이력·일시중지 버튼을 렌더하고 규칙 카드는 없다', async () => {
    serve()
    renderDetail({ ...strategy, dca: undefined })
    expect(await screen.findByRole('region', { name: '회차별 실행 이력 표' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '일시중지' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '규칙' })).not.toBeInTheDocument()
  })
  it('일시중지 상태와 시작 예정을 배지로 보여주고, 정상 상태면 배지가 없다', async () => {
    serve()
    const { unmount } = renderDetail()
    expect(screen.getByTestId('strategy-status-group')).toBeEmptyDOMElement()
    unmount()
    const [y, m, d] = todayKst().split('-').map(Number)
    const future = `${y + 1}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    renderDetail({ ...strategy, status: 'PAUSED', startDate: future })
    const group = screen.getByTestId('strategy-status-group')
    expect(group).toHaveTextContent('일시중지')
    expect(group).toHaveTextContent('시작예정')
  })
})
