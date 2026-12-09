import type { StrategyType } from '@shared/lib/api-schema'
import type { RuntimeConfig, RuntimeFieldSettings } from './runtimeSettings'

type AdminSettingsErrors = Record<string, string>

function validateField<T>(key: string, field: RuntimeFieldSettings<T>, errors: AdminSettingsErrors) {
  if (field.allowedValues.length === 0) {
    errors[key] = '허용값을 하나 이상 입력하세요.'
    return
  }
  if (!field.allowedValues.includes(field.defaultValue)) {
    errors[key] = '기본값은 허용값에 포함되어야 합니다.'
    return
  }
  if (!field.customizable && field.allowedValues.length !== 1) {
    errors[key] = '고정 필드는 기본값 하나만 허용할 수 있습니다.'
  }
}

function validateValueSet<T>(key: string, allowedValues: T[], defaultValue: T, errors: AdminSettingsErrors) {
  if (allowedValues.length === 0) {
    errors[key] = '허용값을 하나 이상 입력하세요.'
    return
  }
  if (!allowedValues.includes(defaultValue)) {
    errors[key] = '기본값은 허용값에 포함되어야 합니다.'
  }
}

// 서버 지원 목록(meta) — 목록이 비면 낡은 meta라 검사하지 않는다(직접 입력으로 편집하는 칸)
export type SupportedSymbols = { etf: string[]; tickers: Partial<Record<StrategyType, string[]>> }

// 편집기는 지원 목록에서만 고르지만 서버값에 지원이 끝난 종목이 남을 수 있다 — 저장하면 400이므로 먼저 막는다
// 기본값은 해제할 수 없어(고정 필드는 체크 목록도 없다) 안내를 나눈다
function validateSupported(key: string, field: { allowedValues: string[]; defaultValue: string; customizable?: boolean } | undefined, supported: string[] | undefined, errors: AdminSettingsErrors) {
  if (!field || !supported?.length) return
  const unsupported = field.allowedValues.filter((value) => !supported.includes(value))
  if (unsupported.length === 0) return
  const hint = !unsupported.includes(field.defaultValue) ? '허용을 해제하세요.'
    : field.customizable === false ? '사용자 변경을 켜고 기본값을 지원 종목으로 바꾸세요.'
    : '기본값을 지원 종목으로 바꾼 뒤 허용을 해제하세요.'
  errors[key] = `지원하지 않는 종목입니다: ${unsupported.join(', ')}. ${hint}`
}

export function validateAdminSettings(settings: RuntimeConfig, supported: SupportedSymbols, holdLabel: string): AdminSettingsErrors {
  const errors: AdminSettingsErrors = {}
  for (const [strategy, config] of Object.entries(settings.strategies)) {
    for (const [name, field] of Object.entries(config.fields)) {
      if (field) validateField(`${strategy}.${name}`, field, errors)
    }
    validateSupported(`${strategy}.ticker`, config.fields.ticker, supported.tickers[strategy as StrategyType], errors)
  }
  const recurring = settings.strategies.VR.fields.recurringMode
  if (recurring && !recurring.customizable
      && (recurring.defaultValue !== 'HOLD' || recurring.allowedValues.length !== 1 || recurring.allowedValues[0] !== 'HOLD')) {
    errors['VR.recurringMode'] = `고정 정기 입출금 방식은 ${holdLabel}만 허용할 수 있습니다.`
  }
  if (settings.benchmarks.etf) {
    validateValueSet('benchmarks.etf', settings.benchmarks.etf.allowedValues, settings.benchmarks.etf.defaultValue, errors)
    validateSupported('benchmarks.etf', settings.benchmarks.etf, supported.etf, errors)
  }
  return errors
}
