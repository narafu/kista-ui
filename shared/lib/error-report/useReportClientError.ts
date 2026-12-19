'use client'

import { useEffect } from 'react'
import { reportClientError } from './client'
import { toClientErrorInput } from './toClientErrorInput'

// 오류 경계(ErrorDisplay) 공용 — 렌더링 오류를 감지하면 1회 리포트 전송
export function useReportClientError(error: (Error & { digest?: string }) | undefined, pathname: string | null) {
  useEffect(() => {
    if (!error) return
    reportClientError(toClientErrorInput(error, { pathname: pathname ?? '' }))
  }, [error, pathname])
}
