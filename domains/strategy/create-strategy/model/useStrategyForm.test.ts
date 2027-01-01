import { act, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { useEffect } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { todayKst } from '@shared/lib/format/date'
import type { components } from '@shared/lib/api-types'
import type { MetaBundle, StrategyTypeMeta } from '@domains/meta/model/types'
import { strategyTypeMeta } from '@domains/meta/__fixtures__/testMeta'
import { strategy, VR_RAMP_DEFAULTS_FIXTURE } from '@domains/strategy/model/fixtures'
import type { Strategy } from '@domains/strategy/model/types'
import { apiError, mockApi, type ApiRequest } from '@testing/mockApi'
import { renderAppHook } from '@testing/renderApp'
import { useStrategyForm } from './useStrategyForm'
import { deriveRuntimeFields, holdingsValueOf, isBelowMinSeed, isInvalidSeed, usableStrategyTypes } from './strategyFormRuntime'

// todayKst() 기준 며칠 뒤/전 날짜를 yyyy-MM-dd로 계산 (달력일 산술만 필요 — UTC로 취급해도 안전)
function addDaysToKstDate(days: number): string {
  const [y, m, d] = todayKst().split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

// 메타(관리자 운영 설정) — 렌더할 때 아래 값으로 만든다
type VrRampTable = NonNullable<StrategyTypeMeta['vrRampDefaults']>
const runtimeRecurringMode = { defaultValue: 'HOLD' as 'DEPOSIT' | 'HOLD' | 'WITHDRAW' }
// 램프 단계(주) — 바디에는 싣지 않는 값(메타 스키마가 요구해 채운다)
const RAMP_STEPS = { gGraceWeeks: 52, gStepWeeks: 26, pGraceWeeks: 52, pStepWeeks: 26 }
const rampTable = (over: Partial<VrRampTable> = {}): VrRampTable => ({
  DEPOSIT: { ...VR_RAMP_DEFAULTS_FIXTURE.DEPOSIT, ...RAMP_STEPS },
  HOLD: { ...VR_RAMP_DEFAULTS_FIXTURE.HOLD, ...RAMP_STEPS },
  WITHDRAW: { ...VR_RAMP_DEFAULTS_FIXTURE.WITHDRAW, ...RAMP_STEPS },
  ...over,
})
// 메타 VR 램프 기본값표 — 기본은 없음(구버전 api, 고정표로 대체)
const vrRampMeta = { value: undefined as VrRampTable | undefined }
const hookMeta = (): Partial<MetaBundle> => ({
  strategyTypes: [
    strategyTypeMeta({ code: 'INFINITE', availableTickers: ['TSLA'], divisionCounts: [20, 30, 40], fields: { ticker: { customizable: true, allowedValues: ['TSLA'], defaultValue: 'TSLA' }, divisionCount: { customizable: true, allowedValues: [20, 30, 40], defaultValue: 20 } } }),
    strategyTypeMeta({ code: 'PRIVACY', availableTickers: ['SOXL'], requiresPrivacyBase: true, tickerFixed: true, fields: { ticker: { customizable: false, allowedValues: ['SOXL'], defaultValue: 'SOXL' } } }),
    strategyTypeMeta({ code: 'VR', availableTickers: ['TQQQ'], tickerFixed: true, vrRampDefaults: vrRampMeta.value, fields: { ticker: { customizable: false, allowedValues: ['TQQQ'], defaultValue: 'TQQQ' }, recurringMode: { customizable: true, allowedValues: ['DEPOSIT', 'HOLD', 'WITHDRAW'], defaultValue: runtimeRecurringMode.defaultValue }, bandWidth: { customizable: true, allowedValues: [10, 15, 20], defaultValue: 15 }, intervalWeeks: { customizable: true, allowedValues: [1, 2, 4], defaultValue: 2 } } }),
  ],
  tickers: [{ code: 'TSLA' }, { code: 'SOXL' }, { code: 'TQQQ' }] as MetaBundle['tickers'],
  approvalRequired: false,
})

// 네트워크 경계 대역 — 저장 요청의 바디·경로 변수는 받은 요청에서 꺼내 이 spy에 넘긴다(바디 단언은 그대로)
const mockCreateMutate = vi.fn()
const mockUpdateMutate = vi.fn()
const mutateParams = { create: [] as unknown[], update: [] as unknown[] }
// 등록 응답의 todayOpenBatchMissed
const createResponse = { todayOpenBatchMissed: false }
// 현재가 조회(계좌, 종목) 기록
const pricesQueryMock = vi.fn()
// 예수금 대역 — 옛 시드 모델 mock처럼 유형을 바꿔도 이 값을 유지한다(auto=false면 손대지 않는다).
// reset으로 넣어 입력 이벤트(경고 표시 시점)로 세지 않는다
const seed = { value: 1200 as number | null, auto: true }
function useFormUnderTest(options: Parameters<typeof useStrategyForm>[0]) {
  const model = useStrategyForm(options)
  const type = model.form.watch('type')
  useEffect(() => {
    if (seed.auto) model.form.reset({ ...model.form.getValues(), initialDeposit: seed.value })
  }, [type]) // eslint-disable-line react-hooks/exhaustive-deps
  return model
}

// 서버 검증 응답의 파생값(시드 미리보기)
const seedPreviewState = {
  data: {
    basePrice: 100 as number | null,
    minSeed: 500 as number | null,
    skipReason: null as string | null,
    availableCash: null as number | null,
  },
}

// 서버 검증 응답 — isError면 500, gate를 쥐고 있으면 응답을 보류한다(지금 입력의 결과 없음)
const validationState = {
  fieldErrors: [] as { field: string | null; detail: string }[],
  warnings: [] as components['schemas']['StrategyValidationWarning'][],
  isError: false,
  gate: Promise.resolve(),
}
let requests: ApiRequest[]
const validationRequests = () => requests.filter((r) => r.path.endsWith('-validations'))
const lastValidation = () => validationRequests().at(-1)

// 막힌 제출이 요청을 보내지 않았는지 보기 전에 — 보냈다면 도착할 시간을 준다
const flush = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)))

// 다음 검증 응답부터 보류한다 — 돌려준 함수로 푼다
function holdValidation() {
  let release = () => {}
  validationState.gate = new Promise<void>((resolve) => { release = resolve })
  return () => act(async () => release())
}

async function answerValidation() {
  if (validationState.isError) return apiError(500)
  await validationState.gate
  return { fieldErrors: validationState.fieldErrors, warnings: validationState.warnings, derived: { ...seedPreviewState.data } }
}

beforeEach(() => {
  mockCreateMutate.mockClear()
  mockUpdateMutate.mockClear()
  mutateParams.create = []
  mutateParams.update = []
  pricesQueryMock.mockClear()
  createResponse.todayOpenBatchMissed = false
  validationState.gate = Promise.resolve()
  ;({ requests } = mockApi({
    'GET /api/accounts/{accountId}/prices': (req) => {
      pricesQueryMock(req.params.accountId, req.query.getAll('tickers'))
      return { prices: [] }
    },
    'POST /api/accounts/{accountId}/trading-cycle-validations': answerValidation,
    'POST /api/trading-cycles/{id}/update-validations': answerValidation,
    'POST /api/accounts/{accountId}/trading-cycles': (req) => {
      mutateParams.create.push({ path: req.params })
      mockCreateMutate(req.body)
      return strategy({ accountId: req.params.accountId, todayOpenBatchMissed: createResponse.todayOpenBatchMissed })
    },
    'PUT /api/trading-cycles/{id}': (req) => {
      mutateParams.update.push({ path: req.params })
      mockUpdateMutate(req.body)
      return strategy({ id: req.params.id, accountId: 'account-1' })
    },
    'GET /api/trading-cycles': { items: [] },
    'GET /api/accounts/{accountId}/trading-cycles': { items: [] },
  }))
})

type HookOptions = Parameters<typeof useStrategyForm>[0]
// 렌더 후 검증이 지금 입력까지 끝나기를 기다린다(첫 바디는 바로, 예수금 대역이 바꾼 바디는 디바운스 뒤에 나간다)
async function renderForm(options: HookOptions, { settle = true, meta = hookMeta() } = {}) {
  const rendered = renderAppHook(() => useFormUnderTest(options), { meta })
  const { result, queryClient } = rendered
  const settled = async () => {
    await waitFor(() => {
      expect(JSON.stringify(lastValidation()?.body)).toBe(JSON.stringify(result.current.submission?.body))
      expect(queryClient.isFetching()).toBe(0)
    }, { timeout: 3000 }) // 디바운스(400ms) 뒤 두 번째 요청까지 — 전체 실행 부하에서도 넉넉하게
  }
  // 같은 입력의 검증을 다시 받는다 — 서버 답이 바뀐 것으로 친다
  const answerAgain = () => act(() => queryClient.refetchQueries({ queryKey: ['post'] }))
  if (settle) await settled()
  return { ...rendered, settled, answerAgain }
}

