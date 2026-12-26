'use client'

import { useQueryClient, type Query, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { $api } from '@shared/api/client'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import { upsertById } from '@shared/lib/query/listCacheSync'
import { withdrawSuccessMessage } from '../adjust-capital/model/fullWithdrawal'
import type { Strategy } from '../model/types'

// 전략 mutation은 저장 응답으로 상세·목록 캐시를 직접 고친다(meta.invalidate:false). 전역 규칙에 맡기면
// 등록(POST /api/accounts/{accountId}/trading-cycles)이 /api/accounts 전체 — 입력 중인 폼의 시드 미리보기까지 — 를 다시 받는다.
// 변수는 `{ params: { path: { id } }, body }`(등록은 path.accountId). 실패 토스트는 전역 MutationCache가 띄운다.

type ItemsEnvelope = { items: Strategy[] }

const detailKey = (id: string) => $api.queryOptions('get', '/api/trading-cycles/{id}', { params: { path: { id } } }).queryKey
const archivedListKey = () =>
  $api.queryOptions('get', '/api/trading-cycles', { params: { query: { includeArchived: true } } }).queryKey

type ListInit = { params?: { path?: { accountId?: string }; query?: { includeArchived?: boolean } } } | undefined

// 보관 제외 전략 목록(전체·계좌별). accountId를 주면 그 계좌 목록과 전체 목록만
function isActiveStrategyList(query: Query, accountId?: string): boolean {
  const [method, path, init] = query.queryKey as [unknown, unknown, ListInit]
  if (method !== 'get') return false
  if (path === '/api/trading-cycles') return !init?.params?.query?.includeArchived
  return path === '/api/accounts/{accountId}/trading-cycles' && (accountId === undefined || init?.params?.path?.accountId === accountId)
}

// 저장·상태 변경으로 함께 바뀌는 조회 — 주문 미리보기·주문·체결 이력·DCA 실행 이력·포트폴리오·원장 합산·일별 체결·통계.
// 목록·상세는 캐시에 직접 쓰므로 넣지 않는다. 시드 미리보기·검증(POST)도 넣지 않는다(입력 중인 폼 값을 흔들지 않게)
const STRATEGY_DEPENDENT_PATHS = [
  '/api/trading-cycles/{id}/preview',
  '/api/trading-cycles/{id}/orders',
  '/api/trading-cycles/{id}/history',
  '/api/trading-cycles/{id}/dca-executions',
  '/api/accounts/{accountId}/cycle-history',
  '/api/accounts/{accountId}/portfolio',
  '/api/accounts/{accountId}/ledger-totals',
  '/api/daily-trades',
  '/api/stats',
]

const listAllOptions = () => $api.queryOptions('get', '/api/trading-cycles')
const listByAccountOptions = (accountId: string) =>
  $api.queryOptions('get', '/api/accounts/{accountId}/trading-cycles', { params: { path: { accountId } } })

// 상세·목록 캐시에서 전략의 계좌를 찾는다(상태 변경·삭제 변수에는 전략 id뿐이다)
function findAccountId(queryClient: QueryClient, id: string): string | undefined {
  const detail = queryClient.getQueryData<Strategy>(detailKey(id))
  if (detail) return detail.accountId
  for (const [, list] of queryClient.getQueriesData<ItemsEnvelope>({ predicate: (query) => isActiveStrategyList(query) })) {
    const found = list?.items.find((item) => item.id === id)
    if (found) return found.accountId
  }
  return undefined
}

// 캐시에 있는 목록은 고치고, 계좌를 알면 그 계좌 목록과 전체 목록이 비어 있을 때 전체를 받아 채운다 —
// 비워 두면 다음 진입이 Router Cache의 옛 RSC payload(저장 전 목록)를 hydrate한다(계좌 목록과 같은 이유)
async function updateLists(queryClient: QueryClient, update: (items: Strategy[]) => Strategy[], accountId: string | undefined) {
  queryClient.setQueriesData<ItemsEnvelope>(
    { predicate: (query) => isActiveStrategyList(query, accountId) },
    (list) => (list ? { ...list, items: update(list.items) } : list),
  )
  const isMissing = (queryKey: readonly unknown[]) => accountId !== undefined && queryClient.getQueryData(queryKey) === undefined
  const all = listAllOptions()
  const byAccount = accountId ? listByAccountOptions(accountId) : undefined
  // 통계용 보관 포함 목록은 부분 갱신 대신 다시 받는다 — 보관 행은 새 목록을 받은 뒤에야 바뀐다
  await Promise.all([
    // 채우기 실패는 삼킨다 — 저장은 이미 끝났다. 실패로 보이면 다시 제출해 중복 등록된다(다음 진입이 목록을 받는다)
    isMissing(all.queryKey) && queryClient.fetchQuery(all).catch(() => null),
    byAccount && isMissing(byAccount.queryKey) && queryClient.fetchQuery(byAccount).catch(() => null),
    queryClient.invalidateQueries({ queryKey: archivedListKey(), exact: true }).catch(() => null),
    invalidateApiPaths(queryClient, STRATEGY_DEPENDENT_PATHS).catch(() => null),
  ])
}

async function writeSaved(queryClient: QueryClient, saved: Strategy) {
  queryClient.setQueryData(detailKey(saved.id), saved)
  await updateLists(queryClient, (items) => upsertById(items, saved), saved.accountId)
}

type OnSaved = (saved: Strategy) => unknown

// 등록 응답 전용 필드(todayOpenBatchMissed) 안내는 onSaved로 받는다
export function useCreateStrategyMutation(onSaved?: OnSaved) {
  const queryClient = useQueryClient()
  return $api.useMutation('post', '/api/accounts/{accountId}/trading-cycles', {
    onSuccess: async (saved) => {
      await writeSaved(queryClient, saved)
      return onSaved?.(saved)
    },
    meta: { invalidate: false },
  })
}

export function useUpdateStrategyMutation(onSaved?: OnSaved) {
  const queryClient = useQueryClient()
  return $api.useMutation('put', '/api/trading-cycles/{id}', {
    onSuccess: async (saved) => {
      await writeSaved(queryClient, saved)
      return onSaved?.(saved)
    },
    meta: { invalidate: false },
  })
}

export function useReconfigureDcaMutation(onSaved?: OnSaved) {
  const queryClient = useQueryClient()
  return $api.useMutation('put', '/api/trading-cycles/{id}/dca-config', {
    onSuccess: async (saved) => {
      await writeSaved(queryClient, saved)
      return onSaved?.(saved)
    },
    meta: { invalidate: false },
  })
}

export function useReconfigureVrMutation(onSaved?: OnSaved) {
  const queryClient = useQueryClient()
  return $api.useMutation('put', '/api/trading-cycles/{id}/vr-config', {
    onSuccess: async (saved) => {
      toast.success('VR 전략을 재설정했습니다')
      await writeSaved(queryClient, saved)
      return onSaved?.(saved)
    },
    meta: { invalidate: false },
  })
}

export function useInjectCapitalMutation(onSaved?: OnSaved) {
  const queryClient = useQueryClient()
  return $api.useMutation('post', '/api/trading-cycles/{id}/capital-injection', {
    onSuccess: async (saved) => {
      toast.success('투자금을 추가했습니다')
      await writeSaved(queryClient, saved)
      return onSaved?.(saved)
    },
    meta: { invalidate: false },
  })
}

export function useWithdrawCapitalMutation(onSaved?: OnSaved) {
  const queryClient = useQueryClient()
  return $api.useMutation('post', '/api/trading-cycles/{id}/capital-withdrawal', {
    onSuccess: async (saved, { params, body }) => {
      // 캐시를 덮어쓰기 전에 읽는다 — 인출 전 상태로 문구를 가른다
      const before = queryClient.getQueryData<Strategy>(detailKey(params.path.id))
      toast.success(withdrawSuccessMessage(before, saved, body.shares))
      await writeSaved(queryClient, saved)
      return onSaved?.(saved)
    },
    meta: { invalidate: false },
  })
}

// 종료·삭제·일시중지·재개가 실패하면 상세·목록·주문을 다시 받는다 — 서버가 일부(주문 취소 등)를 처리한 뒤 실패했거나,
// 다른 곳에서 이미 바뀐 상태라 거절했을 수 있어 화면 값이 낡았다. 실패 토스트는 전역이 띄우므로 재조회 실패는 삼킨다
function refetchAfterFailure(queryClient: QueryClient, id: string) {
  void Promise.all([
    queryClient.invalidateQueries({ queryKey: detailKey(id), exact: true }),
    queryClient.invalidateQueries({ predicate: (query) => isActiveStrategyList(query) }),
    queryClient.invalidateQueries({ queryKey: archivedListKey(), exact: true }),
    invalidateApiPaths(queryClient, ['/api/trading-cycles/{id}/preview', '/api/trading-cycles/{id}/orders']),
  ]).catch(() => null)
}

async function writeStatus(queryClient: QueryClient, id: string, status: string) {
  const accountId = findAccountId(queryClient, id)
  queryClient.setQueryData<Strategy>(detailKey(id), (detail) => (detail ? { ...detail, status } : detail))
  await updateLists(queryClient, (items) => items.map((item) => (item.id === id ? { ...item, status } : item)), accountId)
}

export function usePauseStrategyMutation() {
  const queryClient = useQueryClient()
  return $api.useMutation('patch', '/api/trading-cycles/{id}/pause', {
    onSuccess: (_data, { params }) => writeStatus(queryClient, params.path.id, 'PAUSED'),
    onError: (_error, { params }) => refetchAfterFailure(queryClient, params.path.id),
    meta: { invalidate: false },
  })
}

export function useResumeStrategyMutation() {
  const queryClient = useQueryClient()
  return $api.useMutation('patch', '/api/trading-cycles/{id}/resume', {
    onSuccess: async (_data, { params }) => {
      await writeStatus(queryClient, params.path.id, 'ACTIVE')
      // 종료된 사이클을 재개하면 서버가 새 사이클을 연다 — 사이클 값과 버튼 판정은 응답에 없어 다시 받는다
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: detailKey(params.path.id), exact: true }),
        queryClient.invalidateQueries({ predicate: (query) => isActiveStrategyList(query) }),
      ]).catch(() => null)
    },
    onError: (_error, { params }) => refetchAfterFailure(queryClient, params.path.id),
    meta: { invalidate: false },
  })
}

