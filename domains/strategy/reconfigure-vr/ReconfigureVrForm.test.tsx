import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { describe, expect, it } from 'vitest'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { apiError, mockApi, type ApiHandlers } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { ReconfigureVrForm } from './ReconfigureVrForm'
import type { ReconfigureVrStrategy } from './model/reconfigureVrStrategy'

const strategy: ReconfigureVrStrategy = {
  id: 'strategy-1',
  accountId: 'account-1',
  type: 'VR',
  status: 'ACTIVE',
  ticker: 'TQQQ',
  cycleAutoStart: false, cycleReinvestPercent: 100,
  isReverseMode: false,
  cycleInProgress: true,
  allowedActions: [],
  blockedActions: [],
  vr: {
    value: 3000,
    bandWidth: 15,
    intervalWeeks: 4,
    recurringAmount: -100,
    poolLimit: 1000,
    poolLimitRate: 0.5,
    gradient: 18, // 현재 스냅샷 — initialGradient(10)와 의도적으로 다르게 둠
    initialGradient: 10,
    gGraceWeeks: 52,
    gStepWeeks: 26,
    gMax: 20,
    initialPoolLimitRate: 0.75,
    pGraceWeeks: 52,
    pStepWeeks: 26,
    poolLimitFloor: 0.5,
  },
}


let requests: { method: string; path: string; body: unknown }[] = []

const PASSED = { fieldErrors: [], warnings: [], derived: {} }

function renderForm(target: ReconfigureVrStrategy = strategy, validation: ApiHandlers['POST /api/trading-cycles/{id}/vr-config-validations'] = PASSED, put: unknown = strategy) {
  ;({ requests } = mockApi({
    'GET /api/trading-cycles/{id}': target as never,
    'POST /api/trading-cycles/{id}/vr-config-validations': validation,
    'PUT /api/trading-cycles/{id}/vr-config': put as never,
    // 저장 뒤 훅이 전략 목록을 다시 맞춘다
    'GET /api/trading-cycles': { items: [strategy] } as never,
    'GET /api/accounts/{accountId}/trading-cycles': { items: [strategy] } as never,
  }))
  // 페이지가 심어 두는 전략 단건 캐시
  const queryClient = createQueryClient()
  queryClient.setQueryData($api.queryOptions('get', '/api/trading-cycles/{id}', { params: { path: { id: target.id } } }).queryKey, target)
  return renderApp(<ReconfigureVrForm accountId="account-1" strategyId={target.id} />, { queryClient })
}

// 보낸 PUT 바디 — JSON을 거치므로 undefined 필드는 없다
const submitted = () => requests.find((r) => r.method === 'PUT')?.body as Record<string, unknown> | undefined
// 막힌 제출의 판정이 끝났다는 신호 — onSubmit이 첫 오류 칸으로 포커스를 옮긴다. 칸 오류 문구는 입력 즉시 떠서 신호가 못 된다
// 전체 스위트 부하에서 1초 기본 대기를 넘긴 적이 있어 여유를 둔다
const blockedAt = (label: string) => waitFor(() => expect(screen.getByLabelText(label)).toHaveFocus(), { timeout: 4000 })
const submittedAfterSend = async () => {
  await waitFor(() => expect(submitted()).toBeDefined())
  return submitted() as Record<string, unknown>
}

