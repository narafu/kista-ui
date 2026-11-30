import { ApiError } from '@shared/lib/api-client'
import type { Strategy } from './types'

// 전략 단건 GET의 "없음" — 404, 남의 전략(403), 형식이 틀린 id(400). 옛 목록 조회에서는 셋 다 "목록에 없음"(404 화면)이었다.
// 403을 오류 화면으로 보이면 그 id의 전략이 있다는 것도 드러난다. 그 밖의 실패는 던진다(전송 실패를 없는 리소스로 위장하지 않는다)
export function nullIfMissingStrategy(e: unknown): null {
  if (e instanceof ApiError && (e.status === 400 || e.status === 403 || e.status === 404)) return null
  throw e
}

// 그 계좌의 보관되지 않은 전략만 상세·수정 화면을 연다 — 옛 목록 조회는 보관 전략을 주지 않았다
export function isOpenableStrategy(strategy: Strategy | null, accountId: string): strategy is Strategy {
  return strategy !== null && strategy.accountId === accountId && strategy.status !== 'ARCHIVED'
}
