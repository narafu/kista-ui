import type { QueryClient, QueryKey } from '@tanstack/react-query'

export function upsertById<T extends { id: string }>(items: T[], saved: T): T[] {
  const exists = items.some((item) => item.id === saved.id)

  if (!exists) return [...items, saved]

  return items.map((item) => (item.id === saved.id ? saved : item))
}

// 전량형 목록 봉투(`{ items }`) 캐시
type ItemsEnvelope<T> = { items: T[] }

interface ListSyncTarget {
  queryKey: QueryKey
  fetchCompleteList: () => Promise<unknown>
}

// 저장 응답으로 목록 캐시를 고친다. 캐시가 비어 있으면 전체 목록을 받아 채운다 — 비워 두면 다음 진입이 Router Cache의
// 옛 RSC payload(저장 전 목록)를 hydrate한다(e2e account-cache-consistency)
async function synchronizeOneListQuery<T>(
  queryClient: QueryClient,
  target: ListSyncTarget,
  update: (items: T[]) => T[],
): Promise<void> {
  const list = queryClient.getQueryData<ItemsEnvelope<T>>(target.queryKey)
  if (list !== undefined) {
    queryClient.setQueryData<ItemsEnvelope<T>>(target.queryKey, { ...list, items: update(list.items) })
    return
  }

  await target.fetchCompleteList()
}

export async function synchronizeListQueries<T>(
  queryClient: QueryClient,
  targets: ListSyncTarget[],
  update: (items: T[]) => T[],
): Promise<void> {
  const results = await Promise.allSettled(
    targets.map((target) => synchronizeOneListQuery(queryClient, target, update)),
  )

  for (const result of results) {
    if (result.status === 'rejected') throw result.reason
  }
}
