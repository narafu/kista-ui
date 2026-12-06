import type { RecurringMode, Schema } from '@shared/lib/api-schema'

export type EnumMeta = Schema<'EnumMeta'>

// 전략 생성 필드 정책 — 생성 스키마(StrategyFieldSettingsObject)는 값이 unknown·전부 optional이라 필드별 값 타입으로 좁힌다.
// 서버 record(StrategyFieldSettings)는 세 필드가 모두 non-null이다
export interface StrategyFieldSettings<T> {
  customizable: boolean
  allowedValues: T[]
  defaultValue: T
}

// 적용 안 되는 필드는 서버가 생략한다(NON_NULL). ticker는 모든 전략에 있다
export interface StrategyFieldsMeta {
  ticker: StrategyFieldSettings<string>
  divisionCount?: StrategyFieldSettings<number>
  recurringMode?: StrategyFieldSettings<RecurringMode>
  bandWidth?: StrategyFieldSettings<number>
  intervalWeeks?: StrategyFieldSettings<number>
}

export type VrRampParams = Schema<'VrRampParams'>

// fields·vrRampDefaults는 생성 스키마가 값을 unknown·optional로 내보내 위에서 좁힌 타입으로 덮어쓴다
export type StrategyTypeMeta = Omit<Schema<'StrategyTypeMeta'>, 'fields' | 'vrRampDefaults'> & {
  fields: StrategyFieldsMeta
  vrRampDefaults?: Record<RecurringMode, VrRampParams> // VR 외 전략은 생략
}

export type TickerMeta = Schema<'TickerMeta'>

export type BrokerMeta = Schema<'BrokerMeta'>

// 생성 스키마를 그대로 쓰고, 좁힌 StrategyTypeMeta를 쓰는 strategyTypes만 덮어쓴다
export type MetaBundle = Omit<Schema<'MetaBundle'>, 'strategyTypes'> & {
  strategyTypes: StrategyTypeMeta[]
}
