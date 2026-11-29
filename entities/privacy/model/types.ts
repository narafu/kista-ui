import type { OrderDirection, OrderType, Schema } from '@shared/lib/api-schema'

// 스펙이 direction·orderType을 string으로 내보내 소비처가 쓰는 union으로 좁힌다(서버 enum 표기 요청 대상: AdminPrivacyBaseOrderLine.direction·orderType)
export type AdminPrivacyOrder = Omit<Schema<'AdminPrivacyBaseOrderLine'>, 'direction' | 'orderType'> & {
  direction: OrderDirection
  // PRIVACY 기준 주문은 LOC·MOC·LIMIT만 쓴다 — 공용 OrderType의 부분집합
  orderType: Extract<OrderType, 'LOC' | 'MOC' | 'LIMIT'>
}

export type AdminPrivacyBase = Omit<Schema<'AdminPrivacyBaseResponse'>, 'orders'> & {
  orders: AdminPrivacyOrder[]
}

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
