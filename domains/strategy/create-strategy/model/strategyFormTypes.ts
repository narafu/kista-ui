import type { AppForm } from '@shared/ui/form/useAppForm'
import type { StrategyValidation } from '@domains/strategy/model/types'
import type { VrRampDefaults } from '@domains/strategy/model/vrRamp'
import type { PriceMap } from '@domains/account/hooks/useAccountQueries'
import type { StrategyFieldSettings } from '@domains/meta/model/types'
import type { SeedCheck, SubmitReasonField } from './strategyFormGuards'
import type { StrategySubmission } from './strategySubmission'
import type { StrategyFormValues } from './strategyFormSchema'
import type { FieldReasons } from './strategyFormRuntime'

// 사유를 붙일 칸 — 비DCA 가드 칸 + DCA 규칙 목록
export type StrategyReasonField = SubmitReasonField | 'rules'

export interface UseStrategyFormReturn {
  form: AppForm<StrategyFormValues>
  // 지금 입력의 제출 종류·바디(검증 바디와 같다). DCA 규칙이 아직 바디를 만들 수 없으면 null
  submission: StrategySubmission | null
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void
  // 유형을 바꾸면 그 유형의 기본값으로 다시 채운다 — 보유(평단가·수량)만 남는다
  setType: (t: string) => void

  usesDivisionCount: boolean
  canEditSeed: boolean
  availableTickers: string[]
  defaultTicker: string
  basePrice: number | null
  prices: PriceMap | null
  availableCash: number | null // 시드 미리보기의 가용 예수금 — 참고값·비율 채우기용 (모의계좌·조회 실패는 null)
  // 서버 검증 파생값이 있는지 — DCA는 없을 때만 시드 미리보기로 가용 예수금을 따로 조회한다
  hasValidationDerived: boolean
  minSeed: number | null
  isBelowMinSeed: boolean // 표시용 — 등록에서 예수금·보유 수량·적립 금액 입력이나 제출 전에는 false
  isMock: boolean
  divisionCountSettings?: StrategyFieldSettings<number>
  tickerCustomizable: boolean
  enabledStrategyTypes: string[]
  runtimeConfigUnavailable: boolean
  // 램프 파라미터 미입력 시 서버로 전송될 실제값 — "자동" 플레이스홀더에 표시. 메타에 램프표가 없으면 null(숫자 없이 "자동")
  vrRampDefaults: VrRampDefaults | null
  vrSettings: {
    recurringMode?: StrategyFieldSettings<string>
    bandWidth?: StrategyFieldSettings<number>
    intervalWeeks?: StrategyFieldSettings<number>
  }
  initializing: boolean
  cannotSubmit: boolean
  submitDisabledReason: string | null
  // submitDisabledReason의 칸(DCA는 서버 거절의 규칙·보유·시작예정일 칸). null이면 폼 하단
  submitDisabledField: StrategyReasonField | null
  // 칸 아래에 붙일 사유 전부 — 여러 칸이 함께 틀리면 모두 있다. 예수금 미달(seed)은 예수금 칸이 직접 그린다(isBelowMinSeed)
  fieldReasons: FieldReasons
  // PRIVACY 최소 시드 확인용 검증이 실패했을 때 다시 부른다
  seedCheck: SeedCheck
  retryValidation: () => void
  // 서버 검증 경고(저장은 된다) — 지금 입력의 결과만
  warnings: StrategyValidation['warnings']
  // 검증 호출 실패 — 막지 않고 안내만(PRIVACY 최소 시드 확인 실패는 seedCheck가 따로 막는다)
  validationUnavailable: boolean
}
