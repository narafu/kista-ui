import type { Schema } from '@shared/lib/api-schema'
import type { operations } from '@shared/lib/api-types'

// 응답 orderType은 공용 enum 전체다 — PRIVACY 기준 주문은 LOC·MOC·LIMIT만 쓰며 선택지(PRIVACY_ORDER_TYPES)와 폼 검증이 그 부분집합을 지킨다
export type AdminPrivacyOrder = Schema<'AdminPrivacyBaseOrderLine'>

export type AdminPrivacyBase = Schema<'AdminPrivacyBaseResponse'>

export type AdminPrivacyOrderRequest = Schema<'PlannedOrder'>

// POST /api/admin/privacy-trade-bases — 기존 FIDA 수신 로직 재사용. 동일 (releaseDate, ticker)에
// 내용까지 같으면 200(멱등), 다르면 409, 신규면 201.
export type AdminPrivacyBaseCreateRequest = Schema<'FidaOrderRequest'>

// PATCH /api/admin/privacy-trade-bases/{id} — 4개 필드 전체 교체(부분 아님).
export type AdminPrivacyBaseUpdateRequest = Schema<'PrivacyBaseUpdateRequest'>

// PATCH /api/admin/privacy-trade-bases/{baseId}/orders/{orderId} — BUY는 quantity null 불가.
export type AdminPrivacyOrderUpdateRequest = Schema<'PrivacyOrderUpdateRequest'>

// POST /api/admin/privacy-trade-bases/{baseId}/orders — BUY는 quantity null 불가.
export type AdminPrivacyOrderCreateRequest = Schema<'PrivacyOrderAddRequest'>

// BUY는 서버가 quantity null을 거부(400)하므로 등록/추가/수정 폼이 선제 검증할 때 공유한다.
export function orderRequiresQuantity(direction: AdminPrivacyOrder['direction']): boolean {
  return direction === 'BUY'
}

type ListBasesQuery = NonNullable<operations['listBases']['parameters']['query']>

export interface AdminPrivacyBasesQueryParams {
  range?: ListBasesQuery['range']
  from?: string
  to?: string
  sinceYearlyReset?: boolean
  size?: number
}
