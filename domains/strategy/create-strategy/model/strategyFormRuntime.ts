import type { Strategy, StrategyRequest, StrategyValidation } from '@domains/strategy/model/types'
import { type BrokerCode } from '@domains/account/model/types'
import { type MetaBundle, type StrategyFieldSettings, type StrategyTypeMeta } from '@domains/meta/model/types'
import { INPUT_VALUE_SERVER_FIELDS, SERVER_FIELD_SLOT, type SubmitDisabled } from './strategyFormGuards'
import type { StrategyReasonField } from './strategyFormTypes'

// 전략 폼의 순수 파생 계산 — 훅(useStrategyForm)이 메타·검증 결과·입력값을 넘겨 부른다

type RuntimeStrategySettings = Pick<StrategyTypeMeta, 'enabled' | 'fields'>

export type ValidationBody = StrategyRequest | null
// 검증 결과를 유지해도 되는 범위 — 시드 미리보기(최소 시드·기준가)는 유형·종목·분할 수로만 바뀐다
export const sameSeedScope = (a: ValidationBody, b: ValidationBody) =>
  a?.type === b?.type && a?.ticker === b?.ticker && a?.divisionCount === b?.divisionCount

// 메타에 있는 티커를 쓸 수 있는 유형만 — 유형별 availableTickers가 SSOT.
// 숨겨진 유형이 기본 선택되지 않도록 활성 유형 자체를 거른다(폼 기본값은 무한매수법, 쓸 수 없으면 첫 활성 유형)
export function usableStrategyTypes(
  meta: Pick<MetaBundle, 'strategyTypes' | 'tickers'>,
  broker: BrokerCode | undefined,
) {
  // 계좌 증권사가 supportedBrokers(빈 배열·누락 = 전체 허용)에 없으면 숨긴다 — 서버도 400으로 거절
  return meta.strategyTypes
    .filter(({ enabled, availableTickers, supportedBrokers }) =>
      enabled
        && availableTickers.some((t) => meta.tickers.some((m) => m.code === t))
        && (!broker || !supportedBrokers?.length || supportedBrokers.includes(broker)))
    .map(({ code }) => code)
}

// capability 파생 — isInfinite 휴리스틱 대신 백엔드 SSOT 사용
export function deriveRuntimeFields(
  initial: Strategy | undefined,
  runtimeStrategy: RuntimeStrategySettings | undefined,
  isTickerAllowed: (code: string) => boolean, // 메타에 있는 티커만
  typeUsesDivisionCount: boolean, // meta divisionCounts 비어 있지 않음 — 카드·상세와 같은 기준
) {
  const divisionCountSettings = runtimeStrategy?.fields.divisionCount
  const availableTickers = initial
    ? [initial.ticker]
    : (runtimeStrategy?.fields.ticker.allowedValues ?? []).filter(isTickerAllowed)
  const configDefault = runtimeStrategy?.fields.ticker.defaultValue
  return {
    availableTickers,
    // 설정 기본값이 허용 목록 밖이면(설정 드리프트) 첫 허용값으로 대체한다
    defaultTicker: configDefault && availableTickers.includes(configDefault) ? configDefault : availableTickers[0] ?? '',
    divisionCountSettings,
    // 수정은 응답의 divisionCount 유무가 아니라 유형 meta로 판정 — 등록 응답이 PRIVACY에도 값을 싣던 적이 있다
    usesDivisionCount: initial ? typeUsesDivisionCount : !!divisionCountSettings,
    tickerCustomizable: initial ? false : runtimeStrategy?.fields.ticker.customizable ?? false,
    vrSettings: {
      recurringMode: runtimeStrategy?.fields.recurringMode as StrategyFieldSettings<string> | undefined,
      bandWidth: runtimeStrategy?.fields.bandWidth,
      intervalWeeks: runtimeStrategy?.fields.intervalWeeks,
    },
  }
}

// basePrice/minSeed는 서버 검증의 파생값 — VR 전략은 최소 시드를 쓰지 않는다(기준가는 보유 평가금에 쓴다)
export function deriveSeedPreview(isVr: boolean, data: StrategyValidation['derived'] | undefined) {
  // 서버 값은 증권사 주문가능액 − 다른 전략 원장이라 음수일 수 있다 — 참고값이므로 0으로 표시한다
  const availableCash = data?.availableCash == null ? null : Math.max(0, data.availableCash)
  if (isVr) return { basePrice: data?.basePrice ?? null, minSeed: null, seedUnavailableReason: null, availableCash }
  return {
    basePrice: data?.basePrice ?? null,
    minSeed: data?.minSeed ?? null,
    seedUnavailableReason: data?.skipReason ?? null,
    availableCash,
  }
}

