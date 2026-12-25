'use client'

import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { $api } from '@shared/api/client'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import { upsertById, synchronizeListQueries } from '@shared/lib/query/listCacheSync'
import type { Account } from '../model/types'

// 계좌 mutation은 저장 응답으로 상세·목록 캐시를 직접 고친다 — 전역 무효화(`/api/accounts` 전체)는 쓰지 않는다.
// 변수는 `{ params: { path: { id } }, body }`(등록은 body만)

const accountListKey = () => $api.queryOptions('get', '/api/accounts').queryKey
const accountDetailKey = (id: string) => $api.queryOptions('get', '/api/accounts/{id}', { params: { path: { id } } }).queryKey

async function synchronizeAccountList(queryClient: QueryClient, update: (accounts: Account[]) => Account[]) {
  await synchronizeListQueries(
    queryClient,
    // 채우기 실패는 삼킨다 — 저장은 이미 끝났다. 실패로 보이면 다시 제출해 중복 등록된다(다음 진입이 목록을 받는다)
    [{ queryKey: accountListKey(), fetchCompleteList: () => queryClient.fetchQuery($api.queryOptions('get', '/api/accounts')).catch(() => null) }],
    update,
  )
}

async function writeSavedAccount(queryClient: QueryClient, saved: Account) {
  queryClient.setQueryData(accountDetailKey(saved.id), saved)
  // 목록에는 서버처럼 가린 번호만 둔다 — 저장 응답의 전체 계좌번호는 단건 캐시에만 남긴다
  const { accountNo: _accountNo, ...listItem } = saved
  await synchronizeAccountList(queryClient, (accounts) => upsertById(accounts, listItem))
}

export function useUpdateAccountMutation() {
  const queryClient = useQueryClient()
  return $api.useMutation('put', '/api/accounts/{id}', {
    onSuccess: (saved) => writeSavedAccount(queryClient, saved),
    meta: { invalidate: false },
  })
}

// 서버가 연결 테스트를 통과해야 저장한다. 실패 문구는 EditAccountForm이 증권사 오류 코드별로 인라인 표시한다 — 토스트를 두면 같은 피드백이 두 번 나온다
export function useUpdateCredentialsMutation() {
  const queryClient = useQueryClient()
  return $api.useMutation('put', '/api/accounts/{id}/credentials', {
    onSuccess: (saved) => writeSavedAccount(queryClient, saved),
    meta: { invalidate: false, silent: true },
  })
}

// 등록 전 키 확인 — 저장하지 않는다. 결과와 실패는 등록 화면이 인라인으로 보인다
export function useConnectionTestMutation() {
  return $api.useMutation('post', '/api/accounts/connection-tests', { meta: { invalidate: false, silent: true } })
}
export type ConnectionTestMutation = ReturnType<typeof useConnectionTestMutation>

// 실패 안내는 ConfirmStep이 증권사별 입력 항목을 짚어 인라인으로 표시한다 — 토스트까지 띄우면 같은 피드백이 두 번 나온다
export function useCreateAccountMutation() {
  const queryClient = useQueryClient()
  return $api.useMutation('post', '/api/accounts', {
    onSuccess: (saved) => writeSavedAccount(queryClient, saved),
    meta: { invalidate: false, silent: true },
  })
}

// 계좌가 사라지면 그 계좌의 전략·주문·체결 이력·통계가 함께 바뀐다. 다시 받은 뒤 호출부가 목록으로 이동한다(기다린다)
const ACCOUNT_DELETE_DEPENDENT_PATHS = ['/api/trading-cycles', '/api/stats', '/api/daily-trades']

export function useDeleteAccountMutation() {
  const queryClient = useQueryClient()
  return $api.useMutation('delete', '/api/accounts/{id}', {
    onSuccess: async (_data, { params }) => {
      const id = params.path.id
      // 보고 있는 단건(활성)은 지우지 않는다 — 수정 폼이 useSuspenseQuery라 지우면 다시 받아 404로 오류 화면이 뜬다. 이동하면 비활성이 되어 gc된다
      queryClient.removeQueries({ queryKey: accountDetailKey(id), type: 'inactive' })
      // 그 계좌 아래 조회(시세·전략 목록·포트폴리오·원장 합산 등) — 다시 받으면 404다
      queryClient.removeQueries({
        predicate: (query) =>
          query.queryKey[0] === 'get' &&
          String(query.queryKey[1]).startsWith('/api/accounts/{accountId}/') &&
          (query.queryKey[2] as { params?: { path?: { accountId?: string } } } | undefined)?.params?.path?.accountId === id,
      })
      await Promise.all([
        synchronizeAccountList(queryClient, (accounts) => accounts.filter((account) => account.id !== id)),
        invalidateApiPaths(queryClient, ACCOUNT_DELETE_DEPENDENT_PATHS).catch(() => null),
      ])
    },
    meta: { invalidate: false },
  })
}
