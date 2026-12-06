import type { OrderWarning, OrderWarningCode } from './types'

export type OrderSignalTone = 'error' | 'warn'

// 서버 경고 코드별 톤 — 위에서부터 우선순위: 전략 원장 부족 최우선, 다음은 계좌 예수금·보유 수량 부족(계좌 단위 — 증권사 거절 가능).
// 보정 주문을 빼면 충분한 부분 부족과 미접수는 경고(주황)로 낮춘다
const WARNING_TONE_RULES: ReadonlyArray<{ code: OrderWarningCode; tone: OrderSignalTone }> = [
  { code: 'LEDGER_SHORTFALL', tone: 'error' },
  { code: 'ACCOUNT_CASH_PARTIAL', tone: 'warn' },
  { code: 'ACCOUNT_CASH_SHORTFALL', tone: 'error' },
  { code: 'HOLDINGS_SHORTFALL', tone: 'error' },
  { code: 'BUY_UNPLACED', tone: 'warn' },
  { code: 'SELL_UNPLACED', tone: 'warn' },
]

// 표에 없는 새 코드는 경고(주황)로 둔다
export function warningTone(code: OrderWarningCode): OrderSignalTone {
  return WARNING_TONE_RULES.find((r) => r.code === code)?.tone ?? 'warn'
}

export function topOrderWarning(warnings: OrderWarning[]): { code: OrderWarningCode; tone: OrderSignalTone } | null {
  const code = WARNING_TONE_RULES.find((r) => warnings.some((w) => w.code === r.code))?.code
  return code ? { code, tone: warningTone(code) } : null
}
