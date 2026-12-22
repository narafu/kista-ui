import { z } from 'zod'
import { orderRequiresQuantity } from '@domains/admin/privacy/model/types'
import { PRIVACY_ORDER_DIRECTIONS, PRIVACY_ORDER_TYPES } from '@domains/admin/privacy/model/options'
import type { AdminPrivacyOrderRequest } from '@domains/admin/privacy/model/types'

// 주문 한 행의 폼 값(숫자도 입력 문자열 그대로). BUY는 quantity 필수 — 서버가 400으로 거부하므로 선제 차단.
export const privacyOrderSchema = z.object({
  direction: z.enum(PRIVACY_ORDER_DIRECTIONS),
  orderType: z.enum(PRIVACY_ORDER_TYPES),
  price: z.string(),
  quantity: z.string(),
}).superRefine((o, ctx) => {
  if (o.price === '' || Number(o.price) <= 0) ctx.addIssue({ code: 'custom', path: ['price'], message: '가격은 0보다 커야 합니다.' })
  if (o.quantity === '') {
    if (orderRequiresQuantity(o.direction)) ctx.addIssue({ code: 'custom', path: ['quantity'], message: '매수 주문은 수량이 필요합니다.' })
  } else if (!isWholeAtLeast(o.quantity, 1)) {
    // 서버 수량은 정수다 — 소수는 400으로 거절된다
    ctx.addIssue({ code: 'custom', path: ['quantity'], message: '수량은 1 이상의 정수여야 합니다.' })
  }
})

/** 입력 문자열이 min 이상의 정수인지 — 보유·수량처럼 서버 타입이 정수인 칸에 쓴다 */
export const isWholeAtLeast = (value: string, min: number) => {
  const n = Number(value)
  return value.trim() !== '' && Number.isInteger(n) && n >= min
}

export type PrivacyOrderDraft = z.input<typeof privacyOrderSchema>

// FIDA는 항상 LIMIT을 보내고 서버는 LIMIT만 마감 30분 전 주문(LIMIT_VWAP)으로 바꾼다 — 다른 유형으로 등록하면 뒤이은 FIDA 전송이 409가 된다
export const newOrderDraft = (): PrivacyOrderDraft => ({ direction: 'BUY', orderType: 'LIMIT', price: '', quantity: '' })

export const toOrderRequest = (o: PrivacyOrderDraft): AdminPrivacyOrderRequest => ({
  direction: o.direction,
  orderType: o.orderType,
  price: Number(o.price),
  quantity: o.quantity === '' ? null : Number(o.quantity),
})
