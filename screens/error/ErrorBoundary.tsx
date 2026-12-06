'use client'

import { ErrorDisplay } from './ErrorDisplay'

export type ErrorBoundaryProps = {
  error: Error & { digest?: string }
  reset: () => void
  // Next 16.2 실험 prop — 이름이 바뀌거나 빠지면 reset으로 폴백해 재시도 버튼이 사라지지 않게 한다
  unstable_retry?: () => void
}

/** 루트 error.tsx·global-error.tsx용 전체 화면 오류 경계 */
export function PageErrorBoundary({ error, reset, unstable_retry }: ErrorBoundaryProps) {
  return <ErrorDisplay code={500} error={error} retry={unstable_retry ?? reset} standalone />
}

/** 레이아웃 안 세그먼트 error.tsx용 오류 경계 (shared/ui/SectionError와 별개) */
export function SegmentErrorBoundary({ error, reset, unstable_retry }: ErrorBoundaryProps) {
  return <ErrorDisplay code={500} error={error} retry={unstable_retry ?? reset} standalone={false} />
}
