import type { SkipReason } from './types'

// 다음 행동까지 안내하는 사유만 문구를 둔다 — 없는 사유는 서버 메타 이름을 그대로 보인다
const SKIP_REASON_MESSAGES: Partial<Record<SkipReason, string>> = {
  NO_CYCLE_HISTORY: '첫 매매 전입니다.\n사이클 정보가 아직 없습니다.',
  NO_PRIVACY_BASE: 'P 매매표가 없습니다.',
  SCHEDULED_START_NOT_REACHED: '시작예정일 전입니다.\n시작예정일 밤 미국장부터 매매합니다.',
  CYCLE_ENDED: '사이클이 종료되었습니다.\n전략을 일시중지 후 재개하면 새 사이클이 시작됩니다.',
  PRIVACY_BASE_BLOCKED: 'P 매매표 점검 이슈로 오늘은 주문하지 않습니다.',
  MARKET_CLOSED: '다음 거래일이 미국 증시 휴장일입니다.\n개장일에 주문이 생성됩니다.',
}

export type SkipReasonLabelOf = (category: 'nextOrdersSkipReasons', code: string) => string

export function skipReasonMessage(reason: SkipReason, labelOf: SkipReasonLabelOf): string {
  return SKIP_REASON_MESSAGES[reason] ?? labelOf('nextOrdersSkipReasons', reason)
}

// 휴장 중 개장일 매매표는 그 거래일 전날 발행분만 쓴다(kista-api PrivacyDates.releaseDateFor)
export const CLOSED_NO_PRIVACY_BASE_MESSAGE = '거래일 P 매매표가 아직 없습니다.\n거래일 전날 발행되면 예상 주문이 보입니다.'

// 휴장 중에는 SKIP_REASON_MESSAGES의 "오늘은"이 어긋난다
export const CLOSED_PRIVACY_BASE_BLOCKED_MESSAGE = 'P 매매표 점검 이슈로 해당 거래일은 주문하지 않습니다.'
