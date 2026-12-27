import { useState } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FormDialog } from './FormDialog'

function Harness({ onClose, onCloseFn }: { onClose: () => void; onCloseFn?: (close: () => void) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>열기</button>
      <FormDialog open={open} onClose={() => { onClose(); setOpen(false) }} title="투자금 추가" description="설명">
        {(close) => { onCloseFn?.(close); return <button type="button" onClick={close}>취소</button> }}
      </FormDialog>
    </>
  )
}

describe('FormDialog', () => {
  beforeEach(() => {
    window.history.replaceState(null, '')
    // jsdom의 history.back은 popstate를 보내지 않는다 — 브라우저처럼 다음 태스크에 보낸다
    vi.spyOn(window.history, 'back').mockImplementation(() => {
      setTimeout(() => window.dispatchEvent(new PopStateEvent('popstate', { state: null })))
    })
  })
  afterEach(() => vi.restoreAllMocks())

  it('열면 이력 한 칸을 쌓고 제목을 대화상자 이름으로 건다', async () => {
    const push = vi.spyOn(window.history, 'pushState')
    render(<Harness onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: '열기' }))
    expect(await screen.findByRole('dialog', { name: '투자금 추가' })).toBeInTheDocument()
    expect(push).toHaveBeenCalledTimes(1)
  })

  it('close는 history.back을 거쳐 popstate에서 닫는다', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: '열기' }))
    act(() => screen.getByRole('button', { name: '취소' }).click())
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(window.history.back).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('popstate 전에 닫기가 또 불려도 한 칸만 되돌아간다', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: '열기' }))
    const cancel = screen.getByRole('button', { name: '취소' })
    act(() => { cancel.click(); cancel.click() })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(window.history.back).toHaveBeenCalledTimes(1)
  })

  it('닫았다 다시 열어도 닫기가 동작한다', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    for (let i = 0; i < 2; i++) {
      fireEvent.click(screen.getByRole('button', { name: '열기' }))
      act(() => screen.getByRole('button', { name: '취소' }).click())
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    }
    expect(window.history.back).toHaveBeenCalledTimes(2)
  })

  it('ESC도 같은 경로(history.back)로 닫는다', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: '열기' }))
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(window.history.back).toHaveBeenCalledTimes(1)
  })

  it('브라우저 뒤로 가기(popstate)로 닫힌다', async () => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: '열기' }))
    await screen.findByRole('dialog')
    act(() => { window.dispatchEvent(new PopStateEvent('popstate', { state: null })) })
    expect(onClose).toHaveBeenCalled()
  })

  it('뒤로 가기로 닫힌 뒤 늦게 도착한 close는 화면을 떠나지 않는다', async () => {
    let lateClose = () => {}
    render(<Harness onClose={() => {}} onCloseFn={(c) => { lateClose = c }} />)
    fireEvent.click(screen.getByRole('button', { name: '열기' }))
    await screen.findByRole('dialog')
    act(() => { window.dispatchEvent(new PopStateEvent('popstate', { state: null })) })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    act(() => lateClose())
    expect(window.history.back).not.toHaveBeenCalled()
  })

  it('닫기 시작한 뒤의 제출은 막고, 닫히는 도중 다시 열면 새 폼으로 시작해 제출된다', async () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())
    function FormHarness() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>열기</button>
          <FormDialog open={open} onClose={() => setOpen(false)} title="등록">
            {(close) => (
              <form onSubmit={onSubmit}>
                <input aria-label="금액" defaultValue="" />
                <button type="button" onClick={close}>성공</button>
                <button type="submit">등록</button>
              </form>
            )}
          </FormDialog>
        </>
      )
    }
    render(<FormHarness />)
    const openButton = screen.getByRole('button', { name: '열기' })
    fireEvent.click(openButton)
    fireEvent.change(screen.getByLabelText('금액'), { target: { value: '100' } })
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    expect(onSubmit).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: '성공' }))
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    expect(onSubmit).toHaveBeenCalledTimes(1)

    // popstate로 닫히자마자(닫힘 애니메이션 중) 다시 연다
    act(() => { window.dispatchEvent(new PopStateEvent('popstate', { state: null })) })
    fireEvent.click(openButton)
    expect(screen.getByLabelText('금액')).toHaveValue('')
    fireEvent.click(screen.getByRole('button', { name: '등록' }))
    expect(onSubmit).toHaveBeenCalledTimes(2)
  })

  it('이전 회차의 close는 다시 연 다이얼로그를 닫지 않는다', async () => {
    let firstClose = () => {}
    let captured = false
    render(<Harness onClose={() => {}} onCloseFn={(c) => { if (!captured) { firstClose = c; captured = true } }} />)
    fireEvent.click(screen.getByRole('button', { name: '열기' }))
    act(() => screen.getByRole('button', { name: '취소' }).click())
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: '열기' }))
    await screen.findByRole('dialog')
    act(() => firstClose())
    expect(window.history.back).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
