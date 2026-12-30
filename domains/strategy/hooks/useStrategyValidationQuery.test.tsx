import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { apiError, mockApi, type ApiRequest } from '@testing/mockApi'
import type { StrategyRequest, StrategyValidation } from '../model/types'
import { STRATEGY_VALIDATION_DEBOUNCE_MS, useStrategyValidationQuery } from './useStrategyQueries'

const CREATE = 'POST /api/accounts/{accountId}/trading-cycle-validations' as const
// 핸들러 대역 — 매 호출의 바디를 기록하고 mock이 돌려준 응답을 낸다
const validate = vi.fn<(req: ApiRequest) => unknown>()
const bodies = () => validate.mock.calls.map(([req]) => req.body)
const install = () => mockApi({ [CREATE]: (req: ApiRequest) => validate(req) as never })

type Body = Pick<StrategyRequest, 'type' | 'initialDeposit'>

const result = (detail: string | null, minSeed: number | null = null): StrategyValidation => ({
  fieldErrors: detail ? [{ field: null, detail }] : [],
  warnings: [],
  derived: { basePrice: null, minSeed, skipReason: null, availableCash: null },
})

function renderValidation(initial: Body, keepWhile?: (a: Body, b: Body) => boolean) {
  const client = createQueryClient()
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return renderHook(
    ({ body }: { body: Body }) => useStrategyValidationQuery({ kind: 'create', accountId: 'a1' }, body, { enabled: true, keepWhile }),
    { wrapper, initialProps: { body: initial } },
  )
}

// 디바운스 타이머와 응답 Promise를 함께 흘려보낸다
const flush = async (ms = 0) => {
  await act(() => vi.advanceTimersByTimeAsync(ms))
  // 응답 → 캐시 → 렌더 통지가 0ms 타이머로 이어진다
  for (let i = 0; i < 5; i++) await act(() => vi.advanceTimersByTimeAsync(0))
}

describe('useStrategyValidationQuery', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    validate.mockReset()
  })
  afterEach(() => vi.useRealTimers())

  it('입력이 멈춘 뒤 한 번만 부르고, 디바운스 대기 중에는 current가 없다', async () => {
    install()
    validate.mockReturnValue(result(null))
    const { result: hook, rerender } = renderValidation({ type: 'INFINITE', initialDeposit: 1 })
    await flush()
    expect(validate).toHaveBeenCalledTimes(1)
    expect(hook.current.current).toEqual(result(null))

    rerender({ body: { type: 'INFINITE', initialDeposit: 2 } })
    await flush(100)
    rerender({ body: { type: 'INFINITE', initialDeposit: 3 } })
    await flush(100)
    // 지난 입력의 결과가 남아 있어도 지금 입력의 결과가 아니므로 제출 판정에 쓰지 않는다
    expect(hook.current.current).toBeUndefined()
    expect(validate).toHaveBeenCalledTimes(1)

    await flush(STRATEGY_VALIDATION_DEBOUNCE_MS)
    expect(validate).toHaveBeenCalledTimes(2)
    expect(validate.mock.lastCall?.[0]).toMatchObject({ path: '/api/accounts/a1/trading-cycle-validations', body: { type: 'INFINITE', initialDeposit: 3 } })
    expect(hook.current.current).toEqual(result(null))
  })

  it('늦게 온 이전 입력의 응답이 최신 입력의 결과를 덮지 않는다', async () => {
    install()
    let resolveSlow: (v: StrategyValidation) => void = () => {}
    validate
      .mockImplementationOnce(() => new Promise((r) => { resolveSlow = r }))
      .mockReturnValueOnce(result(null))
    const { result: hook, rerender } = renderValidation({ type: 'INFINITE', initialDeposit: 1 })
    await flush()

    rerender({ body: { type: 'INFINITE', initialDeposit: 2 } })
    await flush(STRATEGY_VALIDATION_DEBOUNCE_MS)
    expect(hook.current.current).toEqual(result(null))

    await act(async () => { resolveSlow(result('이전 입력의 거절')) })
    expect(hook.current.current).toEqual(result(null))
    expect(hook.current.data).toEqual(result(null))
  })

  it('keepWhile이 참인 동안만 표시용 data를 이어 쓴다', async () => {
    install()
    validate.mockReturnValueOnce(result(null, 500)).mockReturnValue(new Promise(() => {}))
    const sameType = (a: Body, b: Body) => a.type === b.type
    const { result: hook, rerender } = renderValidation({ type: 'INFINITE', initialDeposit: 1 }, sameType)
    await flush()

    rerender({ body: { type: 'INFINITE', initialDeposit: 2 } })
    await flush(STRATEGY_VALIDATION_DEBOUNCE_MS) // 새 응답 대기(placeholder)
    expect(hook.current.data?.derived?.minSeed).toBe(500)
    expect(hook.current.current).toBeUndefined()

    rerender({ body: { type: 'PRIVACY', initialDeposit: 2 } })
    await flush(100) // 디바운스 대기 — 유형이 바뀌면 이전 유형의 최소 시드를 쓰지 않는다
    expect(hook.current.data).toBeUndefined()
  })

  it('같은 입력의 재조회가 실패해도 받아 둔 거절은 그 입력의 결과로 남는다', async () => {
    install()
    validate.mockReturnValueOnce(result('이미 같은 종목의 전략이 있습니다.')).mockReturnValue(apiError(404))
    const { result: hook } = renderValidation({ type: 'INFINITE', initialDeposit: 1 })
    await flush()
    expect(hook.current.current?.fieldErrors[0]?.detail).toBe('이미 같은 종목의 전략이 있습니다.')
    await act(async () => { await hook.current.refetch() })
    await flush()
    expect(hook.current.current?.fieldErrors[0]?.detail).toBe('이미 같은 종목의 전략이 있습니다.')
  })

  it('429·503은 한 번 다시 부르고, 404는 다시 부르지 않고 isError가 된다', async () => {
    install()
    validate.mockReturnValueOnce(apiError(503)).mockReturnValueOnce(result(null))
    const first = renderValidation({ type: 'INFINITE', initialDeposit: 1 })
    await flush(5_000)
    expect(validate).toHaveBeenCalledTimes(2)
    expect(first.result.current.current).toEqual(result(null))

    validate.mockReset()
    validate.mockReturnValue(apiError(404))
    const second = renderValidation({ type: 'INFINITE', initialDeposit: 9 })
    await flush(5_000)
    expect(validate).toHaveBeenCalledTimes(1)
    expect(second.result.current.isError).toBe(true)
    expect(second.result.current.current).toBeUndefined()
  })

  it('400 ProblemDetail의 fieldErrors는 그대로, 없으면 detail을 필드 없는 거절로 받는다', async () => {
    install()
    validate.mockReturnValueOnce(apiError(400, { detail: 'x', fieldErrors: [{ field: 'initialDeposit', detail: '시드가 작습니다' }] }))
    const first = renderValidation({ type: 'INFINITE', initialDeposit: 1 })
    await flush()
    expect(first.result.current.current?.fieldErrors).toEqual([{ field: 'initialDeposit', detail: '시드가 작습니다' }])
    expect(bodies()).toEqual([{ type: 'INFINITE', initialDeposit: 1 }])

    validate.mockReturnValueOnce(apiError(400, { detail: 'DCA 규칙이 없습니다' }))
    const second = renderValidation({ type: 'DCA', initialDeposit: 2 })
    await flush()
    expect(second.result.current.current?.fieldErrors).toEqual([{ field: null, detail: 'DCA 규칙이 없습니다' }])
  })
})
