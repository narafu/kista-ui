import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { StrategySuggestionManager } from './StrategySuggestionManager'

type Me = { strategySuggestions: string[] }
const me = (): Me => ({ strategySuggestions: ['VR', 'INFINITE'] })

function setup() {
  return mockApi({
    'GET /api/auth/me': me() as never,
    'PUT /api/settings/strategy-suggestions': undefined as never,
  })
}

describe('StrategySuggestionManager', () => {
  it('유저 정보 로딩 중에는 섹션 제목을 두고 로딩 상태를 표시한다', () => {
    setup()
    renderApp(<StrategySuggestionManager />)
    expect(screen.getByRole('heading', { name: '운용전략' })).toBeInTheDocument()
    expect(screen.getByText('불러오는 중…')).toBeInTheDocument()
  })

  it('새 운용전략을 추가하면 목록만 저장하고 추가 칸을 닫는다', async () => {
    const { requests } = setup()
    const user = userEvent.setup()
    renderApp(<StrategySuggestionManager />)

    const open = await screen.findByRole('button', { name: '운용전략 추가' })
    await user.click(open)
    await user.type(screen.getByLabelText('운용전략 이름'), 'DCA-PLUS{Enter}')

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('운용전략을 추가했습니다'))
    expect(requests.find((r) => r.method === 'PUT')).toMatchObject({ path: '/api/settings/strategy-suggestions', body: { suggestions: ['VR', 'INFINITE', 'DCA-PLUS'] } })
    await waitFor(() => expect(screen.queryByLabelText('운용전략 이름')).not.toBeInTheDocument())
    expect(open).toHaveFocus()
  })

  it('저장이 실패하면 입력한 값을 남겨 둔다', async () => {
    mockApi({ 'GET /api/auth/me': me() as never, 'PUT /api/settings/strategy-suggestions': apiError(400, { detail: '저장할 수 없습니다' }) })
    const user = userEvent.setup()
    renderApp(<StrategySuggestionManager />)

    await user.click(await screen.findByRole('button', { name: '운용전략 추가' }))
    await user.type(screen.getByLabelText('운용전략 이름'), 'DCA{Enter}')

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('저장할 수 없습니다'))
    expect(screen.getByLabelText('운용전략 이름')).toHaveValue('DCA')
  })

  it('삭제는 확인 없이 저장하고, 실행 취소는 그 뒤에 바뀐 목록의 원래 자리에 값만 되돌린다', async () => {
    let suggestions = ['VR', 'INFINITE', 'DCA']
    const { requests } = mockApi({
      'GET /api/auth/me': () => ({ strategySuggestions: suggestions }) as never,
      'PUT /api/settings/strategy-suggestions': ((req: { body: { suggestions: string[] } }) => { suggestions = req.body.suggestions }) as never,
    })
    const puts = () => requests.filter((r) => r.method === 'PUT').map((r) => (r.body as { suggestions: string[] }).suggestions)
    const user = userEvent.setup()
    renderApp(<StrategySuggestionManager />)

    await user.click(await screen.findByLabelText('VR 삭제'))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('운용전략을 삭제했습니다', expect.anything()))
    const undoVr = vi.mocked(toast.success).mock.calls.at(-1)?.[1]?.action as unknown as { onClick: () => void }
    await waitFor(() => expect(screen.getByLabelText('DCA 삭제')).not.toHaveAttribute('aria-disabled', 'true'))
    await user.click(screen.getByLabelText('DCA 삭제'))
    await waitFor(() => expect(screen.queryByLabelText('DCA 삭제')).not.toBeInTheDocument())
    expect(puts()).toEqual([['INFINITE', 'DCA'], ['INFINITE']])

    undoVr.onClick()
    await waitFor(() => expect(puts().at(-1)).toEqual(['VR', 'INFINITE']))
  })

  it('두 삭제를 잇달아 되돌려도 둘 다 살아난다', async () => {
    let suggestions = ['VR', 'INFINITE', 'DCA']
    mockApi({
      'GET /api/auth/me': () => ({ strategySuggestions: suggestions }) as never,
      'PUT /api/settings/strategy-suggestions': ((req: { body: { suggestions: string[] } }) => { suggestions = req.body.suggestions }) as never,
    })
    const user = userEvent.setup()
    renderApp(<StrategySuggestionManager />)

    const undos: Array<() => void> = []
    for (const name of ['VR', 'INFINITE']) {
      vi.mocked(toast.success).mockClear()
      await waitFor(() => expect(screen.getByLabelText(`${name} 삭제`)).not.toHaveAttribute('aria-disabled', 'true'))
      await user.click(screen.getByLabelText(`${name} 삭제`))
      await waitFor(() => expect(toast.success).toHaveBeenCalled())
      undos.push((vi.mocked(toast.success).mock.calls[0][1]?.action as unknown as { onClick: () => void }).onClick)
    }
    expect(suggestions).toEqual(['DCA'])

    undos.forEach((undo) => undo())
    await waitFor(() => expect([...suggestions].sort()).toEqual(['DCA', 'INFINITE', 'VR']))
  })

  it('삭제 뒤 재조회가 실패해도 실행 취소가 실제로 저장한다', async () => {
    let calls = 0
    const { requests } = mockApi({
      'GET /api/auth/me': (() => (calls++ === 0 ? me() : apiError(500, { detail: '오류' }))) as never,
      'PUT /api/settings/strategy-suggestions': undefined as never,
    })
    const user = userEvent.setup()
    renderApp(<StrategySuggestionManager />)

    await user.click(await screen.findByLabelText('VR 삭제'))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('운용전략을 삭제했습니다', expect.anything()))
    const undo = vi.mocked(toast.success).mock.calls.at(-1)?.[1]?.action as unknown as { onClick: () => void }
    undo.onClick()

    await waitFor(() => expect(requests.filter((r) => r.method === 'PUT').map((r) => r.body)).toEqual([{ suggestions: ['INFINITE'] }, { suggestions: ['VR', 'INFINITE'] }]))
  })

  it('화면을 나갔다 와도 앞 화면의 실행 취소는 진행 중인 추가가 끝난 뒤의 목록에 적용된다', async () => {
    let suggestions = ['VR', 'INFINITE']
    let finishAdd = () => {}
    mockApi({
      'GET /api/auth/me': () => ({ strategySuggestions: suggestions }) as never,
      'PUT /api/settings/strategy-suggestions': (async (req: { body: { suggestions: string[] } }) => {
        if (req.body.suggestions.includes('DCA')) await new Promise<void>((resolve) => { finishAdd = resolve })
        suggestions = req.body.suggestions
      }) as never,
    })
    const user = userEvent.setup()
    const { unmount, queryClient } = renderApp(<StrategySuggestionManager />)
    vi.mocked(toast.success).mockClear()
    await user.click(await screen.findByLabelText('VR 삭제'))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('운용전략을 삭제했습니다', expect.anything()))
    const undo = vi.mocked(toast.success).mock.calls[0][1]?.action as unknown as { onClick: () => void }
    unmount()

    renderApp(<StrategySuggestionManager />, { queryClient })
    await user.click(await screen.findByRole('button', { name: '운용전략 추가' }))
    await user.type(screen.getByLabelText('운용전략 이름'), 'DCA{Enter}')
    await waitFor(() => expect(screen.getByRole('button', { name: '추가' })).toBeDisabled())
    undo.onClick()
    // 줄을 서지 않은 실행 취소라면 이 사이에 나간다
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(suggestions).toEqual(['INFINITE'])

    finishAdd()
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('운용전략을 추가했습니다'))
    // 되돌린 목록에도 DCA가 들어 있어 대역이 한 번 더 붙잡는다
    await waitFor(() => { finishAdd(); expect(suggestions).toEqual(['VR', 'INFINITE', 'DCA']) })
  })

  it('앞 화면의 실행 취소가 저장되는 동안 다시 연 화면의 추가·삭제도 잠근다', async () => {
    let suggestions = ['VR', 'INFINITE']
    let finishUndo = () => {}
    mockApi({
      'GET /api/auth/me': () => ({ strategySuggestions: suggestions }) as never,
      'PUT /api/settings/strategy-suggestions': (async (req: { body: { suggestions: string[] } }) => {
        if (req.body.suggestions.includes('VR')) await new Promise<void>((resolve) => { finishUndo = resolve })
        suggestions = req.body.suggestions
      }) as never,
    })
    const user = userEvent.setup()
    const { unmount, queryClient } = renderApp(<StrategySuggestionManager />)
    vi.mocked(toast.success).mockClear()
    await user.click(await screen.findByLabelText('VR 삭제'))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('운용전략을 삭제했습니다', expect.anything()))
    const undo = vi.mocked(toast.success).mock.calls[0][1]?.action as unknown as { onClick: () => void }
    unmount()

    renderApp(<StrategySuggestionManager />, { queryClient })
    await user.click(await screen.findByRole('button', { name: '운용전략 추가' }))
    undo.onClick()
    await waitFor(() => expect(screen.getByLabelText('INFINITE 삭제')).toHaveAttribute('aria-disabled', 'true'))
    expect(screen.getByRole('button', { name: '추가' })).toBeDisabled()

    finishUndo()
    await waitFor(() => expect(screen.getByLabelText('VR 삭제')).not.toHaveAttribute('aria-disabled', 'true'))
  })

  it('추가를 저장하는 동안 머리 버튼을 눌러도 칸을 닫지 않아, 거절되면 입력한 값이 남는다', async () => {
    let reject = () => {}
    mockApi({
      'GET /api/auth/me': me() as never,
      'PUT /api/settings/strategy-suggestions': (async () => {
        await new Promise<void>((resolve) => { reject = resolve })
        return apiError(400, { detail: '저장할 수 없습니다' })
      }) as never,
    })
    const user = userEvent.setup()
    renderApp(<StrategySuggestionManager />)
    const toggle = await screen.findByRole('button', { name: '운용전략 추가' })
    await user.click(toggle)
    await user.type(screen.getByLabelText('운용전략 이름'), 'DCA{Enter}')
    await waitFor(() => expect(screen.getByRole('button', { name: '추가' })).toBeDisabled())

    await user.click(toggle)
    expect(screen.getByLabelText('운용전략 이름')).toHaveValue('DCA')
    expect(toggle).toHaveAttribute('aria-disabled', 'true')
    // 잠긴 버튼은 눌러도 포커스를 가져가지 않는다 — 거절되면 바로 고친다
    expect(screen.getByLabelText('운용전략 이름')).toHaveFocus()

    reject()
    await waitFor(() => expect(toggle).not.toHaveAttribute('aria-disabled', 'true'))
    expect(screen.getByLabelText('운용전략 이름')).toHaveValue('DCA')
    await user.click(toggle)
    expect(screen.queryByLabelText('운용전략 이름')).not.toBeInTheDocument()
  })

  it('삭제를 저장하는 동안에도 머리 버튼으로 추가 칸을 열 수 있다', async () => {
    let finishDelete = () => {}
    mockApi({
      'GET /api/auth/me': me() as never,
      'PUT /api/settings/strategy-suggestions': (async () => { await new Promise<void>((resolve) => { finishDelete = resolve }) }) as never,
    })
    const user = userEvent.setup()
    renderApp(<StrategySuggestionManager />)
    await user.click(await screen.findByLabelText('VR 삭제'))
    await waitFor(() => expect(screen.getByLabelText('INFINITE 삭제')).toHaveAttribute('aria-disabled', 'true'))

    await user.click(screen.getByRole('button', { name: '운용전략 추가' }))
    expect(screen.getByLabelText('운용전략 이름')).toHaveFocus()

    finishDelete()
    await waitFor(() => expect(screen.getByLabelText('INFINITE 삭제')).not.toHaveAttribute('aria-disabled', 'true'))
    expect(screen.getByLabelText('운용전략 이름')).toBeInTheDocument()
  })

  describe('추가 칸을 닫을 때의 포커스', () => {
    async function submitHeldAdd() {
      let finish = () => {}
      mockApi({
        'GET /api/auth/me': me() as never,
        'PUT /api/settings/strategy-suggestions': (async () => { await new Promise<void>((resolve) => { finish = resolve }) }) as never,
      })
      const user = userEvent.setup()
      renderApp(<><StrategySuggestionManager /><input aria-label="다른 칸" /></>)
      const toggle = await screen.findByRole('button', { name: '운용전략 추가' })
      await user.click(toggle)
      await user.type(screen.getByLabelText('운용전략 이름'), 'DCA{Enter}')
      await waitFor(() => expect(screen.getByRole('button', { name: '추가' })).toBeDisabled())
      return { user, toggle, finish: () => finish() }
    }
    const closed = () => waitFor(() => expect(screen.queryByLabelText('운용전략 이름')).not.toBeInTheDocument())

    it('저장하는 사이 다른 칸으로 옮겼으면 빼앗지 않는다', async () => {
      const { user, finish } = await submitHeldAdd()
      await user.click(screen.getByLabelText('다른 칸'))
      finish()
      await closed()
      expect(screen.getByLabelText('다른 칸')).toHaveFocus()
    })

    it('저장하는 사이 빈 곳을 눌러 포커스가 없으면 머리 버튼으로 돌린다', async () => {
      const { user, toggle, finish } = await submitHeldAdd()
      await user.click(document.body)
      expect(document.body).toHaveFocus()
      finish()
      await closed()
      expect(toggle).toHaveFocus()
    })

    it.each([
      ['Esc', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
      ['취소', (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: '취소' }))],
    ])('%s로 닫으면 머리 버튼으로 돌린다', async (_name, close) => {
      setup()
      const user = userEvent.setup()
      renderApp(<StrategySuggestionManager />)
      const toggle = await screen.findByRole('button', { name: '운용전략 추가' })
      await user.click(toggle)
      await close(user)
      await closed()
      expect(toggle).toHaveFocus()
    })
  })
})
