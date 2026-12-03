import type { RecurringMode, Schema, StrategyType } from '@shared/lib/api-schema'

export interface RuntimeFieldSettings<T> {
  customizable: boolean
  allowedValues: T[]
  defaultValue: T
}

export type RuntimeBenchmarkFieldSettings<T> = Omit<RuntimeFieldSettings<T>, 'customizable'>

export interface RuntimeStrategyFields {
  ticker: RuntimeFieldSettings<string>
  divisionCount?: RuntimeFieldSettings<number>
  recurringMode?: RuntimeFieldSettings<RecurringMode>
  bandWidth?: RuntimeFieldSettings<number>
  intervalWeeks?: RuntimeFieldSettings<number>
}

// 생성 타입은 strategies를 인덱스 시그니처·unknown[]로 주므로 그 부분만 좁힌다
export type RuntimeConfig = Omit<Schema<'RuntimeSettingsResponse'>, 'strategies'> & {
  strategies: Record<StrategyType, { enabled: boolean; fields: RuntimeStrategyFields }>
}
