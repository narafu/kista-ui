import type { NextOrderPreview } from './types'

// 테스트 전용 — NextOrdersResponse(단건 미리보기) 빌더. 변형은 호출부의 over로 준다
export const orderPreview = (over: Partial<NextOrderPreview> = {}): NextOrderPreview => ({
  tradeDate: '2026-07-21', position: null, orders: [], skipReason: null, todayOrders: [], otherStrategiesPlannedBuyUsd: 0,
  ledgerCheck: null, warnings: [], marketClosedToday: false,
  ...over,
})
