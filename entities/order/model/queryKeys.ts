import type { StrategyOrdersParams } from '../api'

export const orderKeys = {
  all: ['orders'] as const,
  preview: (strategyId: string) => [...orderKeys.all, 'preview', strategyId] as const,
  history: (strategyId: string, params: Omit<StrategyOrdersParams, 'cursor'> = {}) =>
    [...orderKeys.all, 'history', strategyId, params] as const,
}
