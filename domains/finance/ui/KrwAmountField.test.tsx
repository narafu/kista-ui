import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { KrwAmountField, normalizeAmountDigits } from './KrwAmountField'

describe('normalizeAmountDigits', () => {
  it.each([
    ['', ''],
    ['0', '0'],
    ['000', '0'],
    ['007', '7'],
    ['1,234원', '1234'],
    // 서버 상한 999,999,999,999원(12자리)에서 자른다 — 상한 자체는 받는다
    ['999999999999', '999999999999'],
    ['1000000000000', '100000000000'],
  ])('%s → %s', (raw, expected) => {
    expect(normalizeAmountDigits(raw)).toBe(expected)
  })
})

function Harness({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <KrwAmountField aria-label="금액" value={value} onValueChange={setValue} unitId="unit" />
      <output>{value === '' ? '빈 값' : `값 ${value}`}</output>
    </>
  )
}

describe('KrwAmountField', () => {
  it('천 단위 콤마로 보이고 숫자 문자열을 넘긴다. 단위는 접근 설명에 붙는다', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const input = screen.getByRole('textbox', { name: '금액' })

    await user.type(input, '1234567')

    expect(input).toHaveValue('1,234,567')
    expect(screen.getByText('값 1234567')).toBeInTheDocument()
    expect(input).toHaveAttribute('aria-describedby', 'unit')
    expect(input).toHaveAttribute('inputmode', 'numeric')
  })

  it('지우면 빈 값이고, 0을 입력하면 0으로 구분한다', async () => {
    const user = userEvent.setup()
    render(<Harness initial="5000" />)
    const input = screen.getByRole('textbox', { name: '금액' })

    await user.clear(input)
    expect(screen.getByText('빈 값')).toBeInTheDocument()

    await user.type(input, '0')
    expect(input).toHaveValue('0')
    expect(screen.getByText('값 0')).toBeInTheDocument()
  })

  it('12자리(서버 상한 999,999,999,999원)를 넘게 입력해도 12자리까지만 받는다', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const input = screen.getByRole('textbox', { name: '금액' })

    await user.type(input, '12345678901234567')

    expect(screen.getByText('값 123456789012')).toBeInTheDocument()
  })
})
