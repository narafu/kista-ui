'use client'

import { createContext, use, useMemo } from 'react'
import type { MetaBundle, StrategyTypeMeta, TickerMeta, EnumMeta, BrokerMeta } from '@domains/meta/model/types'

// labelOf가 받는 카테고리 — 항목에 label이 있는 배열만(tickers처럼 label이 없는 카테고리는 타입에서 막는다)
type LabeledCategory = {
  [K in keyof MetaBundle]-?: NonNullable<MetaBundle[K]> extends readonly { code: string; label: string }[] ? K : never
}[keyof MetaBundle]

interface MetaContextValue {
  meta: MetaBundle
  findStrategyType: (code: string) => StrategyTypeMeta | undefined
  findTicker: (code: string) => TickerMeta | undefined
  findBroker: (code: string) => BrokerMeta | undefined
  findStrategyStatus: (code: string) => EnumMeta | undefined
  labelOf: (category: LabeledCategory, code: string) => string
}

const MetaContext = createContext<MetaContextValue | null>(null)

// 카테고리별 표시 라벨 규칙 — MetaProvider.labelOf와 테스트 픽스처(testLabelOf)가 함께 쓴다
export function displayLabel(category: string, label: string): string {
  // 주문 유형은 앱 전역에서 코드형 짧은 이름만 쓴다 — 서버 라벨 "LIMIT VWAP(지정가 VWAP)"의 괄호 설명을 떼어 "LIMIT VWAP"
  // (좁은 표·모바일 카드에서 열이 넘치던 문제, 2026-11 사용자 결정). 서버 메타 라벨 자체는 알림 등 서버 문구에서 그대로 쓴다
  if (category === 'orderTypes') return label.replace(/\s*\(.*\)$/, '')
  // 기간 프리셋은 앞의 "최근 "을 뗀다 — 기간 토글이 모바일에서 5열이라 서버 라벨("최근 7일")은 너무 길다.
  // 서버가 만드는 문구에서는 서버 라벨을 그대로 쓴다
  if (category === 'dateRangePresets') return label.replace(/^최근\s+/, '')
  return label
}

export function MetaProvider({ children, meta }: { children: React.ReactNode; meta: MetaBundle }) {
  const value = useMemo<MetaContextValue>(() => ({
    meta,
    findStrategyType: (code) => meta.strategyTypes.find(t => t.code === code),
    findTicker: (code) => meta.tickers.find(t => t.code === code),
    findBroker: (code) => meta.brokers.find(b => b.code === code),
    findStrategyStatus: (code) => meta.strategyStatuses.find(s => s.code === code),
    labelOf: (category, code) => {
      const items: readonly { code: string; label: string }[] = meta[category] ?? []
      const label = items.find(i => i.code === code)?.label ?? code
      return displayLabel(category, label)
    },
  }), [meta])
  return <MetaContext.Provider value={value}>{children}</MetaContext.Provider>
}

export function useMeta(): MetaContextValue {
  const ctx = use(MetaContext)
  if (!ctx) throw new Error('useMeta must be used inside MetaProvider')
  return ctx
}
