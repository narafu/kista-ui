import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useForm } from 'react-hook-form'
import { describe, expect, it } from 'vitest'
import { MetaProvider } from '@domains/meta/providers/MetaProvider'
import { DcaSettingsSection, DcaSizingSection } from './DcaSettingsSection'
import { buildDcaRuleDefaults, type DcaRuleFormValues } from '../model/dcaRuleSchema'
import { testMeta } from '@domains/meta/__fixtures__/testMeta'

function Harness({ defaults, backtest }: { defaults?: Partial<DcaRuleFormValues>; backtest?: boolean }) {
  const form = useForm<DcaRuleFormValues>({ defaultValues: { ...buildDcaRuleDefaults('BUY'), ...defaults } })
  return (
    <MetaProvider meta={testMeta}>
      <DcaSettingsSection form={form} orderTypes={['MOO', 'MOC']} frequencies={['DAILY', 'WEEKLY', 'MONTHLY']} />
      <DcaSizingSection form={form} backtest={backtest} />
    </MetaProvider>
  )
}

describe('DcaSettingsSection', () => {
  it('MONTHLY면 날짜 셀렉트, WEEKLY로 바꾸면 요일 셀렉트', () => {
    render(<Harness defaults={{ frequency: 'MONTHLY', dayOfMonth: 'LAST' }} />)
    expect(screen.getByRole('combobox', { name: '실행 날짜' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '매주' }))
    expect(screen.getByRole('combobox', { name: '실행 요일' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: '실행 날짜' })).not.toBeInTheDocument()
  })
  it('29~31일 선택 시 말일 보정 캡션', () => {
    render(<Harness defaults={{ frequency: 'MONTHLY', dayOfMonth: '31' }} />)
    expect(screen.getByText('해당 날짜가 없는 달은 말일에 실행')).toBeInTheDocument()
  })
  it('전략 원장 기준 안내는 실전략에만, 지정가 안내는 백테스트에도 보인다', () => {
    const { unmount } = render(<Harness />)
    expect(screen.getByText('이 전략의 남은 예수금 기준입니다. 기준가의 105% 지정가로 접수하고, 예수금이 모자라면 지정가를 기준가까지 낮춰 수량을 맞춥니다. 그래도 모자라면 위 설정을 따릅니다. 지정가보다 비싸지면 체결되지 않습니다.')).toBeInTheDocument()
    unmount()
    render(<Harness backtest />)
    expect(screen.getByText('기준가의 105% 지정가로 접수하고, 예수금이 모자라면 지정가를 기준가까지 낮춰 수량을 맞춥니다. 그래도 모자라면 위 설정을 따릅니다. 지정가보다 비싸지면 체결되지 않습니다.')).toBeInTheDocument()
  })
  it('요일·날짜가 미국 거래일 기준이고, 휴장이면 앞당겨질 수 있음을 알린다(매일은 고를 날이 없다)', () => {
    render(<Harness defaults={{ frequency: 'MONTHLY', dayOfMonth: 'LAST' }} />)
    const note = '날짜는 미국 거래일 기준입니다. 휴장일이면 같은 달 안의 다음 거래일에, 남은 거래일이 없으면 직전 거래일에 실행합니다.'
    expect(screen.getByText(note)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '매주' }))
    expect(screen.getByText('요일은 미국 거래일 기준입니다. 휴장일이면 같은 주 안의 다음 거래일에, 남은 거래일이 없으면 직전 거래일에 실행합니다.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '매일' }))
    expect(screen.queryByText(/미국 거래일 기준입니다/)).not.toBeInTheDocument()
  })
  it('방향 선택 UI가 없다(방향은 편집 화면 제목이 보여 준다)', () => {
    render(<Harness />)
    expect(screen.queryByRole('button', { name: '매수' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '매도' })).not.toBeInTheDocument()
  })

  it('주식 WEEKLY는 평일만 보여주고 금액은 USD다', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: '매주' }))
    await user.click(screen.getByRole('combobox', { name: '실행 요일' }))
    expect(await screen.findByRole('option', { name: '금요일' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: '토요일' })).not.toBeInTheDocument()
    expect(screen.queryByRole('option', { name: '일요일' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('회차당 금액')).toHaveAttribute('inputmode', 'decimal')
    expect(screen.getByText('USD')).toBeInTheDocument()
    expect(screen.getByText('주문 방식')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: '실행 시각' })).not.toBeInTheDocument()
  })
})