// 삭제·보관 공통 — 상세 캐시를 지우고 일반 목록에서 뺀다
async function removeFromLists(queryClient: QueryClient, id: string) {
  const accountId = findAccountId(queryClient, id)
  // 보고 있는 상세(활성)는 지우지 않는다 — 상세는 useSuspenseQuery라 지우면 다시 받아 404로 오류 화면이 뜬다. 호출부가 이동하면 비활성이 되어 gc된다
  queryClient.removeQueries({ queryKey: detailKey(id), exact: true, type: 'inactive' })
  await updateLists(queryClient, (items) => items.filter((item) => item.id !== id), accountId)
}

export function useDeleteStrategyMutation() {
  const queryClient = useQueryClient()
  return $api.useMutation('delete', '/api/trading-cycles/{id}', {
    onSuccess: async (_data, { params }) => {
      const id = params.path.id
      // 삭제는 통계에서도 사라지므로 보관 포함 목록에서 즉시 뺀다(뒤의 재조회 전까지 행이 남지 않게)
      queryClient.setQueryData<ItemsEnvelope>(archivedListKey(), (list) =>
        list ? { ...list, items: list.items.filter((item) => item.id !== id) } : list)
      await removeFromLists(queryClient, id)
    },
    onError: (_error, { params }) => refetchAfterFailure(queryClient, params.path.id),
    meta: { invalidate: false },
  })
}

export function useArchiveStrategyMutation() {
  const queryClient = useQueryClient()
  return $api.useMutation('patch', '/api/trading-cycles/{id}/archive', {
    onSuccess: (_data, { params }) => removeFromLists(queryClient, params.path.id),
    onError: (_error, { params }) => refetchAfterFailure(queryClient, params.path.id),
    meta: { invalidate: false },
  })
}