describe('ReconfigureVrForm', () => {
  it('다음 롤오버부터 반영되고 첫 미국장 개장 전이면 바로 반영된다는 안내를 상시 노출한다', () => {
    renderForm(strategy)
    expect(screen.getByText(/다음 롤오버부터 새 설정으로 주문합니다.*첫 미국장이 열리기 전인 전략은 바로 새 설정으로 바뀝니다/)).toBeInTheDocument()
    expect(screen.queryByText(/미체결 주문이 모두 취소/)).not.toBeInTheDocument()
  })

  it('램프 필드 초깃값을 gradient/poolLimit이 아닌 initialGradient/initialPoolLimitRate에서 채운다', () => {
    renderForm(strategy)
    const initialGradientInput = screen.getByLabelText('초기 G값') as HTMLInputElement
    const initialPoolLimitRateInput = screen.getByLabelText('초기 Pool 한도') as HTMLInputElement
    expect(initialGradientInput.value).toBe('10')
    // initialPoolLimitRate는 0~1 비율로 저장되지만 화면엔 %로 환산해 표시(0.75 → 75)
    expect(initialPoolLimitRateInput.value).toBe('75')
  })

  it('G값 단계 주기를 0으로 바꾸면 상한·유예가 0으로 비활성되고, 0에서 벗어나면 빈 칸으로 리셋된다', () => {
    renderForm(strategy)
    const step = screen.getByLabelText('G값 단계 주기') as HTMLInputElement
    const gMax = screen.getByLabelText('G값 상한') as HTMLInputElement
    const grace = screen.getByLabelText('G값 유예') as HTMLInputElement
    fireEvent.change(step, { target: { value: '0' } })
    expect(gMax).toBeDisabled()
    expect(gMax.value).toBe('0')
    expect(grace).toBeDisabled()
    expect(grace.value).toBe('0')
    fireEvent.change(step, { target: { value: '10' } })
    expect(gMax).not.toBeDisabled()
    expect(gMax.value).toBe('')
    expect(grace.value).toBe('')
  })

  it('Pool 한도 단계 주기를 0으로 바꾸면 하한·유예가 0으로 비활성되고, 0에서 벗어나면 빈 칸으로 리셋된다', () => {
    renderForm(strategy)
    const step = screen.getByLabelText('Pool 한도 단계 주기') as HTMLInputElement
    const floor = screen.getByLabelText('Pool 한도 하한') as HTMLInputElement
    const grace = screen.getByLabelText('Pool 한도 유예') as HTMLInputElement
    fireEvent.change(step, { target: { value: '0' } })
    expect(floor).toBeDisabled()
    expect(floor.value).toBe('0')
    expect(grace).toBeDisabled()
    fireEvent.change(step, { target: { value: '8' } })
    expect(floor).not.toBeDisabled()
    expect(floor.value).toBe('')
    expect(grace.value).toBe('')
  })

  it('제출 시 즉시 뮤테이션을 호출하지 않고 확인 다이얼로그를 먼저 띄운다', async () => {
    renderForm(strategy)
    fireEvent.click(screen.getByRole('button', { name: '재설정' }))
    expect(await screen.findByText('VR 전략을 재설정하시겠습니까?')).toBeInTheDocument()
    expect(screen.getByRole('alertdialog')).toHaveTextContent(/다음 롤오버부터 적용되고.*첫 미국장이 열리기 전이면 지금 사이클에 바로 적용됩니다/)
    expect(submitted()).toBeUndefined()
  })

  it('바꾼 칸만 보낸다 — 손대지 않은 칸은 서버가 현재 값을 이어받아, 화면을 연 뒤 바뀐 설정을 되돌리지 않는다', async () => {
    renderForm(strategy)
    fireEvent.change(screen.getByLabelText('밴드 폭'), { target: { value: '20' } })
    fireEvent.click(screen.getByRole('button', { name: '재설정' }))
    fireEvent.click(await screen.findByRole('button', { name: '재설정 확정' }))

    expect(await submittedAfterSend()).toEqual({ bandWidth: 20 })
  })

  it('저장 뒤 다시 열면 전략 캐시의 새 설정으로 시작한다', async () => {
    const saved = { ...strategy, vr: { ...strategy.vr, bandWidth: 20 } }
    const { queryClient, unmount } = renderForm(strategy, PASSED, saved)
    fireEvent.change(screen.getByLabelText('밴드 폭'), { target: { value: '20' } })
    fireEvent.click(screen.getByRole('button', { name: '재설정' }))
    fireEvent.click(await screen.findByRole('button', { name: '재설정 확정' }))
    await waitFor(() => expect(useRouter().push).toHaveBeenCalled())
    unmount()

    renderApp(<ReconfigureVrForm accountId="account-1" strategyId={strategy.id} />, { queryClient })
    expect(screen.getByLabelText('밴드 폭')).toHaveValue('20')
  })

  describe('폼을 연 채 설정이 바뀌면', () => {
    const detailKey = $api.queryOptions('get', '/api/trading-cycles/{id}', { params: { path: { id: strategy.id } } }).queryKey
    const changed = { ...strategy, vr: { ...strategy.vr, bandWidth: 25 } }

    it('손대지 않은 폼은 새 설정으로 맞추고, 그 뒤 바꾼 칸은 새 설정과 비교해 보낸다', async () => {
      const { queryClient } = renderForm(strategy)
      act(() => { queryClient.setQueryData(detailKey, changed) })
      await waitFor(() => expect(screen.getByLabelText('밴드 폭')).toHaveValue('25'))
      expect(toast.info).not.toHaveBeenCalled()

      fireEvent.change(screen.getByLabelText('밴드 폭'), { target: { value: '15' } })
      fireEvent.click(screen.getByRole('button', { name: '재설정' }))
      fireEvent.click(await screen.findByRole('button', { name: '재설정 확정' }))
      expect(await submittedAfterSend()).toEqual({ bandWidth: 15 })
    })

    it('입력한 값은 되돌리고 알리며, 열려 있던 확인창은 닫는다', async () => {
      const { queryClient } = renderForm(strategy)
      fireEvent.change(screen.getByLabelText('밴드 폭'), { target: { value: '20' } })
      fireEvent.click(screen.getByRole('button', { name: '재설정' }))
      await screen.findByRole('button', { name: '재설정 확정' })
      act(() => { queryClient.setQueryData(detailKey, changed) })
      await waitFor(() => expect(screen.getByLabelText('밴드 폭')).toHaveValue('25'))
      expect(toast.info).toHaveBeenCalledTimes(1)
      await waitFor(() => expect(screen.queryByRole('button', { name: '재설정 확정' })).not.toBeInTheDocument())
      expect(submitted()).toBeUndefined()
    })

    it('저장 응답에 다른 곳에서 바뀐 칸이 섞여 와도 되돌렸다고 알리지 않는다', async () => {
      renderForm(strategy, PASSED, { ...changed, vr: { ...changed.vr, intervalWeeks: 2 } })
      fireEvent.change(screen.getByLabelText('밴드 폭'), { target: { value: '25' } })
      fireEvent.click(screen.getByRole('button', { name: '재설정' }))
      fireEvent.click(await screen.findByRole('button', { name: '재설정 확정' }))
      expect(await submittedAfterSend()).toEqual({ bandWidth: 25 })
      await waitFor(() => expect(useRouter().push).toHaveBeenCalled())
      expect(toast.info).not.toHaveBeenCalled()
    })

    it('옛 설정에서 거절된 입력도 새 설정에서는 다시 검증해 확정할 수 있다', async () => {
      let rejects = true
      const { queryClient } = renderForm(strategy, () => (rejects ? { fieldErrors: [{ field: 'bandWidth', detail: '지금 설정에서는 쓸 수 없는 값입니다.' }], warnings: [], derived: {} } : PASSED) as never)
      fireEvent.change(screen.getByLabelText('밴드 폭'), { target: { value: '20' } })
      expect(await screen.findByText('지금 설정에서는 쓸 수 없는 값입니다.')).toBeInTheDocument()

      rejects = false
      act(() => { queryClient.setQueryData(detailKey, changed) })
      await waitFor(() => expect(screen.getByLabelText('밴드 폭')).toHaveValue('25'))
      fireEvent.change(screen.getByLabelText('밴드 폭'), { target: { value: '20' } })
      // 검증 디바운스(400ms)와 응답이 끝난 뒤에도 거절이 되살아나지 않는다
      await act(() => new Promise((resolve) => setTimeout(resolve, 600)))
      expect(screen.queryByText('지금 설정에서는 쓸 수 없는 값입니다.')).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: '재설정' }))
      expect(await screen.findByRole('button', { name: '재설정 확정' })).toBeInTheDocument()
    })

    it('저장이 진행 중이면 끝난 뒤에 맞춘다 — 보낸 입력을 되돌렸다고 알리지 않는다', async () => {
      let finish = (_: unknown) => {}
      const { queryClient } = renderForm(strategy, PASSED, () => new Promise((resolve) => { finish = resolve }))
      fireEvent.change(screen.getByLabelText('밴드 폭'), { target: { value: '20' } })
      fireEvent.click(screen.getByRole('button', { name: '재설정' }))
      fireEvent.click(await screen.findByRole('button', { name: '재설정 확정' }))
      expect(await submittedAfterSend()).toEqual({ bandWidth: 20 })
      // 캐시 알림은 다음 틱에 온다 — 화면에 반영될 때까지 기다린다
      await act(async () => {
        queryClient.setQueryData(detailKey, { ...strategy, vr: { ...strategy.vr, intervalWeeks: 2 } })
        await new Promise((resolve) => setTimeout(resolve, 20))
      })
      expect(screen.getByLabelText('밴드 폭')).toHaveValue('20')

      await act(async () => finish({ ...strategy, vr: { ...strategy.vr, bandWidth: 20, intervalWeeks: 2 } }))
      await waitFor(() => expect(useRouter().push).toHaveBeenCalled())
      expect(toast.info).not.toHaveBeenCalled()
    })

    it('새 설정이 입력과 같으면 알리지 않고, 바뀌는 값이 없어진 확인창은 닫는다', async () => {
      const { queryClient } = renderForm(strategy)
      fireEvent.change(screen.getByLabelText('밴드 폭'), { target: { value: '25' } })
      fireEvent.click(screen.getByRole('button', { name: '재설정' }))
      await screen.findByRole('button', { name: '재설정 확정' })
      act(() => { queryClient.setQueryData(detailKey, changed) })
      await waitFor(() => expect(screen.queryByRole('button', { name: '재설정 확정' })).not.toBeInTheDocument())
      expect(screen.getByLabelText('밴드 폭')).toHaveValue('25')
      expect(toast.info).not.toHaveBeenCalled()
    })
  })

  it('서버 검증은 제출과 같은 바디를 받고, 지금 입력에 대한 거절이면 확인 다이얼로그를 열지 않는다', async () => {
    renderForm(strategy, { fieldErrors: [{ field: 'bandWidth', detail: '밴드 폭은 허용 범위를 벗어났습니다.' }], warnings: [], derived: {} })
    fireEvent.change(screen.getByLabelText('밴드 폭'), { target: { value: '99' } })
    await waitFor(() => expect(requests.filter((r) => r.method === 'POST').at(-1)?.body).toEqual({ bandWidth: 99 }))
    expect(await screen.findByText('밴드 폭은 허용 범위를 벗어났습니다.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '재설정' }))
    // onSubmit은 비동기 검증(form.trigger) 뒤에 판정한다 — 거절이면 사유로 포커스를 옮기므로 그때까지 기다린 뒤 확인한다
    await waitFor(() => expect(screen.getByText('밴드 폭은 허용 범위를 벗어났습니다.')).toHaveFocus())
    expect(screen.queryByText('VR 전략을 재설정하시겠습니까?')).not.toBeInTheDocument()
  })

  it('섹션 제목에 (선택)을 붙이지 않는다', () => {
    renderForm(strategy)
    expect(screen.queryByText(/\(선택\)/)).not.toBeInTheDocument()
  })

  it.each([
    ['bandWidth', '밴드 폭'], ['intervalWeeks', '리밸런싱 주기'], ['recurringAmount', '적립금(+)/인출금(-)'],
    ['initialGradient', '초기 G값'], ['gGraceWeeks', 'G값 유예'], ['gMax', 'G값 상한'], ['gStepWeeks', 'G값 단계 주기'],
    ['initialPoolLimitRate', '초기 Pool 한도'], ['pGraceWeeks', 'Pool 한도 유예'], ['poolLimitFloor', 'Pool 한도 하한'], ['pStepWeeks', 'Pool 한도 단계 주기'],
  ])('서버 400 fieldErrors %s는 그 칸(%s)에 붙고 포커스가 간다', async (field, label) => {
    const sentence = '서버 거절 문장입니다.'
    renderForm(strategy, PASSED, apiError(400, { detail: '입력값이 올바르지 않습니다.', fieldErrors: [{ field, detail: sentence }] }))
    fireEvent.click(screen.getByRole('button', { name: '재설정' }))
    fireEvent.click(await screen.findByRole('button', { name: '재설정 확정' }))
    expect(await screen.findByText(sentence)).toBeInTheDocument()
    expect(screen.getByLabelText(label)).toHaveAttribute('aria-invalid', 'true')
    await waitFor(() => expect(screen.getByLabelText(label)).toHaveFocus(), { timeout: 4000 })
    // 버튼 위 root.server 문장으로 새지 않는다
    expect(screen.getAllByText(sentence)).toHaveLength(1)
  })

  it('칸 없는 제출 400 문장은 버튼 위에 남고, 입력을 바꿔 새 검증 결과가 오면 지운다', async () => {
    const sentence = '필드 없는 거절 문장입니다.'
    renderForm(strategy, PASSED, apiError(400, { detail: '입력값이 올바르지 않습니다.', fieldErrors: [{ field: null, detail: sentence }] }))
    fireEvent.click(screen.getByRole('button', { name: '재설정' }))
    fireEvent.click(await screen.findByRole('button', { name: '재설정 확정' }))
    await waitFor(() => expect(screen.queryByText('VR 전략을 재설정하시겠습니까?')).not.toBeInTheDocument())
    expect(await screen.findByText(sentence)).toBeVisible()
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(screen.getByText(sentence)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('밴드 폭'), { target: { value: '12' } })
    await waitFor(() => expect(screen.queryByText(sentence)).not.toBeInTheDocument())
  })

  it('확인 단계에 바뀌는 값을 전후로 보인다', async () => {
    renderForm(strategy, PASSED)
    fireEvent.change(screen.getByLabelText('밴드 폭'), { target: { value: '20' } })
    fireEvent.click(screen.getByRole('button', { name: '재설정' }))
    expect(await screen.findByText(/바뀌는 값: 밴드 폭 15% → 20%\./)).toBeInTheDocument()
  })

  it('재설정이 실패하면 확인 다이얼로그를 닫아 칸 오류가 보이게 한다', async () => {
    renderForm(strategy, PASSED, apiError(400, { detail: '입력값이 올바르지 않습니다.', fieldErrors: [{ field: 'bandWidth', detail: '밴드 폭은 허용 범위를 벗어났습니다.' }] }))
    fireEvent.click(screen.getByRole('button', { name: '재설정' }))
    fireEvent.click(await screen.findByRole('button', { name: '재설정 확정' }))
    await waitFor(() => expect(screen.queryByText('VR 전략을 재설정하시겠습니까?')).not.toBeInTheDocument())
    expect(screen.getByText('밴드 폭은 허용 범위를 벗어났습니다.')).toBeVisible()
  })

  it('검증 호출이 실패해도(503) 제출을 막지 않는다 — 제출에서 서버가 다시 거른다', async () => {
    renderForm(strategy, apiError(503, { detail: '증권사 응답 지연' }))
    // 막지 않고 안내만 한다(1회 재시도 뒤)
    expect(await screen.findByText('입력값 사전 확인을 불러오지 못했습니다. 제출하면 서버가 다시 확인합니다.', {}, { timeout: 3000 })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '재설정' }))
    fireEvent.click(await screen.findByRole('button', { name: '재설정 확정' }))
    expect(await submittedAfterSend()).toEqual({})
  })

  it('재설정 성공 시 사이클이 교체되므로 주문 미리보기 등을 무효화한 뒤 상세로 이동한다', async () => {
    const { queryClient } = renderForm(strategy)
    const statsKey = ['get', '/api/stats/summary', { params: { query: { currency: 'USD' } } }]
    const previewKey = ['get', '/api/trading-cycles/{id}/preview', { params: { path: { id: strategy.id } } }]
    const totalsKey = ['get', '/api/accounts/{accountId}/ledger-totals', { params: { path: { accountId: 'account-1' } } }]
    for (const key of [statsKey, previewKey, totalsKey]) queryClient.setQueryData(key, {})
    fireEvent.click(screen.getByRole('button', { name: '재설정' }))
    fireEvent.click(await screen.findByRole('button', { name: '재설정 확정' }))

    await waitFor(() => expect(useRouter().push).toHaveBeenCalledWith(`/accounts/account-1/strategies/${strategy.id}`))
    // 이동 뒤에도(요청은 끝났다) 확인이 다시 눌리지 않는다
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(screen.getByRole('button', { name: '재설정 중…' })).toBeDisabled()
    for (const key of [statsKey, previewKey, totalsKey]) expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
  })

  it('인출 모드로 전환 후 금액을 입력하면 음수로 제출된다', async () => {
    renderForm(strategy)
    fireEvent.click(screen.getByRole('button', { name: '- 인출' }))
    fireEvent.change(screen.getByLabelText('적립금(+)/인출금(-)'), { target: { value: '200' } })
    fireEvent.click(screen.getByRole('button', { name: '재설정' }))
    fireEvent.click(await screen.findByRole('button', { name: '재설정 확정' }))

    expect((await submittedAfterSend()).recurringAmount).toBe(-200)
  })

  it('금액 재입력 없이 인출→적립 모드만 전환해도 부호가 양수로 재계산된다', async () => {
    // strategy fixture는 recurringAmount: -100 (인출식)으로 설정돼 있음 — 초기 recurringMode는 WITHDRAW
    renderForm(strategy)
    fireEvent.click(screen.getByRole('button', { name: '+ 적립' }))

    const amountInput = screen.getByLabelText('적립금(+)/인출금(-)') as HTMLInputElement
    expect(amountInput.value).toBe('100')

    fireEvent.click(screen.getByRole('button', { name: '재설정' }))
    fireEvent.click(await screen.findByRole('button', { name: '재설정 확정' }))

    expect((await submittedAfterSend()).recurringAmount).toBe(100)
  })

  it('금액 재입력 없이 적립→인출 모드만 전환해도 부호가 음수로 재계산된다', async () => {
    // recurringAmount가 양수(적립식)인 상태에서 시작해야 인출 전환 시 부호 재계산 여부가 갈린다 —
    // strategy 원본 fixture(-100)로는 WITHDRAW로 전환해도 값이 그대로 -100이라 버그 유무를 구분하지 못한다.
    const depositStrategy: ReconfigureVrStrategy = { ...strategy, vr: { ...strategy.vr, recurringAmount: 100 } }
    renderForm(depositStrategy)
    fireEvent.click(screen.getByRole('button', { name: '- 인출' }))

    const amountInput = screen.getByLabelText('적립금(+)/인출금(-)') as HTMLInputElement
    expect(amountInput.value).toBe('100')

    fireEvent.click(screen.getByRole('button', { name: '재설정' }))
    fireEvent.click(await screen.findByRole('button', { name: '재설정 확정' }))

    expect((await submittedAfterSend()).recurringAmount).toBe(-100)
  })

  it('인출 모드에서 금액 칸을 비우면 거치로 바꾸지 않고 오류로 막는다', async () => {
    // fixture는 recurringAmount: -100 — 초기 모드 WITHDRAW
    renderForm(strategy)
    fireEvent.change(screen.getByLabelText('적립금(+)/인출금(-)'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: '재설정' }))

    await blockedAt('적립금(+)/인출금(-)')
    expect(screen.getByText('인출금을 0보다 크게 입력하세요.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '재설정 확정' })).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('적립금(+)/인출금(-)'), { target: { value: '50' } })
    await waitFor(() => expect(screen.queryByText('인출금을 0보다 크게 입력하세요.')).not.toBeInTheDocument())
  })

  it('거치에서 적립으로 바꾼 직후엔 오류를 띄우지 않고, 금액 없이 제출하면 적립금 오류로 막는다', async () => {
    const holdStrategy: ReconfigureVrStrategy = { ...strategy, vr: { ...strategy.vr, recurringAmount: 0 } }
    renderForm(holdStrategy)
    fireEvent.click(screen.getByRole('button', { name: '+ 적립' }))
    expect(screen.queryByText('적립금을 0보다 크게 입력하세요.')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '재설정' }))
    expect(await screen.findByText('적립금을 0보다 크게 입력하세요.')).toBeInTheDocument()
  })

  it('재설정 바디: 밴드·주기 변경 + 확인 → mutate 바디 고정', async () => {
    renderForm({ ...strategy, vr: { ...strategy.vr, recurringAmount: 0 } })
    fireEvent.change(screen.getByLabelText('밴드 폭'), { target: { value: '20' } })
    fireEvent.change(screen.getByLabelText('리밸런싱 주기'), { target: { value: '8' } })
    fireEvent.click(screen.getByRole('button', { name: '재설정' }))
    fireEvent.click(await screen.findByRole('button', { name: '재설정 확정' }))

    const body = await submittedAfterSend()
    expect(body).toEqual({ bandWidth: 20, intervalWeeks: 8 })
    // 투자금 추가·인출은 전략 상세(CapitalForm)로 옮겼다 — 폐기된 키를 보내지 않는다
    for (const key of ['injectShares', 'injectSharePrice', 'injectDeposit', 'withdrawShares', 'withdrawDeposit']) {
      expect(Object.keys(body)).not.toContain(key)
    }
  })

  it('거치 모드로 바꾸면 0으로 보낸다', async () => {
    renderForm(strategy)
    fireEvent.click(screen.getByRole('button', { name: '거치' }))
    fireEvent.click(screen.getByRole('button', { name: '재설정' }))
    fireEvent.click(await screen.findByRole('button', { name: '재설정 확정' }))

    expect((await submittedAfterSend()).recurringAmount).toBe(0)
    expect(submitted()).not.toHaveProperty('recurringMode')
  })

  it('gMax가 initialGradient보다 작으면 확인 다이얼로그를 열지 않는다', async () => {
    renderForm(strategy)
    fireEvent.change(screen.getByLabelText('G값 상한'), { target: { value: '5' } }) // initialGradient=10보다 작음
    fireEvent.click(screen.getByRole('button', { name: '재설정' }))

    await blockedAt('G값 상한')
    expect(screen.getByText('G값 상한은 초기값 이상이어야 합니다.')).toBeInTheDocument()

    expect(screen.queryByText('VR 전략을 재설정하시겠습니까?')).not.toBeInTheDocument()
    expect(submitted()).toBeUndefined()
  })

  it.each([
    ['밴드 폭', '0'],
    ['리밸런싱 주기', '0'],
    ['초기 G값', '0'],
    ['G값 유예', '-1'],
    ['G값 단계 주기', '-1'],
    ['초기 Pool 한도', '150'],
    ['Pool 한도 유예', '-1'],
    ['Pool 한도 단계 주기', '-1'],
  ])('%s 칸의 오류를 표시하고 막힌 제출은 그 칸으로 포커스를 옮긴다', async (label, value) => {
    renderForm(strategy)
    const input = screen.getByLabelText(label)
    fireEvent.change(input, { target: { value } })
    fireEvent.click(screen.getByRole('button', { name: '재설정' }))

    await waitFor(() => expect(input).toHaveFocus())
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription(/입력하세요/)
    expect(screen.queryByText('VR 전략을 재설정하시겠습니까?')).not.toBeInTheDocument()
  })

  it('오류가 여럿이면 화면에서 첫 오류 칸으로 포커스를 옮긴다', async () => {
    renderForm(strategy)
    fireEvent.change(screen.getByLabelText('리밸런싱 주기'), { target: { value: '0' } })
    fireEvent.change(screen.getByLabelText('밴드 폭'), { target: { value: '0' } })
    fireEvent.click(screen.getByRole('button', { name: '재설정' }))

    await waitFor(() => expect(screen.getByLabelText('밴드 폭')).toHaveFocus())
  })

  it('취소를 누르면 상세 페이지로 이동한다', () => {
    renderForm(strategy)
    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    expect(useRouter().push).toHaveBeenCalledWith(`/accounts/account-1/strategies/${strategy.id}`)
  })
})
