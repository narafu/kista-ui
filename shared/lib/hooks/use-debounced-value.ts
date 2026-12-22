'use client'

import { useEffect, useState } from 'react'

// value가 delayMs 동안 바뀌지 않으면 따라간다. 첫 값은 바로 돌려주고, delayMs가 0이면 기다리지 않고 바로 따라간다
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  // effect가 아니라 렌더 중에 맞춘다 — 이전 값으로 한 번 그리거나 조회하지 않게
  if (delayMs === 0 && !Object.is(debounced, value)) setDebounced(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])
  return debounced
}
