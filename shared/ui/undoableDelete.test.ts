import { describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { deleteWithUndo } from './undoableDelete'

type ToastOptions = { action: { label: string; onClick: () => void } }

function lastActionOf(): ToastOptions['action'] {
  const calls = vi.mocked(toast.success).mock.calls
  return (calls.at(-1)![1] as ToastOptions).action
}

describe('deleteWithUndo', () => {
  const variables = { params: { path: { id: 't1' } } }

  it('삭제 성공 토스트의 실행 취소가 같은 variables로 복구를 한 번 부르고 되돌림을 알린다', async () => {
    vi.mocked(toast.success).mockClear()
    const remove = { mutateAsync: vi.fn(async () => undefined) }
    const restore = { mutateAsync: vi.fn(async () => undefined) }

    deleteWithUndo(remove, restore, variables, '거래내역을 삭제했습니다')

    expect(remove.mutateAsync).toHaveBeenCalledWith(variables)
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(toast.success).toHaveBeenCalledWith('거래내역을 삭제했습니다', expect.objectContaining({ action: expect.objectContaining({ label: '실행 취소' }) }))
    expect(restore.mutateAsync).not.toHaveBeenCalled()

    lastActionOf().onClick()
    expect(restore.mutateAsync).toHaveBeenCalledTimes(1)
    expect(restore.mutateAsync).toHaveBeenCalledWith(variables)
    await vi.waitFor(() => expect(toast.success).toHaveBeenLastCalledWith('삭제를 되돌렸습니다'))
  })

  it('복구가 거절되면 되돌림을 알리지 않는다(거절 토스트는 전역 MutationCache)', async () => {
    vi.mocked(toast.success).mockClear()
    const remove = { mutateAsync: vi.fn(async () => undefined) }
    const restore = { mutateAsync: vi.fn(async () => { throw new Error('409') }) }

    deleteWithUndo(remove, restore, variables, '거래내역을 삭제했습니다')
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled())
    lastActionOf().onClick()

    await vi.waitFor(() => expect(restore.mutateAsync).toHaveBeenCalled())
    await Promise.resolve()
    expect(toast.success).toHaveBeenCalledTimes(1)
  })

  it('삭제가 실패하면 토스트를 띄우지 않는다', async () => {
    vi.mocked(toast.success).mockClear()
    const remove = { mutateAsync: vi.fn(async () => { throw new Error('403') }) }
    deleteWithUndo(remove, { mutateAsync: vi.fn() }, variables, 'x')
    await new Promise((r) => setTimeout(r, 0))
    expect(toast.success).not.toHaveBeenCalled()
  })
})