describe('useStrategyForm submit policy', () => {
  beforeEach(() => {
    runtimeRecurringMode.defaultValue = 'HOLD'
    vrRampMeta.value = rampTable() // 메타가 램프표를 준다(고정표 대체값은 없어졌다)
    mockCreateMutate.mockClear()
    mockUpdateMutate.mockClear()
    mutateParams.create = []
    mutateParams.update = []
    seed.value = 1200
    seed.auto = true
    seed.value = 1200
    pricesQueryMock.mockClear()
    seedPreviewState.data.basePrice = 100
    seedPreviewState.data.minSeed = 500
    seedPreviewState.data.skipReason = null
    seedPreviewState.data.availableCash = null
    validationState.fieldErrors = []
    validationState.warnings = []
    validationState.isError = false
  })

  it.each([
    ['DEPOSIT', 250],
    ['WITHDRAW', -250],
  ] as const)('VR runtime default %s requires magnitude and serializes its sign', async (mode, serializedAmount) => {
    runtimeRecurringMode.defaultValue = mode
    seed.value = 100000
    const { result } = await renderForm({ accountId: 'account-1' })

    act(() => result.current.setType('VR'))
    expect(result.current.form.getValues('recurringMode')).toBe(mode)
    expect(result.current.cannotSubmit).toBe(true)
    expect(result.current.submitDisabledReason).toBeNull()
    await act(async () => { result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>) })
    expect(result.current.submitDisabledReason).toContain('금을 0보다 크게 입력하세요')

    act(() => result.current.form.setValue('recurringAmount', 250))
    expect(result.current.cannotSubmit).toBe(false)

    await act(async () => result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>))
    await waitFor(() => expect(mockCreateMutate).toHaveBeenCalled())
    expect(mockCreateMutate).toHaveBeenCalledWith(expect.objectContaining({ recurringAmount: serializedAmount }))
    expect(mutateParams.create[0]).toEqual({ path: { accountId: 'account-1' } })
  })

  it('shows the open-batch notice only when the register response flags a missed open batch', async () => {
    const { result } = await renderForm({ accountId: 'account-1' })

    createResponse.todayOpenBatchMissed = false
    await act(async () => { result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>) })
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1)) // 저장 후처리까지 끝났다
    expect(toast.info).not.toHaveBeenCalled()

    createResponse.todayOpenBatchMissed = true
    await act(async () => { result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>) })
    await waitFor(() => expect(toast.info).toHaveBeenCalledOnce())
    expect(vi.mocked(toast.info).mock.calls[0][0]).toBe('오늘 개장 배치가 이미 지나 오늘 밤 장 시작 주문은 나가지 않습니다. 장 시작 주문은 다음 거래일부터 자동으로 나갑니다.')
  })

  it('edit payload does not include initialDeposit', async () => {
    seed.value = 777

    const { result } = await renderForm({
        accountId: 'account-1',
        initial: {
          id: 'strategy-1',
          accountId: 'account-1',
          type: 'INFINITE',
          status: 'ACTIVE',
          ticker: 'TSLA',
          cycleAutoStart: true, cycleReinvestPercent: 100,
          initialDeposit: 1200,
          divisionCount: 20,
          isReverseMode: false,
          cycleInProgress: true,
          allowedActions: [],
          blockedActions: [],
          currentHoldings: 3,
        },
      })

    await act(async () => {
      result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>)
    })

    await waitFor(() => {
      expect(mockUpdateMutate).toHaveBeenCalled()
    })

    expect(mockUpdateMutate).toHaveBeenCalledWith({
      type: 'INFINITE',
      ticker: 'TSLA',
      cycleAutoStart: true, cycleReinvestPercent: 100,
    })
    expect(mockUpdateMutate.mock.calls[0][0]).not.toHaveProperty('initialDeposit')
    expect(mutateParams.update[0]).toEqual({ path: { id: 'strategy-1' } })
  })

  it('edit payload sends changed cycle restart from current form state', async () => {
    const { result } = await renderForm({
        accountId: 'account-1',
        initial: {
          id: 'strategy-1',
          accountId: 'account-1',
          type: 'INFINITE',
          status: 'ACTIVE',
          ticker: 'TSLA',
          cycleAutoStart: true, cycleReinvestPercent: 100,
          initialDeposit: 1200,
          divisionCount: 20,
          isReverseMode: false,
          cycleInProgress: true,
          allowedActions: [],
          blockedActions: [],
          currentHoldings: 3,
        },
      })

    act(() => {
      result.current.form.setValue('cycleReinvestPercent', 0)
    })

    await act(async () => {
      result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>)
    })

    await waitFor(() => {
      expect(mockUpdateMutate).toHaveBeenCalled()
    })

    expect(mockUpdateMutate).toHaveBeenCalledWith({
      type: 'INFINITE',
      ticker: 'TSLA',
      cycleAutoStart: true, cycleReinvestPercent: 0,
    })
  })

  it('edit payload includes initialDeposit when currentHoldings is zero', async () => {
    seed.value = 1800

    const { result } = await renderForm({
        accountId: 'account-1',
        initial: {
          id: 'strategy-1',
          accountId: 'account-1',
          type: 'INFINITE',
          status: 'ACTIVE',
          ticker: 'TSLA',
          cycleAutoStart: true, cycleReinvestPercent: 100,
          initialDeposit: 1200,
          divisionCount: 20,
          isReverseMode: false,
          cycleInProgress: true,
          allowedActions: ['EDIT_SEED'],
          blockedActions: [],
          currentHoldings: 0,
        },
      })

    await act(async () => {
      result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>)
    })

    await waitFor(() => {
      expect(mockUpdateMutate).toHaveBeenCalled()
    })

    expect(mockUpdateMutate).toHaveBeenCalledWith({
      type: 'INFINITE',
      ticker: 'TSLA',
      cycleAutoStart: true, cycleReinvestPercent: 100,
      initialDeposit: 1800,
    })
  })

  it('create payload keeps initialDeposit when seed exists', async () => {
    const { result } = await renderForm({
        accountId: 'account-1',
      })

    await act(async () => {
      result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>)
    })

    await waitFor(() => {
      expect(mockCreateMutate).toHaveBeenCalled()
    })

    expect(mockCreateMutate).toHaveBeenCalledWith({
      scheduledStartDate: todayKst(),
      type: 'INFINITE',
      ticker: 'TSLA',
      cycleAutoStart: true, cycleReinvestPercent: 100,
      initialDeposit: 1200,
      divisionCount: 20,
    })
  })

  it('edit mode does not block submit when seed state is invalid', async () => {
    seed.value = 0 // 최소 시드 미달·예수금 0
    seedPreviewState.data.basePrice = null

    const { result } = await renderForm({
        accountId: 'account-1',
        initial: {
          id: 'strategy-1',
          accountId: 'account-1',
          type: 'INFINITE',
          status: 'ACTIVE',
          ticker: 'TSLA',
          cycleAutoStart: true, cycleReinvestPercent: 100,
          initialDeposit: 1200,
          divisionCount: 20,
          isReverseMode: false,
          cycleInProgress: true,
          allowedActions: [],
          blockedActions: [],
          currentHoldings: 3,
        },
      })

    expect(result.current.cannotSubmit).toBe(false)
  })

  it('create mode stays blocked when seed is invalid', async () => {
    seed.value = 0 // 예수금 0

    const { result } = await renderForm({
        accountId: 'account-1',
      })

    expect(result.current.cannotSubmit).toBe(true)
  })

  it('edit mode with currentHoldings zero uses create-style validation', async () => {
    seed.value = 0 // 예수금 0

    const { result } = await renderForm({
        accountId: 'account-1',
        initial: {
          id: 'strategy-1',
          accountId: 'account-1',
          type: 'INFINITE',
          status: 'ACTIVE',
          ticker: 'TSLA',
          cycleAutoStart: true, cycleReinvestPercent: 100,
          initialDeposit: 1200,
          divisionCount: 20,
          isReverseMode: false,
          cycleInProgress: true,
          allowedActions: ['EDIT_SEED'],
          blockedActions: [],
          currentHoldings: 0,
        },
      })

    expect(result.current.cannotSubmit).toBe(true)
  })

  it('VR create payload includes VR fields and omits cycle restart fields', async () => {
    seed.value = 2000

    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
      result.current.form.setValue('initialAvgPrice', 300)
      result.current.form.setValue('initialHoldings', 10)
      result.current.form.setValue('intervalWeeks', 4)
      result.current.form.setValue('bandWidth', 15)
      result.current.form.setValue('recurringAmount', null)
    })

    await act(async () => {
      result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>)
    })

    await waitFor(() => {
      expect(mockCreateMutate).toHaveBeenCalled()
    })

    expect(mockCreateMutate).toHaveBeenCalledWith({
      scheduledStartDate: todayKst(),
      type: 'VR',
      ticker: 'TQQQ',
      initialDeposit: 2000,
      initialHoldings: 10,
      initialAvgPrice: 300,
      intervalWeeks: 4,
      bandWidth: 15,
      recurringAmount: 0,
      initialGradient: 10,
      gMax: 20,
      initialPoolLimitRate: 0.75,
      poolLimitFloor: 0.5,
    })
  })

  it('VR create payload includes initialVrValue when explicit initial V is entered', async () => {
    seed.value = 2000

    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
      result.current.form.setValue('intervalWeeks', 4)
      result.current.form.setValue('bandWidth', 15)
      result.current.form.setValue('recurringAmount', null)
      result.current.form.setValue('initialVrValue', 5000)
    })

    await act(async () => {
      result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>)
    })

    await waitFor(() => {
      expect(mockCreateMutate).toHaveBeenCalled()
    })

    expect(mockCreateMutate).toHaveBeenCalledWith({
      scheduledStartDate: todayKst(),
      type: 'VR',
      ticker: 'TQQQ',
      initialDeposit: 2000,
      intervalWeeks: 4,
      bandWidth: 15,
      recurringAmount: 0,
      initialVrValue: 5000,
      initialGradient: 10,
      gMax: 20,
      initialPoolLimitRate: 0.75,
      poolLimitFloor: 0.5,
    })
  })

  it('VR create omits initialVrValue when the explicit initial V is left empty', async () => {
    seed.value = 2000

    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
      result.current.form.setValue('intervalWeeks', 4)
      result.current.form.setValue('bandWidth', 15)
      result.current.form.setValue('recurringAmount', null)
    })

    await act(async () => {
      result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>)
    })

    await waitFor(() => {
      expect(mockCreateMutate).toHaveBeenCalled()
    })

    expect(mockCreateMutate.mock.calls[0][0]).not.toHaveProperty('initialVrValue')
  })

  it('VR create payload includes ramp fields when provided', async () => {
    seed.value = 2000

    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
      result.current.form.setValue('initialAvgPrice', 300)
      result.current.form.setValue('initialHoldings', 10)
      result.current.form.setValue('intervalWeeks', 4)
      result.current.form.setValue('bandWidth', 15)
      result.current.form.setValue('recurringAmount', null)
      result.current.form.setValue('initialGradient', 10)
      result.current.form.setValue('gGraceWeeks', 52)
      result.current.form.setValue('gStepWeeks', 26)
      result.current.form.setValue('gMax', 20)
      result.current.form.setValue('initialPoolLimitRate', 0.75)
      result.current.form.setValue('pGraceWeeks', 52)
      result.current.form.setValue('pStepWeeks', 26)
      result.current.form.setValue('poolLimitFloor', 0.5)
    })

    await act(async () => {
      result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>)
    })

    await waitFor(() => {
      expect(mockCreateMutate).toHaveBeenCalled()
    })

    expect(mockCreateMutate).toHaveBeenCalledWith({
      scheduledStartDate: todayKst(),
      type: 'VR',
      ticker: 'TQQQ',
      initialDeposit: 2000,
      initialHoldings: 10,
      initialAvgPrice: 300,
      intervalWeeks: 4,
      bandWidth: 15,
      recurringAmount: 0,
      initialGradient: 10,
      gGraceWeeks: 52,
      gStepWeeks: 26,
      gMax: 20,
      initialPoolLimitRate: 0.75,
      pGraceWeeks: 52,
      pStepWeeks: 26,
      poolLimitFloor: 0.5,
    })
  })

  it('VR create is blocked when gMax is below initialGradient', async () => {
    seed.value = 2000

    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
      result.current.form.setValue('intervalWeeks', 4)
      result.current.form.setValue('bandWidth', 15)
      result.current.form.setValue('initialGradient', 10)
      result.current.form.setValue('gMax', 5)
    })

    expect(result.current.cannotSubmit).toBe(true)
    expect(result.current.submitDisabledReason).toBe('G값 상한은 초기값 이상이어야 합니다.')
  })

  it('VR create is blocked when an active gradient ramp has gMax below the derived initial value', async () => {
    seed.value = 2000

    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
      result.current.form.setValue('intervalWeeks', 4)
      result.current.form.setValue('bandWidth', 15)
      result.current.form.setValue('initialGradient', null)
      result.current.form.setValue('gStepWeeks', 26)
      result.current.form.setValue('gMax', 5)
    })

    expect(result.current.cannotSubmit).toBe(true)
    expect(result.current.submitDisabledReason).toBe('G값 상한은 초기값 이상이어야 합니다.')
  })

  it('VR create submits gradient ramp disabled values when gStepWeeks is zero', async () => {
    seed.value = 2000

    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
      result.current.form.setValue('intervalWeeks', 4)
      result.current.form.setValue('bandWidth', 15)
      result.current.form.setValue('initialGradient', 10)
      result.current.form.setValue('gStepWeeks', 0)
      result.current.form.setValue('gMax', 0)
      result.current.form.setValue('gGraceWeeks', 0)
    })

    expect(result.current.cannotSubmit).toBe(false)

    await act(async () => {
      result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>)
    })

    await waitFor(() => {
      expect(mockCreateMutate).toHaveBeenCalledWith(expect.objectContaining({
        gStepWeeks: 0,
        gMax: 0,
        gGraceWeeks: 0,
      }))
    })
  })

  it('omits the generic reason when every resolver error is drawn under its field', async () => {
    seed.value = 2000

    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
      result.current.form.setValue('intervalWeeks', 4)
      result.current.form.setValue('bandWidth', 15)
      result.current.form.setValue('gStepWeeks', 1.5)
    })

    expect(result.current.cannotSubmit).toBe(false)

    await act(async () => {
      result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>)
    })

    await waitFor(() => expect(result.current.form.getFieldState('gStepWeeks').error?.message).toBeTruthy())
    expect(result.current.submitDisabledReason).toBeNull()
    expect(mockCreateMutate).not.toHaveBeenCalled()
  })

  it('VR accumulation create allows zero initial value and zero seed', async () => {
    seed.value = 0

    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
      result.current.form.setValue('intervalWeeks', 2)
      result.current.form.setValue('bandWidth', 15)
      result.current.form.setValue('recurringAmount', 200)
      result.current.form.setValue('recurringMode', 'DEPOSIT')
    })

    expect(result.current.cannotSubmit).toBe(false)

    await act(async () => {
      result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>)
    })

    await waitFor(() => {
      expect(mockCreateMutate).toHaveBeenCalled()
    })

    expect(mockCreateMutate).toHaveBeenCalledWith({
      scheduledStartDate: todayKst(),
      type: 'VR',
      ticker: 'TQQQ',
      initialDeposit: 0,
      intervalWeeks: 2,
      bandWidth: 15,
      recurringAmount: 200,
      initialGradient: 10,
      gMax: 20,
      initialPoolLimitRate: 1,
      poolLimitFloor: 0.5,
    })
  })

  it('VR create defaults avg price/quantity to empty and interval weeks to 2', async () => {
    seed.value = 0

    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
    })

    expect(result.current.form.getValues('initialAvgPrice')).toBeNull()
    expect(result.current.form.getValues('initialHoldings')).toBeNull()
    expect(result.current.form.getValues('intervalWeeks')).toBe(2)
    expect(result.current.form.getValues('recurringAmount')).toBe(0)
  })

  it.each(['VR', 'PRIVACY'])('%s로 유형을 바꾸면 예수금을 0으로 되돌리고, 같은 유형을 다시 고르면 두지 않는다', async (next) => {
    seed.auto = false
    const { result } = await renderForm({ accountId: 'account-1' })
    act(() => result.current.form.setValue('initialDeposit', 1200))
    act(() => result.current.setType('INFINITE'))
    expect(result.current.form.getValues('initialDeposit')).toBe(1200)

    act(() => result.current.setType(next))
    expect(result.current.form.getValues('initialDeposit')).toBe(0)
  })

  it('최소 시드 응답이 와도 예수금을 채우지 않는다', async () => {
    seed.auto = false
    const { result } = await renderForm({ accountId: 'account-1' })
    expect(result.current.form.getValues('initialDeposit')).toBe(0)
  })

  it('현재가는 선택 가능한 종목(현재 유형·수정 중 종목)만 조회한다', async () => {
    const { result } = await renderForm({ accountId: 'account-1' })
    expect(pricesQueryMock).toHaveBeenLastCalledWith('account-1', ['TSLA'])
    act(() => result.current.setType('VR'))
    await waitFor(() => expect(pricesQueryMock).toHaveBeenLastCalledWith('account-1', ['TQQQ']))

    await renderForm({
      accountId: 'account-1',
      initial: { id: 's', accountId: 'account-1', type: 'INFINITE', status: 'ACTIVE', ticker: 'SOXL', cycleAutoStart: true, cycleReinvestPercent: 100, isReverseMode: false, cycleInProgress: true, allowedActions: [], blockedActions: [] },
    })
    await waitFor(() => expect(pricesQueryMock).toHaveBeenLastCalledWith('account-1', ['SOXL']))
  })

  it.each([
    ['서버가 허용', ['EDIT_SEED'], [], true],
    ['서버가 차단(종료 사이클·보관·보유)', [], [{ action: 'EDIT_SEED', reasonCode: 'NO_ACTIVE_CYCLE' }], false],
    ['미지원(VR)', [], [], false],
  ] as const)('시드 수정은 보유 0이 아니라 서버 판정을 따른다 — %s', async (_name, allowed, blocked, editable) => {
    const { result } = await renderForm({
      accountId: 'account-1',
      initial: { id: 's', accountId: 'account-1', type: 'INFINITE', status: 'ACTIVE', ticker: 'TSLA', cycleAutoStart: true, cycleReinvestPercent: 100, initialDeposit: 1200, isReverseMode: false, cycleInProgress: true, allowedActions: [...allowed], blockedActions: [...blocked], currentHoldings: 0 },
    })
    expect(result.current.canEditSeed).toBe(editable)
    act(() => result.current.form.setValue('initialDeposit', 1800))
    await act(async () => { result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>) })
    await waitFor(() => expect(mockUpdateMutate).toHaveBeenCalled())
    expect('initialDeposit' in mockUpdateMutate.mock.calls[0][0]).toBe(editable)
  })

  it('VR hold and withdrawal create are blocked when initial value and seed are both zero', async () => {
    seed.value = 0

    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
      result.current.form.setValue('intervalWeeks', 2)
      result.current.form.setValue('bandWidth', 15)
      result.current.form.setValue('recurringAmount', 0)
    })

    expect(result.current.cannotSubmit).toBe(true)

    act(() => {
      result.current.form.setValue('recurringAmount', 100)
      result.current.form.setValue('recurringMode', 'WITHDRAW')
    })

    expect(result.current.cannotSubmit).toBe(true)
  })

  it('VR withdrawal create requires initial assets to be at least 100 months of withdrawals', async () => {
    seed.value = 1000

    const { result, settled } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
      result.current.form.setValue('initialAvgPrice', 100)
      result.current.form.setValue('initialHoldings', 10)
      result.current.form.setValue('intervalWeeks', 2)
      result.current.form.setValue('bandWidth', 15)
      result.current.form.setValue('recurringAmount', 100)
      result.current.form.setValue('recurringMode', 'WITHDRAW')
    })

    await settled() // 보유 평가금은 VR 종목의 시세가 온 뒤 판정한다
    expect(result.current.cannotSubmit).toBe(true)

    act(() => {
      result.current.form.setValue('initialHoldings', 190)
    })

    expect(result.current.cannotSubmit).toBe(false)
  })

  it('VR withdrawal create still requires real evaluated assets even when explicit initial V is large enough', async () => {
    seed.value = 100

    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
      result.current.form.setValue('intervalWeeks', 2)
      result.current.form.setValue('bandWidth', 15)
      result.current.form.setValue('recurringAmount', 100)
      result.current.form.setValue('recurringMode', 'WITHDRAW')
      // 게이트(V+예수금>0)는 통과시킬 만큼 크지만, 실제 보유 포지션이 없어 인출식 최소자산 검증은 여전히 실패해야 한다
      result.current.form.setValue('initialVrValue', 100000)
    })

    expect(result.current.cannotSubmit).toBe(true)
  })

  it('VR withdrawal create with an explicit initial V of 0 still uses avgPrice*quantity for the minimum-assets check', async () => {
    seed.value = 1000

    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
      result.current.form.setValue('initialAvgPrice', 100)
      result.current.form.setValue('initialHoldings', 190)
      result.current.form.setValue('intervalWeeks', 2)
      result.current.form.setValue('bandWidth', 15)
      result.current.form.setValue('recurringAmount', 100)
      result.current.form.setValue('recurringMode', 'WITHDRAW')
      result.current.form.setValue('initialVrValue', 0)
    })

    expect(result.current.cannotSubmit).toBe(false)
  })

  it('VR create HOLD mode is allowed when only the explicit initial V is entered (no holdings)', async () => {
    seed.value = 0

    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
      result.current.form.setValue('intervalWeeks', 2)
      result.current.form.setValue('bandWidth', 15)
      result.current.form.setValue('recurringAmount', 0)
      result.current.form.setValue('recurringMode', 'HOLD')
      result.current.form.setValue('initialVrValue', 3000)
    })

    expect(result.current.cannotSubmit).toBe(false)
  })

  it('VR create is blocked until intervalWeeks and bandWidth are valid', async () => {
    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
      result.current.form.setValue('intervalWeeks', 4)
      result.current.form.setValue('bandWidth', null)
      result.current.form.setValue('recurringAmount', 200)
      result.current.form.setValue('recurringMode', 'DEPOSIT')
    })

    expect(result.current.cannotSubmit).toBe(true)
  })

  it('VR create is blocked when avgPrice or quantity is individually negative even though their product is non-negative', async () => {
    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
      result.current.form.setValue('initialAvgPrice', 0)
      result.current.form.setValue('initialHoldings', -5)
      result.current.form.setValue('intervalWeeks', 2)
      result.current.form.setValue('bandWidth', 15)
      result.current.form.setValue('recurringAmount', 200)
      result.current.form.setValue('recurringMode', 'DEPOSIT')
    })

    expect(result.current.cannotSubmit).toBe(true)
    expect(result.current.submitDisabledReason).toContain('수량은 0 이상')
  })

  it('VR create is blocked when integer-only fields contain decimals', async () => {
    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.setType('VR')
      result.current.form.setValue('initialAvgPrice', 300)
      result.current.form.setValue('initialHoldings', 10)
      result.current.form.setValue('intervalWeeks', 4.5)
      result.current.form.setValue('bandWidth', 15)
      result.current.form.setValue('recurringAmount', 10.5)
      result.current.form.setValue('recurringMode', 'DEPOSIT')
    })

    expect(result.current.cannotSubmit).toBe(true)
  })

  it('non-VR create sends initialHoldings/initialAvgPrice when quantity is entered', async () => {
    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.form.setValue('initialAvgPrice', 45.5)
      result.current.form.setValue('initialHoldings', 10)
    })

    await act(async () => {
      result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>)
    })

    await waitFor(() => {
      expect(mockCreateMutate).toHaveBeenCalled()
    })

    expect(mockCreateMutate).toHaveBeenCalledWith(expect.objectContaining({
      initialHoldings: 10,
      initialAvgPrice: 45.5,
    }))
  })

  it('non-VR create is blocked when quantity is entered without an avg price', async () => {
    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.form.setValue('initialHoldings', 10)
    })

    expect(result.current.cannotSubmit).toBe(true)
    expect(result.current.submitDisabledReason).toContain('보유 수량을 입력하면 평단가는 0보다 커야 합니다')
  })

  it('non-VR create is blocked when an avg price is entered without a quantity', async () => {
    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.form.setValue('initialAvgPrice', 45.5)
    })

    expect(result.current.cannotSubmit).toBe(true)
    expect(result.current.submitDisabledReason).toContain('평단가를 입력하면 수량은 0보다 커야 합니다')

    act(() => {
      result.current.form.setValue('initialHoldings', 0)
    })

    expect(result.current.cannotSubmit).toBe(true)
    expect(result.current.submitDisabledReason).toContain('평단가를 입력하면 수량은 0보다 커야 합니다')
  })

  it('non-VR create is blocked when quantity is a decimal (server initialHoldings is Integer)', async () => {
    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.form.setValue('initialAvgPrice', 45.5)
      result.current.form.setValue('initialHoldings', 10.5)
    })

    expect(result.current.cannotSubmit).toBe(true)
    expect(result.current.submitDisabledReason).toContain('수량은 정수여야 합니다')
  })

  it('non-VR create omits initialHoldings/initialAvgPrice when quantity is left empty', async () => {
    const { result } = await renderForm({
        accountId: 'account-1',
      })

    await act(async () => {
      result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>)
    })

    await waitFor(() => {
      expect(mockCreateMutate).toHaveBeenCalled()
    })

    expect(mockCreateMutate.mock.calls[0][0]).not.toHaveProperty('initialHoldings')
    expect(mockCreateMutate.mock.calls[0][0]).not.toHaveProperty('initialAvgPrice')
  })

  it('create payload includes scheduledStartDate when set', async () => {
    const futureDate = addDaysToKstDate(7)
    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.form.setValue('scheduledStartDate', futureDate)
    })

    await act(async () => {
      result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>)
    })

    await waitFor(() => {
      expect(mockCreateMutate).toHaveBeenCalled()
    })

    expect(mockCreateMutate).toHaveBeenCalledWith(expect.objectContaining({
      scheduledStartDate: futureDate,
    }))
  })

  it('create payload defaults scheduledStartDate to today', async () => {
    const { result } = await renderForm({
        accountId: 'account-1',
      })

    await act(async () => {
      result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>)
    })

    await waitFor(() => {
      expect(mockCreateMutate).toHaveBeenCalled()
    })

    expect(mockCreateMutate.mock.calls[0][0]).toHaveProperty('scheduledStartDate', todayKst())
  })

  it('create is blocked when scheduledStartDate is in the past', async () => {
    const pastDate = addDaysToKstDate(-1)
    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.form.setValue('scheduledStartDate', pastDate)
    })

    expect(result.current.cannotSubmit).toBe(true)
    expect(result.current.submitDisabledReason).toContain('시작예정일은 오늘 이후여야 합니다')
  })

  it('create is not blocked when scheduledStartDate is today', async () => {
    const { result } = await renderForm({
        accountId: 'account-1',
      })

    act(() => {
      result.current.form.setValue('scheduledStartDate', todayKst())
    })

    expect(result.current.cannotSubmit).toBe(false)
  })

  it('시드 미리보기의 availableCash를 노출하고 없으면 null이다', async () => {
    const { result, answerAgain } = await renderForm({ accountId: 'account-1' })
    expect(result.current.availableCash).toBeNull()

    seedPreviewState.data.availableCash = 5000
    await answerAgain()
    await waitFor(() => expect(result.current.availableCash).toBe(5000))
  })

  it('시드가 availableCash를 넘어도 제출을 막지 않는다', async () => {
    seedPreviewState.data.availableCash = 1000
    seed.value = 1200
    const { result } = await renderForm({ accountId: 'account-1' })

    expect(result.current.cannotSubmit).toBe(false)
  })
})