// 보유 평가금 = 시세 × 수량 — 서버가 등록 때 쓰는 값(전일종가 × 수량)과 맞춘다. 평단가로 계산하면 수익 중인 보유를 적게 봐
// 서버가 받는 등록을 막는다. 보유가 있는데 시세를 모르면 null(판정하지 않고 서버에 맡긴다)
export function holdingsValueOf(quantity: number | null, price: number | null): number | null {
  if (quantity === null || quantity <= 0) return 0
  return price === null ? null : price * quantity
}

// 최소 시드 판정 = 예수금 직접 입력 + 보유 평가금. 최소 시드는 서버 검증 응답이다
export function isBelowMinSeed(input: { seedUsd: number | null; minSeed: number | null; holdingsValue: number | null }): boolean {
  const { seedUsd, minSeed, holdingsValue } = input
  return seedUsd !== null && minSeed !== null && holdingsValue !== null && seedUsd + holdingsValue < minSeed
}

// 보유 평가금액만으로 충분하면 예수금 0도 허용
// (VR 거치식이 초기 V값만으로 시드 0을 허용하는 것과 동일한 규칙 — 둘 다 완전히 비어있을 때만 차단)
export function isInvalidSeed(input: { seedUsd: number | null; avgPrice: number | null; quantity: number | null }): boolean {
  const { seedUsd, avgPrice, quantity } = input
  return (avgPrice ?? 0) * (quantity ?? 0) <= 0 && (seedUsd ?? 0) <= 0
}

type ShownReason = (Omit<SubmitDisabled, 'field'> & { field: StrategyReasonField | null }) | null

// 칸 아래에 붙일 사유 — 칸마다 하나
export type FieldReasons = Partial<Record<StrategyReasonField, string>>

// 제출을 막는 사유와 지금 보일 사유. 폼 하단에는 하나만 보이며, 서버 거절은 로컬 규칙이 모두 통과한 뒤에 나온다(로컬이 즉시·구체적).
// 칸이 정해진 서버 거절(fieldReasons)은 다른 칸의 사유와 무관하게 늘 그 칸에 보인다 — 종목 중복 안내가 예수금 미달에 가려 사라지지 않게.
// 지금 입력의 결과만 쓴다 — 검증 중·실패면 막지 않고 제출에서 서버가 다시 거른다.
// DCA는 규칙이 없으면 보이지 않는다(종목 거절은 예외) — 서버가 빈 규칙을 거절해 손대기 전부터 오류가 뜬다(빈 목록은 zod가 제출 때 안내)
// 종목 거절(중복 등)은 규칙과 무관해 규칙이 없어도 보인다
export function resolveSubmitReason(input: {
  revealed: boolean
  isDca: boolean
  isVr: boolean
  isEdit: boolean
  dcaRuleCount: number
  fieldErrors: StrategyValidation['fieldErrors'] | undefined
  preSubmitDisabled: SubmitDisabled | null
  // 입력 전이라 입력값 사유를 숨긴 로컬 판정 — revealed·DCA면 쓰지 않는다
  untouchedLocal: SubmitDisabled | null
}): { submitDisabled: ShownReason; shownDisabled: ShownReason; fieldReasons: FieldReasons } {
  const { revealed, isDca, isVr, isEdit, dcaRuleCount, fieldErrors, preSubmitDisabled, untouchedLocal } = input
  // 보유·시작예정일 입력칸은 등록에만 있다 — 수정은 하단에 둔다(안 보이는 칸에 붙여 사유가 사라지지 않게). 재투자 비율 칸은 수정에도 있다. DCA 규칙은 'dca…' 경로
  const slotOf = (field: string): StrategyReasonField | null =>
    isEdit && SERVER_FIELD_SLOT[field] !== 'reinvestPercent' ? null
      : isDca && field.startsWith('dca') ? 'rules'
      : SERVER_FIELD_SLOT[field] ?? null
  const serverReasons = (fieldErrors ?? [])
    .filter((e) => !(isDca && dcaRuleCount === 0 && e.field !== 'ticker'))
    .map((e) => ({ message: e.detail, field: slotOf(e.field ?? ''), serverField: e.field ?? '' }))
  // VR 자산 거절은 서버가 필드를 주지 않아, 같은 로컬 사유를 숨기는 중인지로 가린다
  const visible = revealed || isDca
    ? serverReasons
    : serverReasons.filter((r) => !INPUT_VALUE_SERVER_FIELDS.includes(r.serverField) && !(isVr && !r.serverField && preSubmitDisabled !== null))

  const submitDisabled = preSubmitDisabled ?? serverReasons[0] ?? null
  const shownDisabled = (revealed || isDca ? preSubmitDisabled : untouchedLocal) ?? visible[0] ?? null
  const fieldReasons: FieldReasons = {}
  // 같은 칸이면 먼저 온 것이 남는다 — 로컬 사유가 서버 거절보다 앞선다
  for (const r of [shownDisabled, ...visible]) {
    if (r?.field && !fieldReasons[r.field]) fieldReasons[r.field] = r.message
  }
  return { submitDisabled, shownDisabled, fieldReasons }
}
