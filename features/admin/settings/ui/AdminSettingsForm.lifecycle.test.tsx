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

vi.mock('@entities/meta', async () => {
  const { testLabelOf, testMeta } = await import('@entities/meta/__fixtures__/testMeta')
  return { useMeta: () => ({
    meta: { strategyTypes: [], etfBenchmarkSymbols: testMeta.etfBenchmarkSymbols },
    labelOf: testLabelOf,
  }) }
})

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
    const { queryClient, requests, stats, users } = await setup()
    const user = userEvent.setup()

    await user.click(screen.getByRole('switch', { name: '관리자 승인 필요' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))

    // 비활성 캐시인 사용자 목록·통계도 다시 받는다(refetchType 'all')
    await waitFor(() => expect(getsOf(requests, '/api/admin/users')).toHaveLength(1))
    await waitFor(() => expect(getsOf(requests, '/api/admin/dashboard/stats')).toHaveLength(1))
    expect(routerRefreshMock).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: /저장 중/ })).toBeDisabled()
    expect(toastSuccessMock).not.toHaveBeenCalled()

    // 목록 밖 값은 입력칸에서 막히므로 검증 오류는 서버값으로 만든다 — 값을 한 번 바꿔 재검증시킨다
    const unsupported = structuredClone(settings)
    unsupported.auth.approvalRequired = false
    unsupported.benchmarks!.etf.allowedValues = ['SPY', 'QQQ', 'XYZ']
    act(() => { queryClient.setQueryData(SETTINGS_KEY, unsupported) })
    await user.click(await screen.findByRole('radio', { name: 'QQQ 기본값' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('지원하지 않는 종목입니다: XYZ')

    await act(async () => {
      users.resolve({ items: [], hasMore: false })
      await Promise.resolve()
    })
    expect(screen.getByRole('button', { name: /저장 중/ })).toBeDisabled()
    expect(toastSuccessMock).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toBeInTheDocument()

    await act(async () => {
      stats.resolve({ pendingCount: 0 })
    })
    await waitFor(() => expect(screen.queryByRole('button', { name: /저장 중/ })).not.toBeInTheDocument())
    expect(toastSuccessMock).toHaveBeenCalledWith('운영 설정을 저장했습니다')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  }, 15000)

  // 저장 응답이 캐시에 들어가 서버값이 바뀌면 저장한 필드는 더 이상 "편집함"이 아니다 — 다음 서버값도 따라가야 한다
  it('clears dirty state after a successful save so saved fields follow later server data', async () => {
    const { queryClient } = await setup()
    const user = userEvent.setup()

    await user.click(screen.getByRole('switch', { name: '토스증권' }))
    await user.click(screen.getByRole('button', { name: /변경 저장/ }))
    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('운영 설정을 저장했습니다'))
    expect(screen.getByText('변경 사항이 없습니다.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /변경 저장/ })).toBeDisabled()
    expect(screen.getByRole('switch', { name: '토스증권' })).not.toBeChecked()

    // 다른 관리자가 같은 필드를 다시 켰다
    await act(async () => {
      queryClient.setQueryData(SETTINGS_KEY, settings)
    })
    await waitFor(() => expect(screen.getByRole('switch', { name: '토스증권' })).toBeChecked())
    expect(screen.getByText('변경 사항이 없습니다.')).toBeInTheDocument()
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
})