describe('useStrategyForm 서버 검증 연결', () => {
  const submitEvent = { preventDefault() {} } as React.FormEvent<HTMLFormElement>

  beforeEach(() => {
    runtimeRecurringMode.defaultValue = 'HOLD'
    vrRampMeta.value = rampTable() // 메타가 램프표를 준다(고정표 대체값은 없어졌다)
    mockCreateMutate.mockClear()
    mockUpdateMutate.mockClear()
    seed.value = 1200
    pricesQueryMock.mockClear()
    seedPreviewState.data.basePrice = 100
    seedPreviewState.data.minSeed = 500
    seedPreviewState.data.skipReason = null
    seedPreviewState.data.availableCash = null
    validationState.fieldErrors = []
    validationState.warnings = []
    validationState.isError = false
  })

  it('등록 검증 바디는 제출 바디와 같다(INFINITE·VR)', async () => {
    const { result, settled } = await renderForm({ accountId: 'account-1' })
    expect(lastValidation()!.path).toBe('/api/accounts/account-1/trading-cycle-validations')
    await act(async () => { result.current.onSubmit(submitEvent) })
    await waitFor(() => expect(mockCreateMutate).toHaveBeenCalledTimes(1))
    expect(lastValidation()!.body).toEqual(mockCreateMutate.mock.calls[0][0])

    act(() => result.current.setType('VR'))
    await settled()
    await act(async () => { result.current.onSubmit(submitEvent) })
    await waitFor(() => expect(mockCreateMutate).toHaveBeenCalledTimes(2))
    expect(lastValidation()!.body).toEqual(mockCreateMutate.mock.calls[1][0])
  })

  it('예수금을 바꾼 수정 검증은 수정 대상 경로로 제출 바디와 같은 바디를 보낸다', async () => {
    const initial = {
      id: 'strategy-1', accountId: 'account-1', type: 'INFINITE', status: 'ACTIVE', ticker: 'TSLA', cycleAutoStart: true, cycleReinvestPercent: 100,
      initialDeposit: 1200, divisionCount: 20, isReverseMode: false, cycleInProgress: true, allowedActions: ['EDIT_SEED' as const], blockedActions: [], currentHoldings: 0,
    }
    const { result, settled } = await renderForm({ accountId: 'account-1', initial })
    act(() => result.current.form.setValue('initialDeposit', 1800))
    await settled()
    expect(lastValidation()!.path).toBe('/api/trading-cycles/strategy-1/update-validations')
    await act(async () => { result.current.onSubmit(submitEvent) })
    await waitFor(() => expect(mockUpdateMutate).toHaveBeenCalledTimes(1))
    expect(lastValidation()!.body).toEqual(mockUpdateMutate.mock.calls[0][0])
  })

  it('지금 입력에 대한 서버 거절은 입력칸에 붙이고 제출을 막는다', async () => {
    validationState.fieldErrors = [{ field: 'scheduledStartDate', detail: '시작예정일은 오늘 이후여야 합니다.' }]
    const { result } = await renderForm({ accountId: 'account-1' })
    expect(result.current.submitDisabledReason).toBe('시작예정일은 오늘 이후여야 합니다.')
    expect(result.current.submitDisabledField).toBe('scheduledStart')
    await act(async () => { result.current.onSubmit(submitEvent) })
    await flush()
    expect(mockCreateMutate).not.toHaveBeenCalled()
  })

  it('로컬 규칙 사유가 서버 거절보다 먼저 보인다', async () => {
    validationState.fieldErrors = [{ field: 'initialDeposit', detail: '서버 문장' }]
    seed.value = 100 // 최소 시드(500) 미달
    const { result } = await renderForm({ accountId: 'account-1' })
    act(() => result.current.form.setValue('initialDeposit', 150))
    expect(result.current.submitDisabledReason).toBe('최소 투자금 $500.00 이상이 필요합니다.')
  })

  it.each([
    ['예수금 입력', (form: ReturnType<typeof useFormUnderTest>) => form.form.setValue('initialDeposit', 150)],
    ['보유 수량 입력', (form: ReturnType<typeof useFormUnderTest>) => form.form.setValue('initialHoldings', 1)],
    ['제출 시도', (form: ReturnType<typeof useFormUnderTest>) => { form.onSubmit(submitEvent) }],
  ])('등록은 %s 전까지 입력값 사유와 같은 서버 거절을 숨기고 제출은 막는다', async (name, touch) => {
    seed.value = 100 // 최소 시드(500) 미달
    validationState.fieldErrors = [{ field: 'initialDeposit', detail: '서버 문장' }]
    const { result, settled } = await renderForm({ accountId: 'account-1' })
    expect(result.current.submitDisabledReason).toBeNull()
    expect(result.current.isBelowMinSeed).toBe(false)
    expect(result.current.cannotSubmit).toBe(true)
    act(() => result.current.form.setValue('initialAvgPrice', 10))
    expect(result.current.isBelowMinSeed).toBe(false)

    act(() => touch(result.current))
    expect(result.current.isBelowMinSeed).toBe(true)
    expect(result.current.submitDisabledReason).not.toBeNull()
    await flush()
    expect(mockCreateMutate).not.toHaveBeenCalled()

    // 같은 유형을 다시 고르면 두고, 다른 유형으로 바꾸면 남은 입력(보유 수량)이 없을 때만 다시 숨긴다
    act(() => result.current.setType('INFINITE'))
    expect(result.current.isBelowMinSeed).toBe(true)
    act(() => result.current.setType('PRIVACY'))
    await settled() // PRIVACY의 최소 시드가 온 뒤에 본다
    expect(result.current.isBelowMinSeed).toBe(name === '보유 수량 입력')
  })

  it.each([['ticker', '이미 같은 종목의 전략이 있습니다.'], [null, '이 증권사에서 등록할 수 없습니다.']])('입력 전에도 입력값과 무관한 서버 거절(%s)은 보인다', async (field, detail) => {
    seed.value = 0 // 예수금 0
    validationState.fieldErrors = [{ field, detail }]
    const { result } = await renderForm({ accountId: 'account-1' })
    expect(result.current.submitDisabledReason).toBe(detail)
  })

  it('VR 입력 전에는 필드 없는 자산 거절을 숨기고 종목 거절은 보인다', async () => {
    seed.value = 0
    validationState.fieldErrors = [{ field: null, detail: 'VR 자산 거절' }]
    const { result, settled, answerAgain } = await renderForm({ accountId: 'account-1' })
    act(() => result.current.setType('VR'))
    await settled() // VR 검증 응답(자산 거절)을 받은 뒤에 본다
    expect(result.current.submitDisabledReason).toBeNull()
    validationState.fieldErrors = [{ field: 'ticker', detail: '종목 거절' }]
    await answerAgain()
    await waitFor(() => expect(result.current.submitDisabledReason).toBe('종목 거절'))
  })

  it('검증 응답을 기다리는 중이거나 실패해도 제출한다 — 지난 입력의 거절로 막지 않는다', async () => {
    validationState.fieldErrors = [{ field: null, detail: '지난 입력의 거절' }]
    const { result } = await renderForm({ accountId: 'account-1' })
    expect(result.current.submitDisabledReason).toBe('지난 입력의 거절') // 지금 입력의 거절이면 막는다
    // 같은 범위의 새 입력 — 이전 결과는 남지만 지금 입력의 응답은 대기 중
    holdValidation()
    act(() => result.current.form.setValue('initialDeposit', 1300))
    await waitFor(() => expect(lastValidation()!.body).toMatchObject({ initialDeposit: 1300 }), { timeout: 3000 })
    expect(result.current.submitDisabledReason).toBeNull()
    await act(async () => { result.current.onSubmit(submitEvent) })
    await waitFor(() => expect(mockCreateMutate).toHaveBeenCalledTimes(1))

    // 다음 입력의 검증은 실패한다
    validationState.isError = true
    act(() => result.current.form.setValue('initialDeposit', 1400))
    await waitFor(() => expect(result.current.validationUnavailable).toBe(true), { timeout: 3000 })
    await act(async () => { result.current.onSubmit(submitEvent) })
    await waitFor(() => expect(mockCreateMutate).toHaveBeenCalledTimes(2))
  })

  it('PRIVACY 등록은 최소 시드를 판정할 서버 값이 없으면 막고, 실패면 다시 시도를 안내한다', async () => {
    seedPreviewState.data.minSeed = null
    seedPreviewState.data.basePrice = null
    validationState.isError = true
    const { result, settled, answerAgain } = await renderForm({ accountId: 'account-1' })
    act(() => result.current.setType('PRIVACY'))
    await settled()
    expect(result.current.seedCheck).toBe('failed')
    expect(result.current.submitDisabledReason).toBe('최소 투자금을 확인하지 못했습니다. 다시 시도해주세요.')
    await act(async () => { result.current.onSubmit(submitEvent) })
    await flush()
    expect(mockCreateMutate).not.toHaveBeenCalled()
    const sentBefore = validationRequests().length
    act(() => result.current.retryValidation())
    await waitFor(() => expect(validationRequests().length).toBeGreaterThan(sentBefore))

    // 응답 대기 중(받은 값 없음) — 대기 사유
    validationState.isError = false
    const release = holdValidation()
    act(() => result.current.form.setValue('initialDeposit', 1300))
    await waitFor(() => expect(lastValidation()!.body).toMatchObject({ initialDeposit: 1300 }), { timeout: 3000 })
    expect(result.current.seedCheck).toBe('loading')

    // 서버가 미리보기를 계산하지 못한 응답(fail-open)도 실패로 본다
    await release()
    await waitFor(() => expect(result.current.seedCheck).toBe('failed'))

    // 값이 오면 통과
    seedPreviewState.data.minSeed = 500
    await answerAgain()
    await waitFor(() => expect(result.current.seedCheck).toBe('ok'))
  })

  it('PRIVACY 등록을 서버가 거절해 파생값이 비면 최소 시드 확인 실패가 아니라 서버 사유를 보인다', async () => {
    seedPreviewState.data.minSeed = null
    seedPreviewState.data.basePrice = null
    validationState.fieldErrors = [{ field: 'ticker', detail: '지원하지 않는 종목입니다.' }]
    const { result, settled } = await renderForm({ accountId: 'account-1' })
    act(() => result.current.setType('PRIVACY'))
    await settled()
    expect(result.current.seedCheck).toBe('ok')
    expect(result.current.submitDisabledReason).toBe('지원하지 않는 종목입니다.')
    expect(result.current.cannotSubmit || result.current.submitDisabledReason !== null).toBe(true)
  })

  it('PRIVACY 등록도 기준표가 없으면(NO_PRIVACY_BASE) 제출을 막는다(서버가 거절하지 않는다, Q-35)', async () => {
    seedPreviewState.data.skipReason = 'NO_PRIVACY_BASE'
    seedPreviewState.data.minSeed = null
    const { result, settled } = await renderForm({ accountId: 'account-1' })
    act(() => result.current.setType('PRIVACY'))
    await settled()
    expect(result.current.submitDisabledReason).toBe('P 매매표가 없어 등록할 수 없습니다.')
    await act(async () => { result.current.onSubmit(submitEvent) })
    await flush()
    expect(mockCreateMutate).not.toHaveBeenCalled()
  })

  describe('PRIVACY 수정(보유 0, 시드 수정)은 등록과 같이 서버 파생값으로 판정한다', () => {
    const privacyInitial = (currentHoldings: number) => ({
      id: 'strategy-1', accountId: 'account-1', type: 'PRIVACY' as const, status: 'ACTIVE' as const, ticker: 'SOXL', cycleAutoStart: true, cycleReinvestPercent: 100,
      initialDeposit: 1200, isReverseMode: false, cycleInProgress: true, allowedActions: currentHoldings === 0 ? ['EDIT_SEED' as const] : [], blockedActions: [], currentHoldings,
    })

    it('시드를 바꿨는데 파생값이 없으면 막는다', async () => {
      seed.value = 1800
      seedPreviewState.data.minSeed = null
      validationState.isError = true
      const { result } = await renderForm({ accountId: 'account-1', initial: privacyInitial(0) })
      expect(result.current.seedCheck).toBe('failed')
      expect(result.current.submitDisabledReason).toBe('최소 투자금을 확인하지 못했습니다. 다시 시도해주세요.')
      await act(async () => { result.current.onSubmit(submitEvent) })
      await flush()
      expect(mockUpdateMutate).not.toHaveBeenCalled()
    })

    it('시드를 바꿨는데 기준표가 없으면(NO_PRIVACY_BASE) 막는다', async () => {
      seed.value = 1800
      seedPreviewState.data.skipReason = 'NO_PRIVACY_BASE'
      const { result } = await renderForm({ accountId: 'account-1', initial: privacyInitial(0) })
      expect(result.current.submitDisabledReason).toBe('P 매매표가 없어 수정할 수 없습니다.')
      await act(async () => { result.current.onSubmit(submitEvent) })
      await flush()
      expect(mockUpdateMutate).not.toHaveBeenCalled()
    })

    it('기준가·가용 예수금을 그대로 내준다', async () => {
      seedPreviewState.data.availableCash = 3000
      const { result } = await renderForm({ accountId: 'account-1', initial: privacyInitial(0) })
      expect(result.current.basePrice).toBe(100)
      expect(result.current.availableCash).toBe(3000)
      expect(result.current.seedCheck).toBe('ok')
    })

    it('시드를 그대로 두고 다른 설정만 바꾸면 검증 실패로 막지 않는다', async () => {
      seed.value = 1200 // initialDeposit과 같다
      seedPreviewState.data.minSeed = null
      validationState.isError = true
      const { result } = await renderForm({ accountId: 'account-1', initial: privacyInitial(0) })
      act(() => result.current.form.setValue('cycleAutoStart', false))
      expect(result.current.seedCheck).toBe('ok')
      expect(result.current.submitDisabledReason).toBeNull()
      await act(async () => { result.current.onSubmit(submitEvent) })
      await waitFor(() => expect(mockUpdateMutate).toHaveBeenCalled())
    })

    it('시드를 그대로 두면 기준표가 없어도(NO_PRIVACY_BASE) 막지 않는다', async () => {
      seed.value = 1200
      seedPreviewState.data.minSeed = null
      seedPreviewState.data.skipReason = 'NO_PRIVACY_BASE'
      const { result } = await renderForm({ accountId: 'account-1', initial: privacyInitial(0) })
      expect(result.current.submitDisabledReason).toBeNull()
      await act(async () => { result.current.onSubmit(submitEvent) })
      await waitFor(() => expect(mockUpdateMutate).toHaveBeenCalled())
    })

    it('보유가 있어 시드를 못 고치면 파생값 없이도 막지 않는다', async () => {
      seedPreviewState.data.minSeed = null
      validationState.isError = true
      const { result } = await renderForm({ accountId: 'account-1', initial: privacyInitial(3) })
      expect(result.current.seedCheck).toBe('ok')
      await act(async () => { result.current.onSubmit(submitEvent) })
      await waitFor(() => expect(mockUpdateMutate).toHaveBeenCalled())
    })
  })

  it('수정의 서버 거절은 보유·시작예정일 칸이 없으므로 폼 하단에 둔다', async () => {
    validationState.fieldErrors = [{ field: 'scheduledStartDate', detail: '시작예정일은 오늘 이후여야 합니다.' }]
    const { result } = await renderForm({
      accountId: 'account-1',
      initial: {
        id: 'strategy-1', accountId: 'account-1', type: 'INFINITE', status: 'ACTIVE', ticker: 'TSLA', cycleAutoStart: true, cycleReinvestPercent: 100,
        initialDeposit: 1200, divisionCount: 20, isReverseMode: false, cycleInProgress: true, allowedActions: [], blockedActions: [], currentHoldings: 3,
      },
    })
    expect(result.current.submitDisabledReason).toBe('시작예정일은 오늘 이후여야 합니다.')
    expect(result.current.submitDisabledField).toBeNull()
  })

  it('INFINITE 등록은 검증이 실패해도 최소 시드 확인으로 막지 않는다(서버가 검증한다)', async () => {
    seedPreviewState.data.minSeed = null
    seedPreviewState.data.basePrice = null
    validationState.isError = true
    const { result } = await renderForm({ accountId: 'account-1' })
    expect(result.current.seedCheck).toBe('ok')
    expect(result.current.cannotSubmit).toBe(false)
    expect(result.current.validationUnavailable).toBe(true)
  })

  it('경고는 지금 입력의 결과만 내보낸다', async () => {
    validationState.warnings = [{ code: 'AVAILABLE_CASH_EXCEEDED', detail: '가용 예수금 초과' }]
    const { result } = await renderForm({ accountId: 'account-1' })
    expect(result.current.warnings).toEqual([{ code: 'AVAILABLE_CASH_EXCEEDED', detail: '가용 예수금 초과' }])
    // 새 입력의 응답 대기 중 — 이전 입력의 경고는 내보내지 않는다
    holdValidation()
    act(() => result.current.form.setValue('initialDeposit', 1300))
    await waitFor(() => expect(lastValidation()!.body).toMatchObject({ initialDeposit: 1300 }), { timeout: 3000 })
    expect(result.current.warnings).toEqual([])
  })

  it('VR 램프 "자동" 값은 메타 vrRampDefaults를 쓰고 그대로 전송한다', async () => {
    vrRampMeta.value = rampTable({
      HOLD: { initialGradient: 11, gMax: 21, initialPoolLimitRate: 0.7, poolLimitFloor: 0.4, gGraceWeeks: 52, gStepWeeks: 26, pGraceWeeks: 52, pStepWeeks: 26 },
    })
    seed.value = 100000
    const { result } = await renderForm({ accountId: 'account-1' })
    act(() => result.current.setType('VR'))
    expect(result.current.vrRampDefaults).toMatchObject({ initialGradient: 11, gMax: 21, initialPoolLimitRate: 0.7, poolLimitFloor: 0.4 })
    await act(async () => { result.current.onSubmit(submitEvent) })
    await waitFor(() => expect(mockCreateMutate).toHaveBeenCalled())
    expect(mockCreateMutate).toHaveBeenCalledWith(expect.objectContaining({ initialGradient: 11, gMax: 21, initialPoolLimitRate: 0.7, poolLimitFloor: 0.4 }))
  })

  it('DCA 수정(규칙 재설정)은 검증을 부르지 않는다', async () => {
    await renderForm({
      accountId: 'account-1',
      initial: {
        id: 'd1', accountId: 'account-1', type: 'DCA', status: 'ACTIVE', ticker: 'QLD', cycleAutoStart: false, cycleReinvestPercent: 100,
        isReverseMode: false, cycleInProgress: true, allowedActions: [], blockedActions: [],
      },
    }, { settle: false })
    // 현재가 조회가 나가고 디바운스 한 번이 지나도록 기다린 뒤 본다
    await waitFor(() => expect(pricesQueryMock).toHaveBeenCalledWith('account-1', ['QLD']))
    await act(() => new Promise((resolve) => setTimeout(resolve, 450))) // 검증 디바운스(400ms)보다 길게
    expect(validationRequests()).toHaveLength(0)
  })
})

