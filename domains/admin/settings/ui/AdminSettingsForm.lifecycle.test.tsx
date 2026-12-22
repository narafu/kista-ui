import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiError, mockApi, type ApiRequest } from '@testing/mockApi'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { renderApp } from '@testing/renderApp'
import type { RuntimeConfig } from '../model/runtimeSettings'
import { AdminSettingsForm } from './AdminSettingsForm'

const { toastErrorMock, toastSuccessMock, routerRefreshMock } = vi.hoisted(() => ({
  routerRefreshMock: vi.fn(),
  toastErrorMock: vi.fn(),
  toastSuccessMock: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: routerRefreshMock }),
}))

vi.mock('sonner', () => ({
  toast: { error: toastErrorMock, success: toastSuccessMock },
}))

const settings: RuntimeConfig = {
  auth: { approvalRequired: true },
  brokers: { TOSS: { enabled: true }, MOCK: { enabled: true }, MERITZ: { enabled: true } },
  benchmarks: {
    etf: { allowedValues: ['SPY', 'QQQ'], defaultValue: 'SPY' },
  },
  strategies: {
    INFINITE: { enabled: true, fields: {
      ticker: { customizable: true, allowedValues: ['SOXL', 'TQQQ'], defaultValue: 'SOXL' },
      divisionCount: { customizable: true, allowedValues: [20, 30], defaultValue: 20 },
    } },
    PRIVACY: { enabled: true, fields: { ticker: { customizable: false, allowedValues: ['SOXL'], defaultValue: 'SOXL' } } },
    VR: { enabled: true, fields: {
      ticker: { customizable: false, allowedValues: ['TQQQ'], defaultValue: 'TQQQ' },
      recurringMode: { customizable: true, allowedValues: ['DEPOSIT', 'HOLD', 'WITHDRAW'], defaultValue: 'HOLD' },
      bandWidth: { customizable: true, allowedValues: [10, 15], defaultValue: 15 },
      intervalWeeks: { customizable: true, allowedValues: [1, 2], defaultValue: 2 },
    } },
    DCA: { enabled: false, fields: { ticker: { customizable: true, allowedValues: ['UPRO', 'QLD'], defaultValue: 'UPRO' } } },
  },
}

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve
    reject = promiseReject
  })
  return { promise, reject, resolve }
}

const SETTINGS_KEY = ['get', '/api/admin/settings']

// 사용자 목록·통계는 화면 밖(비활성) 캐시다 — 승인 정책을 끄면 refetchType 'all'로 다시 받아야 한다. 그 재조회 응답은 테스트가 쥔다
async function setup() {
  const users = deferred<unknown>()
  const stats = deferred<unknown>()
  let server = settings
  let hold = false
  const { requests } = mockApi({
    'GET /api/admin/settings': () => server as never,
    'PUT /api/admin/settings': (req) => {
      server = req.body as RuntimeConfig
      return server as never
    },
    'GET /api/admin/users': () => (hold ? users.promise : { items: [], hasMore: false }) as never,
    'GET /api/admin/dashboard/stats': () => (hold ? stats.promise : { pendingCount: 1 }) as never,
  })
  const queryClient = createQueryClient()
  // 화면 밖에서 이미 받아 둔 캐시(비활성) — 이 뒤의 재조회만 붙잡는다
  await queryClient.prefetchQuery($api.queryOptions('get', '/api/admin/users'))
  await queryClient.prefetchQuery($api.queryOptions('get', '/api/admin/dashboard/stats'))
  hold = true
  queryClient.setQueryData(SETTINGS_KEY, settings)
  requests.length = 0
  renderApp(<AdminSettingsForm />, { queryClient })
  return { queryClient, requests, stats, users }
}

const getsOf = (requests: ApiRequest[], path: string) => requests.filter((r) => r.method === 'GET' && r.path === path)

