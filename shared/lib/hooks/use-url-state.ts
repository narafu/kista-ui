'use client'

import { useReducer } from 'react'
import { useSearchParams } from 'next/navigation'
import { parseRangePreset, type RangePreset } from '@shared/lib/date-range'

// 새로고침·뒤로 가기·링크 공유에서 유지돼야 하는 목록 필터를 쿼리 파라미터 하나로 읽고 쓴다.
// router.replace는 동적 페이지의 서버 프리페치를 다시 돌리므로 history.replaceState로 바꾼다 — Next.js가 useSearchParams와 동기화한다.
// 쓰는 순간의 location에서 다시 만들어 한 핸들러에서 여러 키를 연달아 써도 서로 덮어쓰지 않는다. null·빈 문자열이면 파라미터를 지운다.
export function useUrlState<T = string | null>(
  key: string,
  parse: (raw: string | null) => T = (raw) => raw as T,
): [T, (value: string | null) => void] {
  const searchParams = useSearchParams()
  const [, rerender] = useReducer((n: number) => n + 1, 0)

  function setValue(value: string | null) {
    const next = new URLSearchParams(window.location.search)
    if (value) next.set(key, value)
    else next.delete(key)
    const qs = next.toString()
    window.history.replaceState(null, '', (qs ? `?${qs}` : window.location.pathname) + window.location.hash)
    rerender() // Next는 스스로 다시 그리지만 useSearchParams 대역은 URL을 구독하지 않는다 — 어느 쪽이든 새 값을 읽게 한다
  }

  return [parse(searchParams.get(key)), setValue]
}

const RANGE_DEFAULT: RangePreset = '7d'

/** 기간 프리셋 + 커스텀 날짜 필터 — 한 화면에 목록이 여럿이면 prefix로 키를 나눈다(`ordRange`·`ordFrom`·`ordTo`). */
export function useUrlRange(prefix: string) {
  const [rangeType, setRangeType] = useUrlState(`${prefix}Range`, (raw) => parseRangePreset(raw ?? undefined, RANGE_DEFAULT))
  const [customFrom, setCustomFrom] = useUrlState(`${prefix}From`, (raw) => raw ?? '')
  const [customTo, setCustomTo] = useUrlState(`${prefix}To`, (raw) => raw ?? '')
  return {
    rangeType,
    customFrom,
    customTo,
    setRangeType: (r: RangePreset) => setRangeType(r === RANGE_DEFAULT ? null : r),
    setCustomFrom,
    setCustomTo,
  }
}