describe('useStrategyForm 유형 전환 값 누수', () => {
  const dcaRule = {
    ruleKey: null, direction: 'BUY' as const, orderType: 'MOC' as const, frequency: 'DAILY' as const, dayOfWeek: null, dayOfMonth: null,
    sizingType: 'AMOUNT' as const, amount: 300, percent: null, shortfall: 'PARTIAL' as const, conditions: [],
  }

  beforeEach(() => {
    seed.auto = false
    vrRampMeta.value = rampTable()
    mockCreateMutate.mockClear()
    validationState.fieldErrors = []
    validationState.isError = false
    seedPreviewState.data.minSeed = 500
    seedPreviewState.data.skipReason = null
  })

  it('유형 전환: DCA 규칙·예수금 입력 → INFINITE → 제출 바디에 dca 없고 initialDeposit은 0 기준', async () => {
    const { result } = await renderForm({ accountId: 'account-1' })
    act(() => result.current.setType('DCA'))
    act(() => {
      result.current.form.setValue('rules', [dcaRule])
      result.current.form.setValue('initialDeposit', 900)
    })
    expect(result.current.submission?.body).toHaveProperty('dca')
    act(() => result.current.setType('INFINITE'))
    const sent = result.current.submission!
    expect(sent.kind).toBe('create')
    expect(sent.body).not.toHaveProperty('dca')
    expect(sent.body).toMatchObject({ type: 'INFINITE', initialDeposit: 0, cycleAutoStart: true, cycleReinvestPercent: 100, divisionCount: 20 })
  })

  it('반대 방향: INFINITE 예수금·분할 → DCA → 바디에 divisionCount·사이클 재시작 이전 값 없음', async () => {
    const { result } = await renderForm({ accountId: 'account-1' })
    act(() => {
      result.current.form.setValue('initialDeposit', 900)
      result.current.form.setValue('divisionCount', 40)
      result.current.form.setValue('cycleReinvestPercent', 0)
    })
    expect(result.current.submission?.body).toMatchObject({ divisionCount: 40, cycleAutoStart: true, cycleReinvestPercent: 0, initialDeposit: 900 })
    act(() => result.current.setType('DCA'))
    act(() => result.current.form.setValue('rules', [dcaRule]))
    const { body } = result.current.submission!
    expect(body).not.toHaveProperty('divisionCount')
    expect(body).not.toHaveProperty('initialDeposit')
    expect(body).toMatchObject({ type: 'DCA' })
    expect(body).not.toHaveProperty('cycleAutoStart')
    expect(body).not.toHaveProperty('cycleReinvestPercent')
  })

  it('전환 전에 뜬 보유 칸 오류는 전환 뒤에도 다시 검사해 남기고, 없던 오류는 새로 띄우지 않는다', async () => {
    const { result } = await renderForm({ accountId: 'account-1' })
    act(() => result.current.form.setValue('initialHoldings', 1.5)) // 스키마: 수량은 정수
    act(() => result.current.setType('VR'))
    expect(result.current.form.getFieldState('initialHoldings').error).toBeUndefined()

    await act(async () => { await result.current.form.trigger('initialHoldings') })
    expect(result.current.form.getFieldState('initialHoldings').error).toBeDefined()
    act(() => result.current.setType('PRIVACY'))
    await waitFor(() => expect(result.current.form.getFieldState('initialHoldings').error?.message).toBeTruthy())
  })

  it('시작예정일·자동 시작 끄기는 INFINITE → VR → INFINITE 전환 뒤에도 남는다(옛 전환과 같다)', async () => {
    const date = addDaysToKstDate(5)
    const { result } = await renderForm({ accountId: 'account-1' })
    act(() => {
      result.current.form.setValue('initialDeposit', 900)
      result.current.form.setValue('scheduledStartDate', date)
      result.current.form.setValue('cycleAutoStart', false)
    })
    act(() => result.current.setType('VR'))
    expect(result.current.form.getValues('scheduledStartDate')).toBe(date)
    expect(result.current.submission?.body).toMatchObject({ type: 'VR', scheduledStartDate: date })

    act(() => result.current.setType('INFINITE'))
    act(() => result.current.form.setValue('initialDeposit', 900))
    await act(async () => { result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>) })
    await waitFor(() => expect(mockCreateMutate).toHaveBeenCalled())
    expect(mockCreateMutate.mock.calls.at(-1)![0]).toMatchObject({ type: 'INFINITE', scheduledStartDate: date, cycleAutoStart: false, cycleReinvestPercent: 100 })
  })

  it('보유(평단가·수량)는 전환 뒤에도 남고 예수금은 0으로 돌아간다', async () => {
    const { result } = await renderForm({ accountId: 'account-1' })
    act(() => {
      result.current.form.setValue('initialAvgPrice', 50)
      result.current.form.setValue('initialHoldings', 3)
    })
    act(() => result.current.setType('VR'))
    expect(result.current.form.getValues()).toMatchObject({ type: 'VR', initialAvgPrice: 50, initialHoldings: 3, initialDeposit: 0 })
  })

  it('VR 등록: 메타에 vrRampDefaults가 없으면 바디에 자동 램프값이 없고 gMax 교차검증을 건너뛴다(placeholder는 "자동")', async () => {
    vrRampMeta.value = undefined
    const { result } = await renderForm({ accountId: 'account-1' })
    act(() => result.current.setType('VR'))
    act(() => {
      result.current.form.setValue('initialDeposit', 100000)
      result.current.form.setValue('gStepWeeks', 26)
      result.current.form.setValue('gMax', 5) // 표가 있었다면 초기 gradient(10)보다 작아 막혔다
    })
    // null이면 VrRampFields가 숫자 없이 "자동"을 보인다
    expect(result.current.vrRampDefaults).toBeNull()
    expect(result.current.cannotSubmit).toBe(false)
    expect(result.current.submitDisabledReason).toBeNull()
    await act(async () => { result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>) })
    await waitFor(() => expect(mockCreateMutate).toHaveBeenCalled())
    const sent = mockCreateMutate.mock.calls.at(-1)![0]
    expect(sent).toMatchObject({ type: 'VR', gStepWeeks: 26, gMax: 5 })
    for (const key of ['initialGradient', 'initialPoolLimitRate', 'poolLimitFloor']) expect(sent).not.toHaveProperty(key)
  })
})

