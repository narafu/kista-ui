import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useUrlRange, useUrlState } from './use-url-state'

afterEach(() => window.history.replaceState(null, '', '/'))

describe('useUrlState', () => {
  it('다른 파라미터를 유지한 채 값을 바꾸고, null이면 지운다', () => {
    window.history.replaceState(null, '', '/?page=2&broker=TOSS')
    const { result } = renderHook(() => useUrlState('broker'))

    expect(result.current[0]).toBe('TOSS')
    act(() => result.current[1]('MERITZ'))
    expect(window.location.search).toBe('?page=2&broker=MERITZ')
    expect(result.current[0]).toBe('MERITZ')
    act(() => result.current[1](null))
    expect(window.location.search).toBe('?page=2')
  })

  it('마지막 파라미터를 지우면 경로만 남긴다', () => {
    window.history.replaceState(null, '', '/x?broker=TOSS')
    const { result } = renderHook(() => useUrlState('broker'))

    act(() => result.current[1](null))
    expect(window.location.search).toBe('')
    expect(window.location.pathname).toBe('/x')
  })

  it('parse로 값을 해석한다', () => {
    window.history.replaceState(null, '', '/?n=abc')
    const { result } = renderHook(() => useUrlState('n', (raw) => (raw ? raw.length : 0)))
    expect(result.current[0]).toBe(3)
  })

  it('두 키를 한 핸들러에서 연달아 써도 서로 덮어쓰지 않는다', () => {
    const { result } = renderHook(() => [useUrlState('a'), useUrlState('b')] as const)
    act(() => {
      result.current[0][1]('1')
      result.current[1][1]('2')
    })
    expect(window.location.search).toBe('?a=1&b=2')
  })
})

describe('useUrlRange', () => {
  it('기본 기간(7d)은 URL에 쓰지 않고, 알 수 없는 값은 기본으로 돌린다', () => {
    window.history.replaceState(null, '', '/?ordRange=bogus')
    const { result } = renderHook(() => useUrlRange('ord'))
    expect(result.current.rangeType).toBe('7d')

    act(() => result.current.setRangeType('30d'))
    expect(window.location.search).toBe('?ordRange=30d')
    act(() => result.current.setRangeType('7d'))
    expect(window.location.search).toBe('')
  })

  it('커스텀 날짜를 prefix 키로 읽고 쓴다', () => {
    const { result } = renderHook(() => useUrlRange('dca'))
    act(() => {
      result.current.setRangeType('custom')
      result.current.setCustomFrom('2026-01-01')
      result.current.setCustomTo('2026-01-31')
    })
    expect(window.location.search).toBe('?dcaRange=custom&dcaFrom=2026-01-01&dcaTo=2026-01-31')
    expect(result.current).toMatchObject({ rangeType: 'custom', customFrom: '2026-01-01', customTo: '2026-01-31' })
  })
})
