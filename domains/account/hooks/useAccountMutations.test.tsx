import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { apiError, mockApi } from '@testing/mockApi'
import type { Account } from '../model/types'
import {
  useCreateAccountMutation,
  useDeleteAccountMutation,
  useUpdateAccountMutation,
  useUpdateCredentialsMutation,
} from './useAccountMutations'

const account = (id: string, nickname: string): Account => ({
  id, nickname, accountNoMasked: `${id}-***`, currency: 'USD', apiKeyExpiry: { status: 'NONE' }, broker: 'MOCK',
}) as Account
const accountA = account('account-a', 'A')
const accountB = account('account-b', 'B')
const accountC = account('account-c', 'C')

const listKey = $api.queryOptions('get', '/api/accounts').queryKey
const detailKey = (id: string) => $api.queryOptions('get', '/api/accounts/{id}', { params: { path: { id } } }).queryKey
const listOf = (queryClient: QueryClient) => queryClient.getQueryData<{ items: Account[] }>(listKey)?.items

function setup() {
  const queryClient = createQueryClient()
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  return { queryClient, wrapper }
}

const accountBody = { nickname: 'x' } as never
const idVars = (id: string) => ({ params: { path: { id } } })

describe('account mutations', () => {
  it('자격증명 교체 응답으로 단건·목록 캐시를 갱신한다', async () => {
    const saved = { ...accountA, apiKeyExpiresAt: '2027-10-18T00:00:00+09:00' }
    const { requests } = mockApi({ 'PUT /api/accounts/{id}/credentials': saved as never })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(listKey, { items: [accountA, accountB] })

    const { result } = renderHook(() => useUpdateCredentialsMutation(), { wrapper })
    const body = { appKey: 'new-key-1234', secretKey: 'new-secret-1234' } as never
    await result.current.mutateAsync({ ...idVars(accountA.id), body })

    expect(requests[0]).toMatchObject({ path: '/api/accounts/account-a/credentials', body })
    expect(queryClient.getQueryData(detailKey(accountA.id))).toEqual(saved)
    expect(listOf(queryClient)).toEqual([saved, accountB])
  })

  it('저장 응답의 전체 계좌번호는 단건 캐시에만 두고 목록 캐시에는 넣지 않는다', async () => {
    mockApi({ 'PUT /api/accounts/{id}': { ...accountA, accountNo: '74420614' } as never })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(listKey, { items: [accountA, accountB] })

    const { result } = renderHook(() => useUpdateAccountMutation(), { wrapper })
    await result.current.mutateAsync({ ...idVars(accountA.id), body: accountBody })

    expect(listOf(queryClient)).toEqual([accountA, accountB])
    expect(queryClient.getQueryData(detailKey(accountA.id))).toMatchObject({ accountNo: '74420614' })
  })

  it('등록한 계좌를 목록 캐시에 넣는다', async () => {
    mockApi({ 'POST /api/accounts': accountB as never })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(listKey, { items: [accountA] })

    const { result } = renderHook(() => useCreateAccountMutation(), { wrapper })
    await result.current.mutateAsync({ body: accountBody })

    expect(listOf(queryClient)).toEqual([accountA, accountB])
    expect(queryClient.getQueryData(detailKey(accountB.id))).toEqual(accountB)
  })

  it('수정한 계좌를 목록·단건 캐시에서 바꾼다', async () => {
    const updated = { ...accountA, nickname: 'A edited' }
    mockApi({ 'PUT /api/accounts/{id}': updated as never })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(listKey, { items: [accountA, accountB] })
    queryClient.setQueryData(detailKey(accountA.id), accountA)

    const { result } = renderHook(() => useUpdateAccountMutation(), { wrapper })
    await result.current.mutateAsync({ ...idVars(accountA.id), body: accountBody })

    expect(listOf(queryClient)).toEqual([updated, accountB])
    expect(queryClient.getQueryData(detailKey(accountA.id))).toEqual(updated)
  })

  it('목록 캐시가 없으면 전체 목록을 받아 채운 뒤에야 호출부 onSuccess가 돈다', async () => {
    let resolveList!: () => void
    const listGate = new Promise<void>((resolve) => { resolveList = resolve })
    const { requests } = mockApi({
      'POST /api/accounts': accountC as never,
      'GET /api/accounts': async () => { await listGate; return { items: [accountA, accountB, accountC] } },
    })
    const { queryClient, wrapper } = setup()
    const callback = vi.fn()

    const { result } = renderHook(() => useCreateAccountMutation(), { wrapper })
    const done = result.current.mutateAsync({ body: accountBody }, { onSuccess: callback })

    await waitFor(() => expect(requests.map((r) => r.method)).toEqual(['POST', 'GET']))
    expect(callback).not.toHaveBeenCalled()
    expect(listOf(queryClient)).toBeUndefined()

    resolveList()
    await done

    expect(listOf(queryClient)).toEqual([accountA, accountB, accountC])
    expect(callback).toHaveBeenCalledOnce()
  })

  it('목록 캐시가 없는 수정은 저장한 계좌만이 아니라 전체 목록을 채운다', async () => {
    const updated = { ...accountA, nickname: 'A edited' }
    mockApi({
      'PUT /api/accounts/{id}': updated as never,
      'GET /api/accounts': { items: [updated, accountB, accountC] } as never,
    })
    const { queryClient, wrapper } = setup()
    let listAtCallback: Account[] | undefined

    const { result } = renderHook(() => useUpdateAccountMutation(), { wrapper })
    await result.current.mutateAsync({ ...idVars(accountA.id), body: accountBody }, { onSuccess: () => { listAtCallback = listOf(queryClient) } })

    expect(listOf(queryClient)).toEqual([updated, accountB, accountC])
    expect(queryClient.getQueryData(detailKey(accountA.id))).toEqual(updated)
    expect(listAtCallback).toEqual([updated, accountB, accountC])
  })

  it('목록 캐시가 없는 삭제는 남은 계좌를 받아 채운다', async () => {
    mockApi({
      'DELETE /api/accounts/{id}': undefined as never,
      'GET /api/accounts': { items: [accountB, accountC] } as never,
    })
    const { queryClient, wrapper } = setup()

    const { result } = renderHook(() => useDeleteAccountMutation(), { wrapper })
    await result.current.mutateAsync(idVars(accountA.id))

    expect(listOf(queryClient)).toEqual([accountB, accountC])
  })

  it('삭제한 계좌의 단건·하위 조회는 지우고 목록에서 빼며 종속 조회는 무효화한다', async () => {
    mockApi({ 'DELETE /api/accounts/{id}': undefined as never })
    const { queryClient, wrapper } = setup()
    const pricesKey = (accountId: string) => ['get', '/api/accounts/{accountId}/prices', { params: { path: { accountId } } }]
    const dependent = [
      ['get', '/api/trading-cycles', undefined],
      ['get', '/api/stats/summary', undefined],
      ['get', '/api/daily-trades', { params: { query: { from: '2026-07-01', to: '2026-07-07' } } }],
    ]
    queryClient.setQueryData(listKey, { items: [accountA, accountB] })
    queryClient.setQueryData(detailKey(accountA.id), accountA)
    queryClient.setQueryData(detailKey(accountB.id), accountB)
    queryClient.setQueryData(pricesKey(accountA.id), { prices: [] })
    queryClient.setQueryData(pricesKey(accountB.id), { prices: [] })
    for (const key of dependent) queryClient.setQueryData(key, {})

    const { result } = renderHook(() => useDeleteAccountMutation(), { wrapper })
    await result.current.mutateAsync(idVars(accountA.id))

    expect(listOf(queryClient)).toEqual([accountB])
    expect(queryClient.getQueryData(detailKey(accountA.id))).toBeUndefined()
    expect(queryClient.getQueryData(pricesKey(accountA.id))).toBeUndefined()
    expect(queryClient.getQueryData(detailKey(accountB.id))).toEqual(accountB)
    expect(queryClient.getQueryData(pricesKey(accountB.id))).toBeDefined()
    for (const key of dependent) expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
  })
})

