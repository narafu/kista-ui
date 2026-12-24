import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import type { Strategy } from '@domains/strategy/model/types'
import { strategy as buildStrategy } from '@domains/strategy/model/fixtures'
import { $api } from '@shared/api/client'
import { apiError, mockApi, type ApiHandlers } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { DcaStrategyDetail } from './DcaStrategyDetail'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('./DcaExecutionHistory', () => ({ DcaExecutionHistory: () => null }))
vi.mock('@domains/strategy/cycle-history/StrategyTradesTab', () => ({ StrategyTradesTab: () => null }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), warning: vi.fn(), error: vi.fn() } }))

const initial: Strategy = buildStrategy({ id: 'd1', type: 'DCA', ticker: 'UPRO', status: 'ACTIVE' })
const result = (failedCount: number, credentialFailedCount = 0, cancelledCount = 0) => ({ cancelledCount, failedCount, credentialFailedCount })

// 전략 단건 캐시를 구독한다 — 일시중지 성공이 캐시의 상태를 바꾸면 화면도 따라간다(StrategyDetailContent와 같다)
function Host({ broker }: { broker: string }) {
  const [away, setAway] = useState(false)
  const { data } = $api.useQuery('get', '/api/trading-cycles/{id}', { params: { path: { id: 'd1' } } })
  return (
    <>
      <button type="button" onClick={() => setAway((v) => !v)}>화면 이동</button>
      {data && !away && <DcaStrategyDetail accountId="a1" broker={broker} strategy={data} />}
    </>
  )
}

interface Options { broker?: string; resume?: ApiHandlers['PATCH /api/trading-cycles/{id}/resume'] }

async function pauseWith(execute: ApiHandlers['DELETE /api/trading-cycles/{id}/execute'], { broker = 'TOSS', resume }: Options = {}) {
  const api = mockApi({
    'GET /api/trading-cycles/{id}': initial,
    'GET /api/trading-cycles': { items: [] },
    'GET /api/accounts/{accountId}/trading-cycles': { items: [] },
    'GET /api/accounts/{accountId}/prices': { prices: [] },
    'PATCH /api/trading-cycles/{id}/pause': undefined,
    'PATCH /api/trading-cycles/{id}/resume': resume,
    'DELETE /api/trading-cycles/{id}/execute': execute,
  })
  renderApp(<Host broker={broker} />)
  await confirm('일시중지')
  return api
}