// 새 enum 선언순(P → 무한매수법 → VR) 메타 — 목록은 메타 순서, 기본 유형은 무한매수법(쓸 수 없으면 첫 유형)
describe('useStrategyForm default type by meta order', () => {
  const metaInNewOrder = ({ infiniteEnabled = true } = {}): Partial<MetaBundle> => {
    const [infinite, privacy, vr] = hookMeta().strategyTypes!
    return {
      ...hookMeta(),
      strategyTypes: [{ ...privacy, supportedBrokers: ['MERITZ', 'MOCK'] }, { ...infinite, enabled: infiniteEnabled }, vr],
    }
  }

  // 앞 describe가 바꾼 대역 상태(예수금 자동 채움 끔 등)를 되돌린다
  beforeEach(() => {
    seed.value = 1200
    seed.auto = true
    mockCreateMutate.mockClear()
    seedPreviewState.data.minSeed = 500
    seedPreviewState.data.skipReason = null
    validationState.fieldErrors = []
    validationState.isError = false
  })

  it.each([
    ['MERITZ', 'PRIVACY'],
    ['MOCK', 'PRIVACY'],
    ['TOSS', 'INFINITE'],
  ] as const)('%s 계좌는 목록 첫 항목이 %s여도 무한매수법(TSLA)이 기본 유형이다', async (broker, firstListed) => {
    const { result } = await renderForm({ accountId: 'account-1', broker }, { meta: metaInNewOrder() })

    expect(result.current.enabledStrategyTypes[0]).toBe(firstListed)
    expect(result.current.form.getValues('type')).toBe('INFINITE')
    expect(result.current.form.getValues('ticker')).toBe('TSLA')
  })

  it('무한매수법을 쓸 수 없으면 쓸 수 있는 첫 유형이 기본이다', async () => {
    const { result } = await renderForm({ accountId: 'account-1', broker: 'MERITZ' }, { meta: metaInNewOrder({ infiniteEnabled: false }) })

    expect(result.current.enabledStrategyTypes).toEqual(['PRIVACY', 'VR'])
    expect(result.current.form.getValues('type')).toBe('PRIVACY')
    expect(result.current.form.getValues('ticker')).toBe('SOXL')
  })

  it('P전략을 직접 고르면 SOXL 고정 종목으로 등록 바디를 보낸다', async () => {
    const { result, settled } = await renderForm({ accountId: 'account-1', broker: 'MERITZ' }, { meta: metaInNewOrder() })

    act(() => result.current.setType('PRIVACY'))
    await settled()
    await act(async () => { result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>) })
    await waitFor(() => expect(mockCreateMutate).toHaveBeenCalled())
    expect(mockCreateMutate).toHaveBeenCalledWith({
      scheduledStartDate: todayKst(),
      type: 'PRIVACY',
      ticker: 'SOXL',
      cycleAutoStart: true, cycleReinvestPercent: 100,
      initialDeposit: 1200,
    })
  })
})

