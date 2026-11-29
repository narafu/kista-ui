import { clientFetch, jsonBody } from '@shared/lib/api-client'
import { buildQueryString } from '@shared/lib/query-string'
import type { CursorPage } from '@shared/lib/query'
import type {
  AdminPrivacyBase,
  AdminPrivacyBaseCreateRequest,
  AdminPrivacyBaseUpdateRequest,
  AdminPrivacyOrderCreateRequest,
  AdminPrivacyOrderUpdateRequest,
} from '../model/types'
import type { AdminPrivacyBasesQueryParams } from '../model/queryKeys'

// 관리자 — PRIVACY P 매매표 목록(커서 페이지형, release_date DESC). 기간은 range·from/to·sinceYearlyReset 중 하나만(둘 이상이면 400)
export async function listAdminPrivacyBases(params: AdminPrivacyBasesQueryParams & { cursor?: string } = {}): Promise<CursorPage<AdminPrivacyBase>> {
  const { sinceYearlyReset, ...rest } = params
  const query = buildQueryString({ ...rest, sinceYearlyReset: sinceYearlyReset ? 'true' : undefined })
  return clientFetch<CursorPage<AdminPrivacyBase>>(`/api/admin/privacy-trade-bases${query}`)
}

// 관리자 — 차트·종목 드롭다운용 전량형 시계열(최근 5년)
export async function listAdminPrivacySeries(): Promise<AdminPrivacyBase[]> {
  const { items } = await clientFetch<{ items: AdminPrivacyBase[] }>('/api/admin/privacy-trade-bases/series')
  return items
}

// 관리자 — P 매매표 등록(privacy_master 생성 + 주문). 기존 FIDA 수신 로직 재사용 —
// 동일 (releaseDate, ticker)에 내용까지 같으면 200(멱등), 다르면 409, 신규면 201.
export async function createAdminPrivacyBase(request: AdminPrivacyBaseCreateRequest): Promise<AdminPrivacyBase> {
  return clientFetch<AdminPrivacyBase>('/api/admin/privacy-trade-bases', jsonBody('POST', request))
}

// 관리자 — P 매매표 사이클 시작금액/평단가/보유/실현손익 수정(4개 필드 전체 교체).
export async function updateAdminPrivacyBase(id: string, request: AdminPrivacyBaseUpdateRequest): Promise<AdminPrivacyBase> {
  return clientFetch<AdminPrivacyBase>(`/api/admin/privacy-trade-bases/${id}`, jsonBody('PATCH', request))
}

// 관리자 — P 매매표 개별 주문 가격/수량 수정.
export async function updateAdminPrivacyOrder(
  baseId: string,
  orderId: string,
  request: AdminPrivacyOrderUpdateRequest,
): Promise<AdminPrivacyBase> {
  return clientFetch<AdminPrivacyBase>(`/api/admin/privacy-trade-bases/${baseId}/orders/${orderId}`, jsonBody('PATCH', request))
}

// 관리자 — P 매매표에 주문 추가.
export async function addAdminPrivacyOrder(
  baseId: string,
  request: AdminPrivacyOrderCreateRequest,
): Promise<AdminPrivacyBase> {
  return clientFetch<AdminPrivacyBase>(`/api/admin/privacy-trade-bases/${baseId}/orders`, jsonBody('POST', request))
}

// 관리자 — P 매매표 개별 주문 삭제.
export async function deleteAdminPrivacyOrder(baseId: string, orderId: string): Promise<AdminPrivacyBase> {
  return clientFetch<AdminPrivacyBase>(`/api/admin/privacy-trade-bases/${baseId}/orders/${orderId}`, { method: 'DELETE' })
}
