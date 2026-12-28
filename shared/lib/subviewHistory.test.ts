import { StrictMode } from 'react'
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useSubviewHistory } from './subviewHistory'

const KEY = '__kistaSubview' // 이력 state에 남는 형식(새로고침 뒤에도 남는다)

const isSubviewEntry = () => (window.history.state as Record<string, unknown> | null)?.[KEY] != null

afterEach(() => {
  window.history.replaceState(null, '')
  vi.restoreAllMocks()
})

describe('subviewHistory', () => {
  it('진입하면 기존 state 키를 보존하며 표식을 남기고, 다시 열면 새 표식을 쓴다', () => {
    window.history.replaceState({ __NA: true }, '')
    expect(isSubviewEntry()).toBe(false)
    const { rerender } = renderHook(({ open }) => useSubviewHistory(open, () => {}), { initialProps: { open: true } })
    expect(window.history.state).toEqual({ __NA: true, [KEY]: expect.any(String) })
    const id = (window.history.state as Record<string, unknown>)[KEY]
    rerender({ open: false })
    rerender({ open: true })
    expect((window.history.state as Record<string, unknown>)[KEY]).not.toBe(id)
  })

  it('open이 true가 되면 한 칸 쌓고, leave → 표식 없는 popstate에서 onPop 1회', () => {
    const push = vi.spyOn(window.history, 'pushState')
    vi.spyOn(window.history, 'back').mockImplementation(() => window.dispatchEvent(new PopStateEvent('popstate', { state: null })))
    const onPop = vi.fn()
    const { result, rerender } = renderHook(({ open }) => useSubviewHistory(open, onPop), { initialProps: { open: false } })
    expect(push).not.toHaveBeenCalled()
    rerender({ open: true })
    expect(push).toHaveBeenCalledTimes(1)
    act(() => result.current.leave())
    expect(onPop).toHaveBeenCalledTimes(1)
  })

  it('StrictMode 이펙트 재실행에도 한 칸만 쌓는다', () => {
    const push = vi.spyOn(window.history, 'pushState')
    renderHook(() => useSubviewHistory(true, () => {}), { wrapper: StrictMode })
    expect(push).toHaveBeenCalledTimes(1)
    expect(isSubviewEntry()).toBe(true) // 재실행 cleanup이 지운 표식을 되살렸다
  })

  it('아래 칸에 이전 진입의 표식이 남아 있어도 leave하면 onPop', () => {
    window.history.replaceState({ [KEY]: 'stale' }, '')
    vi.spyOn(window.history, 'back').mockImplementation(() => window.dispatchEvent(new PopStateEvent('popstate', { state: { [KEY]: 'stale' } })))
    const onPop = vi.fn()
    const { result } = renderHook(() => useSubviewHistory(true, onPop))
    act(() => result.current.leave())
    expect(onPop).toHaveBeenCalledTimes(1)
  })

  it('popstate 없이 언마운트되면 현재 칸의 이번 표식만 지우고 다른 키는 남긴다', () => {
    window.history.replaceState({ __NA: true, tree: 't' }, '')
    const { unmount } = renderHook(() => useSubviewHistory(true, () => {}))
    expect(isSubviewEntry()).toBe(true)
    unmount()
    expect(isSubviewEntry()).toBe(false)
    expect(window.history.state).toEqual({ __NA: true, tree: 't' })
  })

  it('현재 칸이 이번 진입이 아니면(이미 뒤로 감) 닫힐 때 replaceState하지 않는다', () => {
    const { rerender, unmount } = renderHook(({ open }) => useSubviewHistory(open, () => {}), { initialProps: { open: true } })
    window.history.replaceState({ [KEY]: 'other' }, '') // 다른 칸으로 이동한 상태를 흉내낸다
    const replace = vi.spyOn(window.history, 'replaceState')
    rerender({ open: false })
    unmount()
    expect(replace).not.toHaveBeenCalled()
  })

  it('이번 진입 표식 state로 온 popstate는 무시하고, 닫힌 뒤엔 듣지 않는다', () => {
    const onPop = vi.fn()
    const { rerender } = renderHook(({ open }) => useSubviewHistory(open, onPop), { initialProps: { open: true } })
    window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }))
    expect(onPop).not.toHaveBeenCalled()
    rerender({ open: false })
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
    expect(onPop).not.toHaveBeenCalled()
  })

  it('onPop이 false를 돌려주면 하위 뷰에 남는다 — 새로 쌓지 않고 원래 칸으로 되돌아가며 다음 뒤로가기도 듣는다', () => {
    const push = vi.spyOn(window.history, 'pushState')
    const onPop = vi.fn(() => false)
    renderHook(() => useSubviewHistory(true, onPop))
    const entry = window.history.state
    const forward = vi.spyOn(window.history, 'forward').mockImplementation(() => { window.dispatchEvent(new PopStateEvent('popstate', { state: entry })) })
    for (const times of [1, 2]) {
      act(() => { window.dispatchEvent(new PopStateEvent('popstate', { state: null })) })
      expect(onPop).toHaveBeenCalledTimes(times)
      expect(forward).toHaveBeenCalledTimes(times)
    }
    expect(push).toHaveBeenCalledTimes(1)
  })

  it('다른 주소로 떠난 이동이면 onPop이 false여도 되돌아가지 않는다', () => {
    const origin = window.location.href
    const forward = vi.spyOn(window.history, 'forward').mockImplementation(() => {})
    renderHook(() => useSubviewHistory(true, () => false))
    window.history.replaceState(null, '', '/accounts/a')
    act(() => { window.dispatchEvent(new PopStateEvent('popstate', { state: null })) })
    expect(forward).not.toHaveBeenCalled()
    window.history.replaceState(null, '', origin)
  })
})
