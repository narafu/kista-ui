import { fireEvent, render, screen } from '@testing-library/react'
import { FormProvider, useForm, type UseFormReturn } from 'react-hook-form'
import { describe, expect, it } from 'vitest'
import { todayKst } from '@shared/lib/format/date'
import type { StrategyFormValues } from '../model/strategyFormSchema'
import { ScheduledStartSection } from './ScheduledStartSection'

let form: UseFormReturn<StrategyFormValues>

function Harness({ value, loading = false }: { value: string | null; loading?: boolean }) {
  const f = useForm<StrategyFormValues>({ defaultValues: { type: 'INFINITE', ticker: 'TQQQ', scheduledStartDate: value } })
  form = f
  return <FormProvider {...f}><ScheduledStartSection loading={loading} /></FormProvider>
}

describe('ScheduledStartSection', () => {
  it('renders a required date input with min set to today', () => {
    render(<Harness value={todayKst()} />)

    const input = screen.getByLabelText('시작예정일') as HTMLInputElement
    expect(input).toHaveAttribute('min', todayKst())
    expect(input).toBeRequired()
    expect(input).toHaveValue(todayKst())
  })

  it('writes the selected date to scheduledStartDate', () => {
    render(<Harness value={null} />)
    fireEvent.change(screen.getByLabelText('시작예정일'), { target: { value: '2026-08-01' } })
    expect(form.getValues('scheduledStartDate')).toBe('2026-08-01')
  })

  it('falls back to today when cleared', () => {
    render(<Harness value="2026-08-01" />)
    fireEvent.change(screen.getByLabelText('시작예정일'), { target: { value: '' } })
    expect(form.getValues('scheduledStartDate')).toBe(todayKst())
  })

  it('필수 표시(*)와 aria-required를 FormField로 단다', () => {
    render(<Harness value={todayKst()} />)
    expect(screen.getByText('*')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByLabelText('시작예정일')).toHaveAttribute('aria-required', 'true')
  })

  it('disables the input when loading', () => {
    render(<Harness value={null} loading />)
    expect(screen.getByLabelText('시작예정일')).toBeDisabled()
  })
})
