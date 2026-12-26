import { SKIP_REASON_LABELS } from '@domains/strategy/order/model/skipReason'
import type { LedgerCheck, SkipReason, OrderWarning, OrderWarningCode } from '@domains/strategy/order/model/types'
import { ApiError, apiInlineMsg } from '@shared/api/errors'
import type { OrderDirection } from '@shared/lib/api-schema'
import { fmtShares } from '@shared/lib/format'

// 휴장 중 다음 주문 카드 부제 — tradeDate('yyyy-MM-dd')는 UTC 자정으로 파싱되므로 요일도 UTC로 읽는다
export function estimateSubtitle(tradeDate: string): string {
  const date = new Date(tradeDate)
  return `${date.getUTCMonth() + 1}/${date.getUTCDate()}(${'일월화수목금토'[date.getUTCDay()]}) 거래일 예상 주문`
}

// 일시중지 중에는 "일시중지 후 재개" 안내가 어긋나므로 사이클 종료 문구만 바꾼다
export function pausedSkipReasonLabel(reason: SkipReason): string {
  if (reason === 'CYCLE_ENDED') return '사이클이 종료되었습니다.\n재개하면 새 사이클이 시작됩니다.'
  return SKIP_REASON_LABELS[reason]
}

// "미접수" 목록 문구 — 사유는 서버 경고 코드로 분기한다. BUY는 원장 부족이면 재시도 없이 거절되고, 계좌 예수금 부족(조회 시점 추정)이면 증권사가 거절할 수 있어 사유를 안내한다.
// 금액이 담긴 서버 문장(detail)은 상단 배너가 이미 보여주므로 여기선 방향별 짧은 상태만 둔다. 그 외에는 접수된 주문이 없다는 사실만 말한다 — 사용자가 취소한 주문일 수 있고, 마감 배치는 개장 접수분(VR 사다리 등)을 새로 내지 않아 재시도를 약속할 수 없다
export function directionUnplacedMessage(direction: OrderDirection, warnings: OrderWarning[]): string {
  const has = (code: OrderWarningCode) => warnings.some((w) => w.code === code)
  if (direction === 'SELL') return has('HOLDINGS_SHORTFALL') ? '보유 수량 부족으로 매도 거절 가능' : '오늘 접수된 매도 주문이 없습니다'
  if (has('LEDGER_SHORTFALL')) return '전략 매수 가능 금액 부족으로 매수 미접수'
  if (has('ACCOUNT_CASH_PARTIAL')) return '계좌 예수금 부족으로 보정 주문 거절 가능'
  if (has('ACCOUNT_CASH_SHORTFALL')) return '계좌 예수금 부족으로 매수 거절 가능'
  return '오늘 접수된 매수 주문이 없습니다'
}

// 매수를 줄여 접수할 때의 안내 — 수량 필드가 없는 이전 api 응답이면 수량 없이 알린다(배포 순서·api 되돌리기 대비).
// 수량은 아직 저장되지 않은 매수만의 합이라, 이미 접수된 매수가 있으면 목록과 어긋나 보여 역시 뺀다
export function trimmedBuyNotice({ requiredBuyQuantity, fittedBuyQuantity }: Partial<LedgerCheck>, hasPlacedBuy: boolean): string {
  if (hasPlacedBuy || requiredBuyQuantity == null || fittedBuyQuantity == null) return '전략 원장에 맞춰 매수 주문을 줄여 접수합니다.'
  return `매수 가능 금액에 맞춰 매수 주문을 ${fmtShares(requiredBuyQuantity)}에서 ${fmtShares(fittedBuyQuantity)}로 줄여 접수합니다.`
}

// 방향별 미접수 경고는 배너가 아니라 "미접수" 목록이 보여준다
const UNPLACED_CODES: readonly OrderWarningCode[] = ['BUY_UNPLACED', 'SELL_UNPLACED']

// 카드 상단 배너 문구 — 서버가 marketClosedToday를 주면 휴장 표시는 카드 배지가 맡는다.
// 미리보기가 아직 없을 때(로딩·실패)만 클라 판정 휴장일이면 휴장 안내, 아니면 서버 경고(원장·계좌 예수금·보유 수량 부족)의 detail을 그대로 이어 붙인다.
// 원장 거절은 재시도가 없어 preview·executed 모두 재시도를 약속하는 문구를 붙이지 않는다
export function nextOrderBannerText(canExecute: boolean, mode: 'preview' | 'executed', isHoliday: boolean, marketStatusMessage: string | null, warnings: OrderWarning[], marketClosedToday?: boolean): string | null {
  if (!canExecute) return null
  if (mode === 'preview' && marketClosedToday === undefined) {
    if (marketStatusMessage) return marketStatusMessage
    if (isHoliday) return '오늘은 휴장일입니다'
  }

  return warnings.filter((w) => !UNPLACED_CODES.includes(w.code)).map((w) => w.detail).filter(Boolean).join('\n') || null
}

// 404만 화면 고유 문구, 나머지는 서버 detail을 그대로 노출한다 — 증권사 장애 503·증권사 조회 실패 502·API 키 오류 422·호출 한도 429는
// kista-api가 사용자용 문구를 내려주고, 프록시는 그 외 5xx를 숨겨 detail이 없으므로 기본 문구로 떨어진다
export function previewErrorMsg(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) return '전략 사이클 정보를 찾을 수 없습니다.'
  return apiInlineMsg(error, '주문 미리보기를 불러오는 중 오류가 발생했습니다.')
}

// VR 정기 입출금 부호별 라벨 — 카드 자체가 "운용 방식"을 겸하므로 별도 recurringMode 필드 없이 amount 부호로만 판정한다
// 금액은 문자열에 섞지 않고 따로 돌려준다 — 호출부가 <Amount>로 그려 "금액 감추기"를 따른다
export function recurringModeLabel(recurringAmount: number): { label: string; amount: number | null } {
  if (recurringAmount > 0) return { label: '적립식', amount: recurringAmount }
  if (recurringAmount === 0) return { label: '거치식', amount: null }
  return { label: '인출식', amount: Math.abs(recurringAmount) }
}