// 흡수된 hook·헬퍼 파일의 순수 함수 — 함수를 따라 옮겼다
describe('usableStrategyTypes', () => {
  const meta = {
    strategyTypes: [
      { code: 'INFINITE', availableTickers: ['TQQQ', 'SOXL'], enabled: true },
      { code: 'DCA', availableTickers: ['TQQQ', 'XYZ'], enabled: true },
      { code: 'VR', availableTickers: ['NOPE'], enabled: true },
      { code: 'PRIVACY', availableTickers: ['SOXL'], supportedBrokers: ['MERITZ', 'MOCK'], enabled: true },
      { code: 'DISABLED', availableTickers: ['TQQQ'], enabled: false },
    ],
    tickers: [{ code: 'TQQQ' }, { code: 'SOXL' }, { code: 'XYZ' }],
  } as unknown as Parameters<typeof usableStrategyTypes>[0]

  it('메타에 있는 티커를 쓸 수 있는 유형만 본다', () => {
    expect(usableStrategyTypes(meta, 'MERITZ')).toEqual(['INFINITE', 'DCA', 'PRIVACY'])
  })

  it('계좌 증권사가 supportedBrokers에 없는 유형은 숨긴다', () => {
    expect(usableStrategyTypes(meta, 'TOSS')).toEqual(['INFINITE', 'DCA'])
  })

  it('MOCK 계좌는 PRIVACY를 등록할 수 있다', () => {
    expect(usableStrategyTypes(meta, 'MOCK')).toContain('PRIVACY')
  })
})

