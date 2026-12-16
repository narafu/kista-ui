import { describe, expect, it } from 'vitest'
import type { z } from 'zod'
import { createInjectCapitalFormSchema, createWithdrawCapitalFormSchema } from './capitalFormSchema'

const issues = (schema: z.ZodType, v: unknown) => {
  const r = schema.safeParse(v)
  return r.success ? [] : r.error.issues.map((i) => [i.path.join('.'), i.message])
}
const empty = { depositAmount: null, shares: null, sharePrice: null }

describe('createInjectCapitalFormSchema', () => {
  it('예수금만·주식만·둘 다 성공', () => {
    const schema = createInjectCapitalFormSchema(true)
    expect(schema.safeParse({ ...empty, depositAmount: 500 }).success).toBe(true)
    expect(schema.safeParse({ ...empty, shares: 3, sharePrice: 40 }).success).toBe(true)
    expect(schema.safeParse({ depositAmount: 500, shares: 3, sharePrice: 40 }).success).toBe(true)
  })

  it('모두 비면 예수금 칸에 오류', () => {
    expect(issues(createInjectCapitalFormSchema(true), empty)).toEqual([['depositAmount', '추가할 예수금이나 주식 수를 입력하세요.']])
  })

  it('매수단가 필수 전략은 주식 수만 주면 매수단가 칸에 오류, 선택 전략은 통과', () => {
    expect(issues(createInjectCapitalFormSchema(true), { ...empty, shares: 3 })).toEqual([['sharePrice', '주식을 추가하려면 매수단가를 입력하세요.']])
    expect(createInjectCapitalFormSchema(false).safeParse({ ...empty, shares: 3 }).success).toBe(true)
  })

  it('매수단가만 주면 주식 수 칸에 오류', () => {
    expect(issues(createInjectCapitalFormSchema(false), { ...empty, sharePrice: 40 })).toEqual([['shares', '추가할 주식 수를 입력하세요.']])
  })

  it('0 이하·소수 주식 수는 칸에서 막는다', () => {
    expect(issues(createInjectCapitalFormSchema(true), { ...empty, depositAmount: 0 })).toContainEqual(['depositAmount', '0보다 크게 입력하세요.'])
    expect(issues(createInjectCapitalFormSchema(true), { ...empty, shares: 1.5, sharePrice: 40 })).toContainEqual(['shares', '올바른 정수를 입력하세요.'])
  })
})

describe('createWithdrawCapitalFormSchema', () => {
  it('예수금만·주식만 성공, 한도를 모르면 상한 검증을 건너뛴다', () => {
    expect(createWithdrawCapitalFormSchema({ ledgerDeposit: 1000 }).safeParse({ amount: 1000, shares: null }).success).toBe(true)
    expect(createWithdrawCapitalFormSchema({ holdings: 10 }).safeParse({ amount: null, shares: 10 }).success).toBe(true)
    expect(createWithdrawCapitalFormSchema().safeParse({ amount: 999999, shares: 999 }).success).toBe(true)
  })

  it('둘 다 비면 예수금 칸에 오류', () => {
    expect(issues(createWithdrawCapitalFormSchema(), { amount: null, shares: null })).toEqual([['amount', '인출할 예수금이나 주식 수를 입력하세요.']])
  })

  it('장부 예수금·보유 수량을 넘으면 한도 문구, 계좌 통화로 표기한다', () => {
    expect(issues(createWithdrawCapitalFormSchema({ ledgerDeposit: 1234.5 }), { amount: 1234.51, shares: null })).toEqual([['amount', '장부 예수금 $1,234.50 이하로 입력하세요.']])
    expect(issues(createWithdrawCapitalFormSchema({ ledgerDeposit: 15000, currency: 'KRW' }), { amount: 15001, shares: null })).toEqual([['amount', '장부 예수금 15,000원 이하로 입력하세요.']])
    expect(issues(createWithdrawCapitalFormSchema({ holdings: 20 }), { amount: null, shares: 21 })).toEqual([['shares', '보유 수량 20주 이하로 입력하세요.']])
  })

  it('전량 인출 불가 전략(VR)은 보유 수량 전부를 막는다', () => {
    expect(issues(createWithdrawCapitalFormSchema({ holdings: 20, keepOneShare: true }), { amount: null, shares: 20 }))
      .toEqual([['shares', '보유 주식을 모두 인출할 수 없습니다. 1주 이상 남겨 주세요.']])
    expect(createWithdrawCapitalFormSchema({ holdings: 20, keepOneShare: true }).safeParse({ amount: null, shares: 19 }).success).toBe(true)
  })
})
