import { createServerApi } from '@shared/api/client'
import { ApiError } from '@shared/api/errors'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import type { Account } from '@domains/account/model/types'
import { isOpenableStrategy, nullIfMissingStrategy } from '@domains/strategy/model/serverLookup'
import { type Strategy } from '@domains/strategy/model/types'

// 단건 404는 "없음"(null), 그 외 실패는 그대로 던진다 — 전송 실패를 없는 리소스로 위장하지 않는다
async function nullOn404<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}

// 전략 등록 페이지에서 쓰는 계좌 조회
export async function loadAccountForNewStrategy(accountId: string, token: string): Promise<Account | null> {
  const serverApi = createServerApi(token)
  const account = await nullOn404(createQueryClient().fetchQuery(
    serverApi.queryOptions('get', '/api/accounts/{id}', { params: { path: { id: accountId } } }),
  ))
  return account as Account | null
}

// 전략 단건 조회 — 다른 계좌의 전략·보관 전략이면 null(옛 동작: 그 계좌의 보관 제외 목록에서만 찾았다)
export async function loadStrategyForAccount(accountId: string, strategyId: string, token: string): Promise<Strategy | null> {
  const serverApi = createServerApi(token)
  const strategy = await createQueryClient()
    .fetchQuery(serverApi.queryOptions('get', '/api/trading-cycles/{id}', { params: { path: { id: strategyId } } }))
    .catch(nullIfMissingStrategy)
  return isOpenableStrategy(strategy, accountId) ? strategy : null
}

// 전략 수정 페이지에서 쓰는 계좌·전략 조회 — 폼이 account.broker를 쓴다
export async function loadAccountAndStrategyForEdit(
  accountId: string,
  strategyId: string,
  token: string,
): Promise<{ account: Account; strategy: Strategy } | null> {
  const [account, strategy] = await Promise.all([
    loadAccountForNewStrategy(accountId, token),
    loadStrategyForAccount(accountId, strategyId, token),
  ])
  return account && strategy ? { account, strategy } : null
}
