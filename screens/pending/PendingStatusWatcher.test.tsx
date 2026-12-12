import { describe, it, expect, vi, afterEach } from 'vitest'
import { waitFor, act } from '@testing-library/react'
import { useRouter } from 'next/navigation'
import { renderApp } from '@testing/renderApp'
import { mockApi } from '@testing/mockApi'
import { PendingStatusWatcher } from '@screens/pending/PendingStatusWatcher'

const me = (status: string) => ({ id: 'u1', status }) as never

describe('PendingStatusWatcher', () => {
  afterEach(() => vi.useRealTimers())

  it.each([
    ['ACTIVE', '/dashboard'],
    ['REJECTED', '/rejected'],
  ])('%s 응답이면 %s로 replace', async (status, path) => {
    mockApi({ 'GET /api/auth/me': me(status) })
    renderApp(<PendingStatusWatcher />)
    const router = useRouter()
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(path))
  })

  it('PENDING이면 이동하지 않는다', async () => {
    const api = mockApi({ 'GET /api/auth/me': me('PENDING') })
    const { queryClient } = renderApp(<PendingStatusWatcher />)
    await waitFor(() => expect(queryClient.getQueryData(['get', '/api/auth/me'])).toBeDefined())
    await act(async () => {}) // 데이터가 들어온 뒤의 effect까지 흘려보낸다
    expect(api.requests.length).toBeGreaterThan(0)
    expect(useRouter().replace).not.toHaveBeenCalled()
  })

  it('30초 뒤 다시 조회하고 상태가 바뀌면 이동한다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let status = 'PENDING'
    const api = mockApi({ 'GET /api/auth/me': () => me(status) })
    renderApp(<PendingStatusWatcher />)
    await waitFor(() => expect(api.requests).toHaveLength(1))
    status = 'ACTIVE'
    await act(() => vi.advanceTimersByTimeAsync(30_000))
    await waitFor(() => expect(useRouter().replace).toHaveBeenCalledWith('/dashboard'))
    expect(api.requests).toHaveLength(2)
  })
})
