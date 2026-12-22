'use client'

import { useCallback, useSyncExternalStore } from 'react'

function useMatchMedia<T>(query: string, serverValue: T): boolean | T {
  // 구독 함수가 렌더마다 바뀌면 useSyncExternalStore가 매번 재구독한다 — query 단위로 고정
  const subscribe = useCallback((onChange: () => void) => {
    const mq = window.matchMedia(query)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [query])
  return useSyncExternalStore<boolean | T>(
    subscribe,
    () => window.matchMedia(query).matches,
    () => serverValue,
  )
}

/** CSS media query 일치 여부. 서버 스냅샷은 false — 클라이언트 첫 렌더 직후 실제 값으로 맞춰진다 */
export function useMediaQuery(query: string): boolean {
  return useMatchMedia(query, false)
}

/**
 * 폭을 아직 모르는 서버 렌더·첫 렌더는 undefined다. 배치가 통째로 다른 화면은 그동안 둘 다 그려 CSS로 고르고,
 * 값이 정해지면 하나만 남긴다 — false로 두면 PC의 첫 페인트에 모바일 배치가 비친다
 */
export function useMediaQueryOrUnknown(query: string): boolean | undefined {
  return useMatchMedia(query, undefined)
}
