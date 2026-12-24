'use client'

import { useEffect, useRef } from 'react'

// 접힌 <details> 안 칸에 새 오류가 붙으면 펼친다 — 서버 400이 그 칸에 붙인 오류로 포커스(useAppForm setFocus)가 보이는 칸으로 가게 한다.
// 이미 있던 오류의 칸을 고치는 입력이나 사용자가 닫는 것은 막지 않는다. errorKeys는 오류가 있는 칸 이름들
export function useOpenOnNewError(errorKeys: readonly string[]) {
  const detailsRef = useRef<HTMLDetailsElement>(null)
  const joined = errorKeys.join()
  const seenKeys = useRef(new Set<string>())
  useEffect(() => {
    const current = joined ? joined.split(',') : []
    if (current.some((key) => !seenKeys.current.has(key)) && detailsRef.current) detailsRef.current.open = true
    seenKeys.current = new Set(current)
  }, [joined])
  return detailsRef
}
