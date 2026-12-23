import { fireEvent, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { FormProvider, useForm, type UseFormReturn } from 'react-hook-form'
import { describe, expect, it } from 'vitest'
import type { StrategyFormValues } from '../model/strategyFormSchema'
import { InitialHoldingsSection } from './InitialHoldingsSection'

function getInputByLabelText(labelText: string) {
  return screen.getByLabelText(labelText) as HTMLInputElement
}

type Form = UseFormReturn<StrategyFormValues>
let form: Form

// 섹션은 폼 컨텍스트의 initialAvgPrice·initialHoldings를 읽고 쓴다
function Harness({ props = {}, values = {}, errors = {} }: {
  props?: Partial<React.ComponentProps<typeof InitialHoldingsSection>>
  values?: Partial<Record<'initialAvgPrice' | 'initialHoldings', number | null>>
  errors?: Partial<Record<'initialAvgPrice' | 'initialHoldings', string>>
}) {
  const f = useForm<StrategyFormValues>({
    defaultValues: { type: 'INFINITE', ticker: 'TQQQ', initialAvgPrice: null, initialHoldings: null, ...values },
  })
  form = f
  useEffect(() => {
    for (const [name, message] of Object.entries(errors)) f.setError(name as 'initialHoldings', { message })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return <FormProvider {...f}><InitialHoldingsSection loading={false} {...props} /></FormProvider>
}

describe('InitialHoldingsSection', () => {
  it('links the pair error to both inputs', () => {
    const msg = '평단가를 입력하면 수량은 0보다 커야 합니다.'
    render(<Harness props={{ error: msg }} />)

    const errorId = screen.getByText(msg).id
    for (const label of ['평단가', '수량']) {
      const input = getInputByLabelText(label)
      expect(input).toHaveAttribute('aria-invalid', 'true')
      expect(input.getAttribute('aria-describedby')).toContain(errorId)
    }
  })

  it('parses decimal input for avg price into initialAvgPrice', () => {
    render(<Harness />)
    fireEvent.change(getInputByLabelText('평단가'), { target: { value: '3000.5' } })
    expect(form.getValues('initialAvgPrice')).toBe(3000.5)
  })

  it('parses decimal input for quantity into initialHoldings', () => {
    render(<Harness />)
    fireEvent.change(getInputByLabelText('수량'), { target: { value: '10' } })
    expect(form.getValues('initialHoldings')).toBe(10)
  })

  it('clears avg price when input is emptied', () => {
    render(<Harness values={{ initialAvgPrice: 1000 }} />)
    fireEvent.change(getInputByLabelText('평단가'), { target: { value: '' } })
    expect(form.getValues('initialAvgPrice')).toBeNull()
  })

  it('normalizes leading zero numeric input for quantity', () => {
    render(<Harness />)
    const quantityInput = getInputByLabelText('수량')
    fireEvent.focus(quantityInput)
    fireEvent.change(quantityInput, { target: { value: '0100' } })
    expect(form.getValues('initialHoldings')).toBe(100)
  })

  it('renders empty avg price and quantity by default', () => {
    render(<Harness />)
    expect(getInputByLabelText('평단가')).toHaveValue('')
    expect(getInputByLabelText('수량')).toHaveValue('')
  })

  it('disables both inputs when loading is true', () => {
    render(<Harness props={{ loading: true }} />)
    expect(getInputByLabelText('평단가')).toBeDisabled()
    expect(getInputByLabelText('수량')).toBeDisabled()
  })

  it('prop이 없으면 기존 USD·주 단위', () => {
    render(<Harness />)
    expect(screen.getByText('USD')).toBeInTheDocument()
    expect(screen.getByText('주')).toBeInTheDocument()
  })

  it('평단가·수량 오류를 각 입력칸 아래에 함께 보여 주고 입력칸에 연결한다', () => {
    render(<Harness errors={{ initialAvgPrice: '평단가 오류', initialHoldings: '수량 오류' }} />)
    expect(getInputByLabelText('평단가')).toHaveAttribute('aria-invalid', 'true')
    expect(getInputByLabelText('평단가')).toHaveAccessibleDescription('USD 평단가 오류 이미 보유한 종목이 있을 때만 입력하세요.')
    expect(getInputByLabelText('수량')).toHaveAttribute('aria-invalid', 'true')
    expect(getInputByLabelText('수량')).toHaveAccessibleDescription('주 수량 오류 이미 보유한 종목이 있을 때만 입력하세요.')
  })

  it('오류가 없으면 aria-invalid를 달지 않는다', () => {
    render(<Harness errors={{ initialHoldings: '수량 오류' }} />)
    expect(getInputByLabelText('평단가')).not.toHaveAttribute('aria-invalid')
    expect(getInputByLabelText('평단가')).toHaveAccessibleDescription('USD 이미 보유한 종목이 있을 때만 입력하세요.')
  })
})