describe('account mutation 실패 알림', () => {
  it.each([
    ['수정', () => useUpdateAccountMutation(), 'PUT /api/accounts/{id}', idVars('account-a') as unknown as Record<string, unknown>],
    ['삭제', () => useDeleteAccountMutation(), 'DELETE /api/accounts/{id}', idVars('account-a') as unknown as Record<string, unknown>],
  ] as const)('%s이 거절되면 서버 detail을 전역 토스트 한 번으로 띄운다', async (_name, useHook, key, vars) => {
    mockApi({ [key]: () => apiError(400, { detail: '거절됨' }) } as never)
    const { wrapper } = setup()

    const { result } = renderHook(useHook as () => { mutateAsync: (v: never) => Promise<unknown> }, { wrapper })
    await expect(result.current.mutateAsync({ ...vars, body: accountBody } as never)).rejects.toThrow()

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('거절됨'))
    expect(toast.error).toHaveBeenCalledOnce()
  })

  it.each([
    ['등록', () => useCreateAccountMutation(), 'POST /api/accounts', { body: accountBody }],
    ['자격증명 수정', () => useUpdateCredentialsMutation(), 'PUT /api/accounts/{id}/credentials', { ...idVars('account-a'), body: accountBody }],
  ] as const)('%s 실패는 토스트를 띄우지 않는다(호출부가 인라인으로 안내)', async (_name, useHook, key, vars) => {
    mockApi({ [key]: () => apiError(400, { detail: '거절됨' }) } as never)
    const { wrapper } = setup()

    const { result } = renderHook(useHook as () => { mutateAsync: (v: never) => Promise<unknown> }, { wrapper })
    await expect(result.current.mutateAsync(vars as never)).rejects.toThrow()

    // 토스트는 동적 import 뒤에 뜨므로 한 틱 이상 기다려 본다
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(toast.error).not.toHaveBeenCalled()
  })
})
