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
  it('전략 원장 기준 안내는 실전략에만, 105% 안내는 백테스트에도 보인다', () => {
    const { unmount } = render(<Harness />)
    expect(screen.getByText('이 전략의 남은 예수금 기준입니다. 가격 변동에 대비해 주문 금액의 약 105%가 필요합니다.')).toBeInTheDocument()
    unmount()
    render(<Harness backtest />)
    expect(screen.getByText('가격 변동에 대비해 주문 금액의 약 105%가 필요합니다.')).toBeInTheDocument()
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
