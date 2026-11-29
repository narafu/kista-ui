import type { BrokerCode, RecurringMode as ApiRecurringMode, Schema, StrategyType } from '@shared/lib/api-schema'

export type RuntimeBrokerCode = BrokerCode
export type RuntimeStrategyType = StrategyType
export type RecurringMode = ApiRecurringMode

export interface RuntimeFieldSettings<T> {
  customizable: boolean
  allowedValues: T[]
  defaultValue: T
}

export type RuntimeBenchmarkSettings = Schema<'BenchmarkResponse'>
export type RuntimeBenchmarkFieldSettings<T> = Omit<RuntimeFieldSettings<T>, 'customizable'>

export interface RuntimeStrategyFields {
  ticker: RuntimeFieldSettings<string>
  divisionCount?: RuntimeFieldSettings<number>
  recurringMode?: RuntimeFieldSettings<RecurringMode>
  bandWidth?: RuntimeFieldSettings<number>
  intervalWeeks?: RuntimeFieldSettings<number>
}

export interface RuntimeConfig {
  auth: Schema<'AuthResponse'>
  brokers: Record<RuntimeBrokerCode, Schema<'BrokerResponse'>>
  strategies: Record<RuntimeStrategyType, { enabled: boolean; fields: RuntimeStrategyFields }>
  benchmarks?: RuntimeBenchmarkSettings
}

export const DEFAULT_RUNTIME_BENCHMARKS: RuntimeBenchmarkSettings = {
  etf: { allowedValues: ['SPY', 'QQQ', 'QLD', 'IBIT', 'ETHA'], defaultValue: 'SPY' },
}