describe('deriveRuntimeFields', () => {
  const runtime = (defaultValue: string) => ({
    enabled: true,
    fields: { ticker: { allowedValues: ['UPRO', 'QLD'], defaultValue, customizable: true } },
  })

  it('설정 기본값이 허용 목록에 있으면 그 값', () => {
    expect(deriveRuntimeFields(undefined, runtime('QLD'), () => true, false).defaultTicker).toBe('QLD')
  })

  it('설정 기본값이 허용 목록 밖이면 첫 허용값', () => {
    expect(deriveRuntimeFields(undefined, runtime('SOXL'), () => true, false).defaultTicker).toBe('UPRO')
  })

  it('수정 모드는 기존 전략 티커', () => {
    expect(deriveRuntimeFields({ ticker: 'QLD' } as Strategy, runtime('UPRO'), () => true, false).defaultTicker).toBe('QLD')
  })

  it('허용되지 않은 티커는 목록과 기본값에서 뺀다', () => {
    const r = deriveRuntimeFields(undefined, runtime('UPRO'), (code) => code !== 'UPRO', false)
    expect(r.availableTickers).toEqual(['QLD'])
    expect(r.defaultTicker).toBe('QLD')
  })

  it('수정 모드는 필터와 무관하게 기존 티커', () => {
    expect(deriveRuntimeFields({ ticker: 'XYZ' } as Strategy, runtime('UPRO'), () => false, false).availableTickers).toEqual(['XYZ'])
  })

  it('수정 모드는 응답의 divisionCount가 아니라 유형 meta로 판정한다', () => {
    const privacy = { ticker: 'SOXL', divisionCount: 40 } as Strategy
    expect(deriveRuntimeFields(privacy, runtime('SOXL'), () => true, false).usesDivisionCount).toBe(false)
    expect(deriveRuntimeFields({ ticker: 'TQQQ' } as Strategy, runtime('TQQQ'), () => true, true).usesDivisionCount).toBe(true)
  })
})

describe('isBelowMinSeed·isInvalidSeed·holdingsValueOf', () => {
  it.each([
    ['예수금+평가금이 최소를 채우면 통과', 2300.6, 1131, 3429.6, false],
    ['모자라면 미달', 2000, 1131, 3429.6, true],
    ['평가금만으로 채우면 예수금 0도 통과', 0, 3100, 3000, false],
    ['최소 투자금을 모르면 판정하지 않는다', 0, 0, null, false],
    ['예수금이 비면 판정하지 않는다', null, 0, 3000, false],
    ['보유 평가금을 모르면 판정하지 않는다(서버가 거른다)', 0, null, 3000, false],
  ])('%s', (_name, seedUsd, holdingsValue, minSeed, expected) => {
    expect(isBelowMinSeed({ seedUsd, holdingsValue, minSeed })).toBe(expected)
  })

  it('보유 평가금은 시세 × 수량이고, 보유가 있는데 시세를 모르면 null이다', () => {
    expect(holdingsValueOf(13, 87)).toBe(1131)
    expect(holdingsValueOf(null, null)).toBe(0)
    expect(holdingsValueOf(13, null)).toBeNull()
  })

  it('allows zero deposit when there are existing holdings', () => {
    expect(isInvalidSeed({ seedUsd: 0, avgPrice: 100, quantity: 31 })).toBe(false)
  })

  it('still rejects zero deposit when there are no existing holdings', () => {
    expect(isInvalidSeed({ seedUsd: 0, avgPrice: null, quantity: null })).toBe(true)
  })
})

describe('useStrategyForm 하단 일반 문구', () => {
  it('칸 오류 자리가 없는 칸을 zod가 거절하면 하단에 "입력값을 다시 확인하세요."를 보이고 제출하지 않는다', async () => {
    mockUpdateMutate.mockClear()
    seed.auto = false
    validationState.fieldErrors = []
    validationState.isError = false
    // 수정은 허용값 가드가 없어 분할 수 형식(정수)은 zod만 거른다 — 분할 수는 칸 오류를 그리지 않는다
    const initial = { id: 's', accountId: 'account-1', type: 'INFINITE', status: 'ACTIVE', ticker: 'TSLA', cycleAutoStart: true, cycleReinvestPercent: 100, initialDeposit: 1200, divisionCount: 20, isReverseMode: false, cycleInProgress: true, allowedActions: [], blockedActions: [], currentHoldings: 3 } as Strategy
    const { result } = await renderForm({ accountId: 'account-1', initial })
    act(() => result.current.form.setValue('divisionCount', 2.5))
    expect(result.current.cannotSubmit).toBe(false)
    expect(result.current.submitDisabledReason).toBeNull()
    await act(async () => { result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>) })
    await waitFor(() => expect(result.current.submitDisabledReason).toBe('입력값을 다시 확인하세요.'))
    expect(result.current.submitDisabledField).toBeNull()
    expect(mockUpdateMutate).not.toHaveBeenCalled()
  })
})