async function confirm(name: string) {
  fireEvent.click(await screen.findByRole('button', { name }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
}

const executeCalls = (requests: { method: string }[]) => requests.filter((r) => r.method === 'DELETE').length

describe('일시중지 뒤 남은 주문 안내', () => {
  beforeEach(() => vi.clearAllMocks())

  it('모두 취소됐으면 안내하지 않는다', async () => {
    const { requests } = await pauseWith(result(0))
    await waitFor(() => expect(executeCalls(requests)).toBe(1))
    expect(await screen.findByRole('button', { name: '재개' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('취소하지 못한 건수를 알리고, 다시 취소해 모두 취소되면 안내를 지우고 제목에 포커스를 둔다', async () => {
    const replies = [result(2), result(0, 0, 2)]
    const { requests } = await pauseWith(() => replies.shift()!)

    expect(await screen.findByRole('alert')).toHaveTextContent('취소하지 못한 주문이 2건 있습니다. 증권사 앱에서 확인해주세요.')
    const retry = screen.getByRole('button', { name: '다시 취소' })
    retry.focus()
    fireEvent.click(retry)

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    expect(executeCalls(requests)).toBe(2)
    expect(toast.success).toHaveBeenCalledWith('남은 주문을 모두 취소했습니다')
    expect(screen.getByRole('heading', { name: '전략 운영' })).toHaveFocus()
  })

  it('증권사 키 문제뿐이면 다시 취소 버튼 없이 이유를 알린다', async () => {
    await pauseWith(result(1, 1))
    expect(await screen.findByRole('alert')).toHaveTextContent('증권사 키가 만료·철회돼 취소하지 못한 주문이 1건 있습니다. 증권사 앱에서 확인해주세요.')
    expect(screen.queryByRole('button', { name: '다시 취소' })).not.toBeInTheDocument()
  })

  it('결과를 받지 못하면 성공으로 보지 않고 확인을 요청한다', async () => {
    await pauseWith(apiError(503))
    expect(await screen.findByRole('alert')).toHaveTextContent('주문이 모두 취소됐는지 확인하지 못했습니다. 증권사 앱에서 확인해주세요.')
    expect(screen.getByRole('button', { name: '다시 취소' })).toBeInTheDocument()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('모의계좌는 증권사 앱을 말하지 않는다', async () => {
    await pauseWith(result(1), { broker: 'MOCK' })
    expect(await screen.findByRole('alert')).toHaveTextContent('취소하지 못한 주문이 1건 있습니다. 잠시 후 다시 시도해주세요.')
  })

  it('결과를 확인하는 동안에는 재개를 막는다 — 재개한 전략의 새 주문까지 취소하지 않게', async () => {
    let finish = (_: ReturnType<typeof result>) => {}
    await pauseWith(() => new Promise((resolve) => { finish = resolve }))
    const toggle = await screen.findByRole('button', { name: '처리 중…' })
    expect(toggle).toHaveAttribute('aria-disabled', 'true')
    await waitFor(() => { finish(result(0)); expect(screen.getByRole('button', { name: '재개' })).toHaveAttribute('aria-disabled', 'false') })
  })

  it('확인 중에 화면을 나갔다 돌아와도 재개를 막는다', async () => {
    let finish = (_: ReturnType<typeof result>) => {}
    const { requests } = await pauseWith(() => new Promise((resolve) => { finish = resolve }))
    await waitFor(() => expect(executeCalls(requests)).toBe(1))
    fireEvent.click(screen.getByRole('button', { name: '화면 이동' }))
    fireEvent.click(screen.getByRole('button', { name: '화면 이동' }))
    expect(screen.getByRole('button', { name: '처리 중…' })).toHaveAttribute('aria-disabled', 'true')
    finish(result(0))
    expect(await screen.findByRole('button', { name: '재개' })).toBeInTheDocument()
  })

  it('재개 요청 중에는 다시 취소를 막는다', async () => {
    let finish = () => {}
    const { requests } = await pauseWith(result(1), { resume: () => new Promise((resolve) => { finish = () => resolve(undefined) }) })
    await screen.findByRole('alert')
    fireEvent.click(await screen.findByRole('button', { name: '재개' }))
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: '재개' }))
    await waitFor(() => expect(requests.some((r) => r.path.endsWith('/resume'))).toBe(true))
    const retry = screen.getByRole('button', { name: '다시 취소', hidden: true })
    expect(retry).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(retry)
    finish()
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    expect(executeCalls(requests)).toBe(1)
  })

  it('그사이 체결돼 취소할 주문이 없으면 모두 취소했다고 하지 않는다', async () => {
    const replies = [result(2), result(0, 0, 1)]
    await pauseWith(() => replies.shift()!)
    fireEvent.click(await screen.findByRole('button', { name: '다시 취소' }))
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('취소할 주문이 더 없습니다. 체결된 주문이 있을 수 있으니 확인하세요.'))
    expect(toast.success).not.toHaveBeenCalledWith('남은 주문을 모두 취소했습니다')
  })

  it('다시 취소한 뒤 증권사 키 문제만 남아 버튼이 사라지면 제목에 포커스를 둔다', async () => {
    const replies = [result(2, 1), result(1, 1, 1)]
    await pauseWith(() => replies.shift()!)
    const retry = await screen.findByRole('button', { name: '다시 취소' })
    retry.focus()
    fireEvent.click(retry)
    await waitFor(() => expect(screen.queryByRole('button', { name: /취소$|취소 중/ })).not.toBeInTheDocument())
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '전략 운영' })).toHaveFocus()
  })

  it('재개하면 안내를 지운다', async () => {
    await pauseWith(result(1))
    await screen.findByRole('alert')
    await confirm('재개')
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })
})
