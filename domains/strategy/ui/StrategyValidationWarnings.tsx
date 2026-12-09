import type { StrategyValidation } from '../model/types'

// 가용 예수금 초과 경고는 원인 칸(예수금 입력) 바로 아래에 보인다 — 그 칸이 있는 폼은 하단 목록에서 뺀다
const CASH_CODE = 'AVAILABLE_CASH_EXCEEDED'
export const cashWarningOf = (warnings: StrategyValidation['warnings']) => warnings.find((w) => w.code === CASH_CODE)?.detail
export const withoutCashWarning = (warnings: StrategyValidation['warnings']) => warnings.filter((w) => w.code !== CASH_CODE)

// 서버 검증 경고 — 저장은 되지만 알릴 것. 문장은 서버 detail 그대로.
// unavailable: 검증 호출이 실패(404 사용자 복제본 없음·429/503·네트워크) — 제출은 막지 않고 알리기만 한다
export function StrategyValidationWarnings({ warnings, unavailable = false }: { warnings: StrategyValidation['warnings']; unavailable?: boolean }) {
  if (warnings.length === 0 && !unavailable) return null
  return (
    <ul className="space-y-1 pt-3">
      {unavailable && <li className="text-sm text-muted-foreground">입력값 사전 확인을 불러오지 못했습니다. 제출하면 서버가 다시 확인합니다.</li>}
      {warnings.map((w, i) => <li key={`${w.code}-${i}`} className="text-sm text-warn">{w.detail}</li>)}
    </ul>
  )
}
