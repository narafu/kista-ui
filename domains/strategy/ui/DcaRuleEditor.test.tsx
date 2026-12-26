import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MetaProvider } from '@domains/meta/providers/MetaProvider'
import { DcaRuleEditor } from './DcaRuleEditor'
import { buildDcaRuleDefaults, type DcaRuleFormValues } from '../model/dcaRuleSchema'
import { testMeta } from '@domains/meta/__fixtures__/testMeta'

const meta = {
  ...testMeta,
  strategyTypes: [{
    code: 'DCA', label: 'DCA', description: 'DCA', supportedBrokers: [], availableTickers: ['UPRO'], requiresPrivacyBase: false, tickerFixed: false, supportsReverseMode: false, requiresCapitalSharePrice: true,
    divisionCounts: [], orderTypes: ['MOO', 'MOC'], directions: ['BUY', 'SELL'],
    frequencies: ['DAILY', 'WEEKLY', 'MONTHLY'], conditionIndicators: ['AVG_PRICE', 'SMA', 'RSI', 'FEAR_GREED'],
    enabled: true, fields: { ticker: { customizable: true, allowedValues: ['UPRO'], defaultValue: 'UPRO' } },
  }],
}

function renderEditor({ direction = 'BUY', isNew = true, initial }: {
  direction?: DcaRuleFormValues['direction']; isNew?: boolean; initial?: Partial<DcaRuleFormValues>
} = {}) {
  const onDone = vi.fn()
  const onDelete = vi.fn()
  const onCancel = vi.fn()
  render(
    <MetaProvider meta={meta}>
      <DcaRuleEditor initial={{ ...buildDcaRuleDefaults(direction), ...initial }} isNew={isNew}
        onDone={onDone} onDelete={onDelete} onCancel={onCancel} />
    </MetaProvider>,
  )
  return { onDone, onDelete, onCancel }
}

const STOCK_BUY_NOTE = '이 전략의 남은 예수금 기준입니다. 기준가의 105% 지정가로 접수하고, 예수금이 모자라면 지정가를 기준가까지 낮춰 수량을 맞춥니다. 그래도 모자라면 위 설정을 따릅니다. 지정가보다 비싸지면 체결되지 않습니다.'

describe('DcaRuleEditor', () => {
  it('마운트 시 방향 제목(h2)에 포커스', () => {
    renderEditor({ direction: 'SELL' })
    expect(screen.getByRole('heading', { level: 2, name: '매도 규칙' })).toHaveFocus()
  })

  it('매수: 규모 토글 없이 금액만, 부족 시 정책은 달러 라벨, 기본 PARTIAL', () => {
    renderEditor()
    expect(screen.queryByRole('button', { name: '보유 비율 %' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('회차당 금액')).toBeInTheDocument()
    expect(screen.getByText('달러가 부족할 때')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '남은 금액만큼 매수' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '주문 안 함' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText(STOCK_BUY_NOTE)).toBeInTheDocument()
    // 서버 메타가 아직 시장가(MARKET)를 내려도 주식 주문 방식만 보인다
    expect(screen.getByRole('button', { name: 'MOC 종가시장가' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'MARKET(시장가)' })).not.toBeInTheDocument()
  })

  it('매도: 금액/보유 비율 토글, 비율 선택 시 비율 입력과 캡션', () => {
    renderEditor({ direction: 'SELL' })
    expect(screen.getByText('보유가 부족할 때')).toBeInTheDocument()
    expect(screen.getByText('이 전략의 보유 수량에서 이미 낸 매도 주문을 뺀 수량 기준입니다.')).toBeInTheDocument()
    expect(screen.queryByText(STOCK_BUY_NOTE)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '잔량 전부 매도' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '금액' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: '보유 비율 %' }))
    expect(screen.queryByLabelText('회차당 금액')).not.toBeInTheDocument()
    expect(screen.getByLabelText('보유 비율')).toBeInTheDocument()
    expect(screen.getByText('100% = 보유 전량')).toBeInTheDocument()
  })

  it('매도 비율로 완료하면 sizingType·percent·shortfall이 담긴다', async () => {
    const { onDone } = renderEditor({ direction: 'SELL' })
    fireEvent.click(screen.getByRole('button', { name: '보유 비율 %' }))
    fireEvent.change(screen.getByLabelText('보유 비율'), { target: { value: '25' } })
    fireEvent.click(screen.getByRole('button', { name: '주문 안 함' }))
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ sizingType: 'HOLDING_PERCENT', percent: 25, shortfall: 'REJECT' })))
  })

  it('완료: 금액이 비면 onDone 미호출·오류 표시, 채우면 onDone(values)', async () => {
    const { onDone } = renderEditor()
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    expect(await screen.findByText('금액을 입력하세요.')).toBeInTheDocument()
    expect(onDone).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('button', { name: '완료' }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ direction: 'BUY', amount: 300, sizingType: 'AMOUNT' })))
  })

  it('기존 규칙이면 규칙 삭제 버튼 → onDelete, 새 규칙이면 없음', () => {
    const { onDelete } = renderEditor({ isNew: false, initial: { ruleKey: 'a', amount: 100 } })
    fireEvent.click(screen.getByRole('button', { name: '규칙 삭제' }))
    expect(onDelete).toHaveBeenCalledTimes(1)
  })

  it('새 규칙이면 규칙 삭제 버튼이 없다', () => {
    renderEditor()
    expect(screen.queryByRole('button', { name: '규칙 삭제' })).not.toBeInTheDocument()
  })

  it('고친 것이 없으면 이전은 바로 onCancel, 위쪽 ← 규칙 목록 링크는 없다', () => {
    const { onCancel } = renderEditor()
    expect(screen.queryByRole('button', { name: '← 규칙 목록' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '이전' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('고친 내용이 있으면 이전을 누를 때 버릴지 묻는다', async () => {
    const { onCancel } = renderEditor()
    fireEvent.change(screen.getByLabelText('회차당 금액'), { target: { value: '999' } })
    fireEvent.click(screen.getByRole('button', { name: '이전' }))
    expect(onCancel).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('button', { name: '버리기' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('실행 시점이 주기보다 위에 온다', () => {
    renderEditor()
    const orderType = screen.getByText('주문 방식')
    const frequency = screen.getByText('주기')
    expect(orderType.compareDocumentPosition(frequency) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
