'use client'

import { useEffect, useRef, useState, useCallback, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { cn } from '@shared/lib/utils'
import { Spinner } from '@shared/ui/Spinner'

const THRESHOLD = 70
const MAX_PULL = 110

export function PullToRefresh() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [pullDistance, setPullDistance] = useState(0)
  const [isRefreshing, startTransition] = useTransition()
  const startYRef = useRef(0)
  const isPullingRef = useRef(false)
  const pullDistanceRef = useRef(0)

  const handleTouchStart = useCallback((e: TouchEvent) => {
    const target = e.target as Element | null
    // 오버레이 안 터치는 PTR 대상에서 제외 — touchmove를 막아 그 안의 스크롤이 멈춘다.
    // 선택 목록·확인창·다이얼로그는 Base UI가 포털 컨테이너에 다는 속성으로 한꺼번에 가린다
    if (target?.closest('[data-base-ui-portal], [data-slot="drawer-content"], [data-slot="dialog-content"]')) return
    // (main) 모바일은 main[data-scroll-root]가 스크롤 컨테이너라 window.scrollY는 항상 0이다 — admin은 문서 스크롤
    if (window.scrollY > 0 || (document.querySelector('[data-scroll-root]')?.scrollTop ?? 0) > 0) return
    startYRef.current = e.touches[0].clientY
    isPullingRef.current = true
  }, [])

  const handleTouchMove = useCallback((e: TouchEvent) => {
    if (!isPullingRef.current) return
    const delta = e.touches[0].clientY - startYRef.current
    if (delta <= 0) {
      isPullingRef.current = false
      pullDistanceRef.current = 0
      setPullDistance(0)
      return
    }
    const clamped = Math.min(delta * 0.5, MAX_PULL)
    pullDistanceRef.current = clamped
    setPullDistance(clamped)
    e.preventDefault()
  }, [])

  const handleTouchEnd = useCallback(() => {
    if (!isPullingRef.current) return
    isPullingRef.current = false
    const dist = pullDistanceRef.current
    pullDistanceRef.current = 0
    setPullDistance(0)
    if (dist >= THRESHOLD) {
      // 서버 렌더 갱신 + 클라이언트 전용 쿼리까지 전체 재동기화, 완료 시점까지 스피너 유지
      startTransition(async () => {
        router.refresh()
        await queryClient.invalidateQueries()
      })
    }
  }, [router, queryClient])

  useEffect(() => {
    document.addEventListener('touchstart', handleTouchStart, { passive: true })
    document.addEventListener('touchmove', handleTouchMove, { passive: false })
    document.addEventListener('touchend', handleTouchEnd, { passive: true })
    return () => {
      document.removeEventListener('touchstart', handleTouchStart)
      document.removeEventListener('touchmove', handleTouchMove)
      document.removeEventListener('touchend', handleTouchEnd)
    }
  }, [handleTouchStart, handleTouchMove, handleTouchEnd])

  const progress = Math.min(pullDistance / THRESHOLD, 1)
  const triggered = pullDistance >= THRESHOLD
  const visible = pullDistance > 4 || isRefreshing

  return (
    <div
      className="fixed top-0 inset-x-0 z-40 flex justify-center pointer-events-none lg:hidden"
      style={{ paddingTop: isRefreshing ? 14 : Math.max(pullDistance - 20, 0) }}
    >
      {visible && (
        <div
          className={cn(
            'size-9 rounded-full bg-card border shadow-md flex items-center justify-center transition-colors',
            triggered ? 'border-brand-fg-soft text-brand-fg-soft' : 'border-border text-muted-foreground',
          )}
        >
          {isRefreshing ? (
            <Spinner size={16} />
          ) : (
            <RefreshCw
              className="size-4"
              style={{ transform: `rotate(${progress * 270}deg)` }}
            />
          )}
        </div>
      )}
    </div>
  )
}
