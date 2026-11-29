import type { Schema } from '@shared/lib/api-schema'

export type Candle = Schema<'TossCandleResponse'>
export type FearGreedPoint = Schema<'Point'>
export type FearGreedSourceView = Schema<'SourceView'>
export type FearGreed = Schema<'FearGreedResponse'>

// GET /api/market/session — 서버 거래일(KST)과 그 거래일에 US 장이 열리는지
export type MarketSession = Schema<'MarketSessionResponse'>