describe('AdminSettingsForm mutation lifecycle', () => {
  beforeEach(() => {
    toastErrorMock.mockReset()
    toastSuccessMock.mockReset()
    routerRefreshMock.mockReset()
  })

  // 전체 스위트(1000+개 테스트) 동시 실행 시 CPU 경합으로 기본 5000ms를 넘겨 타임아웃되는 사례가
  // 있었다 — 이 테스트는 실제 wall-clock 지연에 취약한 다단 act()/waitFor() 시퀀스라 여유를 둔다.
  it('stays pending and defers success UI until every required approval refetch settles', async () => {
    const { requests, stats, users } = await setup()
    const user = userEvent.setup()

    await user.click(screen.getByRole('switch', { name: '관리자 승인 필요' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))

    // 비활성 캐시인 사용자 목록·통계도 다시 받는다(refetchType 'all')
    await waitFor(() => expect(getsOf(requests, '/api/admin/users')).toHaveLength(1))
    await waitFor(() => expect(getsOf(requests, '/api/admin/dashboard/stats')).toHaveLength(1))
    expect(routerRefreshMock).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: /저장 중/ })).toBeDisabled()
    expect(toastSuccessMock).not.toHaveBeenCalled()

    await act(async () => {
      users.resolve({ items: [], hasMore: false })
      await Promise.resolve()
    })
    expect(screen.getByRole('button', { name: /저장 중/ })).toBeDisabled()
    expect(toastSuccessMock).not.toHaveBeenCalled()

    await act(async () => {
      stats.resolve({ pendingCount: 0 })
    })
    await waitFor(() => expect(screen.queryByRole('button', { name: /저장 중/ })).not.toBeInTheDocument())
    expect(toastSuccessMock).toHaveBeenCalledWith('운영 설정을 저장했습니다')
  }, 15000)

  // 저장 응답이 새 기본값이 된다 — 저장한 값이 남고 "편집함"은 풀린다
  it('clears dirty state after a successful save and keeps the saved values', async () => {
    await setup()
    const user = userEvent.setup()

    await user.click(screen.getByRole('switch', { name: '토스증권' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))
    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('운영 설정을 저장했습니다'))
    expect(screen.getByText('변경 사항이 없습니다.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /변경 저장/ })).toBeDisabled()
    expect(screen.getByRole('switch', { name: '토스증권' })).not.toBeChecked()

    // 변경 취소는 저장한 값으로 되돌린다(처음 받은 값이 아니라)
    await user.click(screen.getByRole('switch', { name: '메리츠증권' }))
    await user.click(screen.getByRole('button', { name: /변경 취소/ }))
    expect(screen.getByRole('switch', { name: '토스증권' })).not.toBeChecked()
    expect(screen.getByRole('switch', { name: '메리츠증권' })).toBeChecked()
  }, 15000)

  it('still reports success when a required refetch rejects after the save was applied', async () => {
    const { queryClient, stats, users } = await setup()
    const unhandledRejection = vi.fn()
    const user = userEvent.setup()
    process.on('unhandledRejection', unhandledRejection)

    try {
      await user.click(screen.getByRole('switch', { name: '관리자 승인 필요' }))
      await user.click(screen.getByRole('button', { name: /변경 저장/ }))

      await waitFor(() => expect(queryClient.isMutating()).toBe(1))
      await act(async () => {
        stats.resolve(apiError(500))
        await Promise.resolve()
      })
      expect(screen.getByRole('button', { name: /저장 중/ })).toBeDisabled()
      expect(toastErrorMock).not.toHaveBeenCalled()
      expect(toastSuccessMock).not.toHaveBeenCalled()

      await act(async () => {
        users.resolve({ items: [], hasMore: false })
      })
      await waitFor(() => expect(queryClient.isMutating()).toBe(0))
      expect(toastErrorMock).not.toHaveBeenCalled()
      expect(toastSuccessMock).toHaveBeenCalledWith('운영 설정을 저장했습니다')
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      expect(unhandledRejection).not.toHaveBeenCalled()
    } finally {
      process.off('unhandledRejection', unhandledRejection)
    }
  }, 15000)

  // 저장은 설정 전체를 보낸다 — 옛 값이 남으면 건드리지 않은 항목까지 되돌린다
  it('캐시의 옛 값으로 열려도 편집 전이면 새 서버값을 따라가 저장에 싣는다', async () => {
    const latest = structuredClone(settings)
    latest.brokers.TOSS.enabled = false
    const { requests } = mockApi({
      'GET /api/admin/settings': latest as never,
      'PUT /api/admin/settings': (req) => req.body as never,
    })
    const queryClient = createQueryClient()
    queryClient.setQueryData(SETTINGS_KEY, settings, { updatedAt: Date.now() - 60_000 })
    renderApp(<AdminSettingsForm />, { queryClient })
    const user = userEvent.setup()

    await waitFor(() => expect(screen.getByRole('switch', { name: '토스증권' })).not.toBeChecked())
    await user.click(screen.getByRole('switch', { name: '메리츠증권' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))
    await waitFor(() => expect(requests.some((r) => r.method === 'PUT')).toBe(true))
    expect((requests.find((r) => r.method === 'PUT')!.body as RuntimeConfig).brokers).toEqual({
      TOSS: { enabled: false }, MOCK: { enabled: true }, MERITZ: { enabled: false },
    })
  }, 15000)

  it('편집을 시작한 뒤 도착한 서버값은 편집한 값을 지우지 않는다', async () => {
    const { queryClient } = await setup()
    const user = userEvent.setup()
    await user.click(screen.getByRole('switch', { name: '메리츠증권' }))

    const latest = structuredClone(settings)
    latest.brokers.TOSS.enabled = false
    // React Query는 구독자에게 다음 매크로태스크에 알린다 — 새 값이 폼에 닿은 뒤에 단언한다
    await act(async () => {
      queryClient.setQueryData(SETTINGS_KEY, latest)
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(screen.getByRole('switch', { name: '메리츠증권' })).not.toBeChecked()

    // 변경 취소는 그사이 도착한 마지막 서버값으로 되돌린다
    await user.click(screen.getByRole('button', { name: /변경 취소/ }))
    await waitFor(() => expect(screen.getByRole('switch', { name: '토스증권' })).not.toBeChecked())
    expect(screen.getByRole('switch', { name: '메리츠증권' })).toBeChecked()
  }, 15000)

  // 저장 응답이 폼 전체를 다시 채운다 — 저장 중 편집을 받으면 그 값이 말없이 사라진다
  it('저장이 끝날 때까지 편집을 받지 않는다', async () => {
    const put = deferred<unknown>()
    mockApi({
      'GET /api/admin/settings': settings as never,
      'PUT /api/admin/settings': () => put.promise as never,
    })
    const queryClient = createQueryClient()
    queryClient.setQueryData(SETTINGS_KEY, settings)
    renderApp(<AdminSettingsForm />, { queryClient })
    const user = userEvent.setup()
    await user.click(screen.getByRole('switch', { name: '토스증권' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))
    await screen.findByRole('button', { name: /저장 중/ })

    // jsdom은 inert를 구현하지 않는다 — 클릭이 막히는지 대신 속성이 편집 구역 전체에 붙는지 본다
    const controls = [
      screen.getByRole('switch', { name: '메리츠증권' }),
      screen.getByRole('radio', { name: '20 기본값' }),
      screen.getByRole('textbox', { name: '분할 수 추가' }),
      screen.getByRole('checkbox', { name: 'QQQ 허용' }),
    ]
    controls.forEach((control) => expect(control.closest('[inert]')).not.toBeNull())

    const saved = structuredClone(settings)
    saved.brokers.TOSS.enabled = false
    await act(async () => { put.resolve(saved) })
    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('운영 설정을 저장했습니다'))
    controls.forEach((control) => expect(control.closest('[inert]')).toBeNull())
  }, 15000)

  it('저장 전에 출발한 조회가 늦게 도착해도 저장한 값을 되돌리지 않는다', async () => {
    const lateGet = deferred<unknown>()
    mockApi({
      'GET /api/admin/settings': () => lateGet.promise as never,
      'PUT /api/admin/settings': (req) => req.body as never,
    })
    const queryClient = createQueryClient()
    queryClient.setQueryData(SETTINGS_KEY, settings, { updatedAt: Date.now() - 60_000 })
    renderApp(<AdminSettingsForm />, { queryClient })
    const user = userEvent.setup()
    await user.click(screen.getByRole('switch', { name: '토스증권' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))
    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalled())

    await act(async () => {
      lateGet.resolve(settings)
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
    expect(screen.getByRole('switch', { name: '토스증권' })).not.toBeChecked()
  }, 15000)
})
