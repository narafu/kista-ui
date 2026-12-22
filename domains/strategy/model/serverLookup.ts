import type { Strategy } from './types'

// 그 계좌의 보관되지 않은 전략만 상세·수정 화면을 연다 — 옛 목록 조회는 보관 전략을 주지 않았다
export function isOpenableStrategy(strategy: Strategy | null, accountId: string): strategy is Strategy {
  return strategy !== null && strategy.accountId === accountId && strategy.status !== 'ARCHIVED'
}
