import type { AdminPrivacyOrder } from './types'

// 방향·유형 선택지 값 — 라벨은 호출부가 메타 labelOf로 입힌다. 주문 폼 스키마(z.enum)도 이 목록을 쓴다
export const PRIVACY_ORDER_DIRECTIONS = ['BUY', 'SELL'] as const satisfies readonly AdminPrivacyOrder['direction'][]
export const PRIVACY_ORDER_TYPES = ['LOC', 'MOC', 'LIMIT'] as const satisfies readonly AdminPrivacyOrder['orderType'][]