describe('useStrategyForm 시드 첫 값', () => {
  it('등록은 0에서 시작하고 수정은 저장값을 유지한다(시드 수정 판정 기준)', async () => {
    seed.auto = false
    expect((await renderForm({ accountId: 'account-1' })).result.current.form.getValues('initialDeposit')).toBe(0)
    const initial = { id: 's', accountId: 'account-1', type: 'INFINITE', status: 'ACTIVE', ticker: 'TSLA', cycleAutoStart: true, cycleReinvestPercent: 100, initialDeposit: 1200, isReverseMode: false, cycleInProgress: true, allowedActions: ['EDIT_SEED'], blockedActions: [], currentHoldings: 0 } as Strategy
    const { result } = await renderForm({ accountId: 'account-1', initial })
    expect(result.current.form.getValues('initialDeposit')).toBe(1200)
    // 검증 바디에는 손대지 않은 시드도 싣는다 — 빼면 서버가 가용 예수금·최소 투자금을 주지 않는다(저장 바디에서는 뺀다)
    expect(result.current.submission?.body).toEqual({ type: 'INFINITE', ticker: 'TSLA', cycleAutoStart: true, cycleReinvestPercent: 100, initialDeposit: 1200 })
  })
})

describe('useStrategyForm 수정의 예수금', () => {
  const REPORT_WINDOW = '오늘 마감 리포트가 끝나기 전에는 예수금을 수정할 수 없습니다.'
  const editable = (over: Partial<Strategy> = {}) => ({
    id: 's', accountId: 'account-1', type: 'INFINITE', status: 'ACTIVE', ticker: 'TSLA', cycleAutoStart: true, cycleReinvestPercent: 100,
    initialDeposit: 1200, ledgerDeposit: 1500, startDate: '2026-12-01', isReverseMode: false, cycleInProgress: true,
    allowedActions: ['EDIT_SEED'], blockedActions: [], currentHoldings: 0, ...over,
  }) as Strategy
  const submit = (result: { current: ReturnType<typeof useFormUnderTest> }) =>
    act(async () => { result.current.onSubmit({ preventDefault() {} } as React.FormEvent<HTMLFormElement>) })

  beforeEach(() => {
    seed.auto = false
    validationState.fieldErrors = []
    validationState.warnings = []
    validationState.isError = false
    seedPreviewState.data = { basePrice: 100, minSeed: 500, skipReason: null, availableCash: null }
  })

  it('손대지 않으면 저장 바디에 싣지 않는다 — 그사이 바뀐 장부 예수금을 시작 금액으로 덮지 않는다', async () => {
    const { result } = await renderForm({ accountId: 'account-1', initial: editable() })
    act(() => result.current.form.setValue('cycleAutoStart', false))
    await submit(result)
    await waitFor(() => expect(mockUpdateMutate).toHaveBeenCalledWith({ type: 'INFINITE', ticker: 'TSLA', cycleAutoStart: false, cycleReinvestPercent: 100 }))
    expect(validationRequests()[0].body).toMatchObject({ initialDeposit: 1500 })
  })

  it('첫 값은 시작 금액이 아니라 장부 예수금이라, 시작 금액과 같은 값으로 바꿔도 저장된다', async () => {
    const { result, settled } = await renderForm({ accountId: 'account-1', initial: editable() })
    expect(result.current.form.getValues('initialDeposit')).toBe(1500)
    act(() => result.current.form.setValue('initialDeposit', 1200))
    await settled()
    await submit(result)
    await waitFor(() => expect(mockUpdateMutate).toHaveBeenCalledWith(expect.objectContaining({ initialDeposit: 1200 })))
  })

  it.each([
    ['리포트 창', null, REPORT_WINDOW],
    ['최소 투자금', 'initialDeposit', '최소 투자금 미달'],
  ])('손대지 않은 예수금에 대한 서버 거절(%s)은 다른 설정 저장을 막지 않고, 바꾸면 막는다', async (_name, field, detail) => {
    validationState.fieldErrors = [{ field, detail }]
    const { result, settled } = await renderForm({ accountId: 'account-1', initial: editable() })
    expect(result.current.submitDisabledReason).toBeNull()
    act(() => result.current.form.setValue('initialDeposit', 1800))
    await settled()
    expect(result.current.submitDisabledReason).toBe(detail)
    await submit(result)
    await flush()
    expect(mockUpdateMutate).not.toHaveBeenCalled()

    // 원래 값으로 되돌리면 다시 저장된다
    act(() => result.current.form.setValue('initialDeposit', 1500))
    await waitFor(() => expect(result.current.submitDisabledReason).toBeNull())
    await submit(result)
    await waitFor(() => expect(mockUpdateMutate).toHaveBeenCalledTimes(1))
  })

  it('손대지 않은 예수금이 최소 투자금보다 적어도 미달로 보이지 않고 저장된다', async () => {
    seedPreviewState.data.minSeed = 5000
    validationState.warnings = [{ code: 'AVAILABLE_CASH_EXCEEDED', detail: '가용 예수금 초과' }]
    const { result } = await renderForm({ accountId: 'account-1', initial: editable() })
    expect(result.current.isBelowMinSeed).toBe(false)
    expect(result.current.warnings).toEqual([])
    await submit(result)
    await waitFor(() => expect(mockUpdateMutate).toHaveBeenCalled())
  })

  it('재투자 비율 거절은 예수금을 손대지 않아도 막는다', async () => {
    validationState.fieldErrors = [{ field: 'cycleReinvestPercent', detail: '비율 거절' }]
    const { result } = await renderForm({ accountId: 'account-1', initial: editable() })
    expect(result.current.submitDisabledReason).toBe('비율 거절')
  })

  it('폼을 연 채 장부 예수금이 바뀌면 손대지 않은 칸은 새 값을 따르고 저장 바디에는 싣지 않는다', async () => {
    const options = { accountId: 'account-1', initial: editable() }
    const { result, rerender } = await renderForm(options)
    options.initial = editable({ ledgerDeposit: 2000, startDate: '2026-12-20' })
    rerender()
    await waitFor(() => expect(result.current.form.getValues('initialDeposit')).toBe(2000))
    expect(toast.info).not.toHaveBeenCalled()
    await submit(result)
    await waitFor(() => expect(mockUpdateMutate).toHaveBeenCalled())
    expect(mockUpdateMutate.mock.calls[0][0]).not.toHaveProperty('initialDeposit')
  })

  it.each([
    ['장부 예수금', { ledgerDeposit: 1700 }, 1700],
    ['사이클', { startDate: '2026-12-20' }, 1500],
  ])('예수금을 입력한 뒤 %s이 바뀌면 입력을 새 값으로 되돌리고 다시 확인하게 한다', async (_name, change, expected) => {
    const options = { accountId: 'account-1', initial: editable() }
    const { result, rerender } = await renderForm(options)
    act(() => result.current.form.setValue('initialDeposit', 1800))
    options.initial = editable(change)
    rerender()
    await waitFor(() => expect(result.current.form.getValues('initialDeposit')).toBe(expected))
    expect(toast.info).toHaveBeenCalledWith('전략의 예수금이 바뀌어 입력한 예수금을 되돌렸습니다. 새 값을 확인한 뒤 다시 입력하세요.')
  })
})

describe('useStrategyForm 보유 평가금은 시세로 계산한다', () => {
  beforeEach(() => {
    seed.auto = false
    validationState.fieldErrors = []
    validationState.isError = false
    seedPreviewState.data = { basePrice: 100, minSeed: 1000, skipReason: null, availableCash: null }
  })
  const hold = (result: { current: ReturnType<typeof useFormUnderTest> }, avgPrice: number, quantity: number) => act(() => {
    result.current.form.setValue('initialAvgPrice', avgPrice)
    result.current.form.setValue('initialHoldings', quantity)
  })

  it('무한매수: 평단가가 낮아도 시세 평가금이 최소 투자금을 채우면 막지 않고, 평단가가 높아도 시세로 모자라면 막는다', async () => {
    const { result } = await renderForm({ accountId: 'account-1' })
    hold(result, 40, 10) // 원가 400, 시세 1000
    expect(result.current.isBelowMinSeed).toBe(false)
    expect(result.current.cannotSubmit).toBe(false)
    hold(result, 200, 9) // 원가 1800, 시세 900
    expect(result.current.isBelowMinSeed).toBe(true)
  })

  it('VR 인출식: 초기 자산도 시세로 본다', async () => {
    seedPreviewState.data.basePrice = 200
    const { result, settled } = await renderForm({ accountId: 'account-1' })
    act(() => result.current.setType('VR'))
    act(() => result.current.form.setValue('recurringMode', 'WITHDRAW'))
    act(() => result.current.form.setValue('recurringAmount', 100)) // 2주 주기 — 필요 자산 20,000
    hold(result, 50, 100) // 원가 5,000, 시세 20,000
    await settled()
    expect(result.current.submitDisabledReason).toBeNull()
    hold(result, 300, 99) // 원가 29,700, 시세 19,800
    expect(result.current.submitDisabledReason).toBe('인출식은 초기 자산이 $20,000.00 이상이어야 합니다.')
  })

  it('P전략: 서버 기준가는 매매표 시작금액이라 쓰지 않고 현재가로 본다(현재가를 모르면 평단가)', async () => {
    seedPreviewState.data.basePrice = 1000
    const { result, settled } = await renderForm({ accountId: 'account-1' })
    act(() => result.current.setType('PRIVACY'))
    hold(result, 50, 10) // 매매표 기준 10,000 / 평단가 500
    await settled()
    expect(result.current.isBelowMinSeed).toBe(true)
  })
})
