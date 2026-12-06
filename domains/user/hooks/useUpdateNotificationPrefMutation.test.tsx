import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import type { PropsWithChildren } from 'react'
import { describe, expect, it } from 'vitest'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { apiError, mockApi, type ApiRequest } from '@testing/mockApi'
import { useUpdateNotificationPrefMutation } from './useUpdateNotificationPrefMutation'
import type { User } from '../model/types'

const baseUser = { id: 'user-1', notificationPrefs: {} } as unknown as User

// 서버 상태를 흉내 낸다 — 성공한 PATCH가 이어지는 me 재조회에 반영돼야 한다
function setup(patch: (req: ApiRequest) => unknown, initial: User = baseUser) {
  let server = initial
  mockApi({
    'GET /api/auth/me': () => server as never,
    'PATCH /api/settings/notifications/{type}': async (req) => {
      const reply = await patch(req)
      if (reply === undefined) server = { ...server, notificationPrefs: { ...server.notificationPrefs, [req.params.type]: (req.body as { enabled: boolean }).enabled } }
      return reply as never
    },
  })
  const queryClient = createQueryClient()
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  const { result } = renderHook(() => ({ me: $api.useQuery('get', '/api/auth/me'), pref: useUpdateNotificationPrefMutation() }), { wrapper })
  const meKey = $api.queryOptions('get', '/api/auth/me').queryKey
  return { result, queryClient, prefs: () => queryClient.getQueryData<User>(meKey)?.notificationPrefs }
}

describe('useUpdateNotificationPrefMutation', () => {
  it('rolls back the failed pref in the me cache', async () => {
    const { result, prefs } = setup(() => apiError(500, { detail: 'boom' }))
    await waitFor(() => expect(result.current.me.data).toEqual(baseUser))

    await act(async () => {
      await result.current.pref.mutateAsync({ params: { path: { type: 'TRADING_ALERT' } }, body: { enabled: false } }).catch(() => undefined)
    })

    expect(prefs()).toEqual({})
  })

  it('restores the previous value of the failed pref', async () => {
    const { result, prefs } = setup(() => apiError(500, { detail: 'boom' }), { ...baseUser, notificationPrefs: { TRADING_ALERT: true } })
    await waitFor(() => expect(result.current.me.data?.notificationPrefs).toEqual({ TRADING_ALERT: true }))

    await act(async () => {
      await result.current.pref.mutateAsync({ params: { path: { type: 'TRADING_ALERT' } }, body: { enabled: false } }).catch(() => undefined)
    })

    expect(prefs()).toEqual({ TRADING_ALERT: true })
  })

  it('does not clobber a sibling toggle that already succeeded when this one rolls back', async () => {
    let rejectTradingAlert: () => void = () => undefined
    const { result, prefs } = setup(async (req) => {
      if (req.params.type !== 'TRADING_ALERT') return undefined
      await new Promise<void>((resolve) => { rejectTradingAlert = resolve })
      return apiError(500, { detail: 'boom' })
    })
    await waitFor(() => expect(result.current.me.data).toEqual(baseUser))

    let failing: Promise<unknown> = Promise.resolve()
    act(() => {
      failing = result.current.pref.mutateAsync({ params: { path: { type: 'TRADING_ALERT' } }, body: { enabled: false } }).catch(() => undefined)
    })
    await waitFor(() => expect(prefs()?.TRADING_ALERT).toBe(false))

    await act(async () => {
      await result.current.pref.mutateAsync({ params: { path: { type: 'MARKET_ALERT' } }, body: { enabled: true } })
    })
    expect(prefs()?.MARKET_ALERT).toBe(true)

    act(() => { rejectTradingAlert() })
    await act(async () => { await failing })

    expect(prefs()?.MARKET_ALERT).toBe(true)
    expect(prefs()?.TRADING_ALERT).toBeUndefined()
  })
})
