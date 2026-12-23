'use client'

import { useContext, useState, useTransition } from 'react'
import { QueryClientContext } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { cn } from '@shared/lib/utils'
import { Surface } from '@shared/ui/Surface'
import { apiErrorCode, apiInlineMsg, apiMsg, isServerRestarting, SERVER_RESTART_MESSAGE } from '@shared/api/errors'

type Frame = 'card' | 'inset' | 'none'

interface Props {
  message?: string
  /** Server Component에서 직접 조회한 데이터가 실패한 경우 — 재시도를 router.refresh()로 서버 트리를 다시 그린다 */
  serverRetry?: boolean
  /** 두르는 틀 — `card`는 자체 카드, `inset`은 이미 카드 안이라 세로 여백만, `none`은 자리 높이를 부르는 쪽이 정할 때 */
  frame?: Frame
  /** 이 구역의 조회 오류. 502·503이면 `message` 대신 서버 재시작 안내(엔진 재시작이면 서버 detail)를, 증권사 장애(503 BROKER_UNAVAILABLE)·조회 실패(502 BROKER_CALL_FAILED)면 서버 detail을 보인다 */
  error?: unknown
}

/**
 * 섹션 단위 에러 폴백 — 풀페이지형 `@screens/error`의 `ErrorDisplay`는 h1·배지·내비 버튼을
 * 포함해 카드 하나짜리 섹션 대체용으로는 과하다. 주변 카드와 동일한 카드 토큰만 사용하는 경량 버전.
 *
 * "다시 시도"는 화면에 마운트된(active) 쿼리 중 실패 상태인 것만 다시 조회한다 — 실패 원인 쿼리가
 * 부모 훅·props 여러 단계 위에 있어도 호출부가 refetch를 넘길 필요가 없다(retry=0 기본값이라 자동 재시도 없음).
 * QueryClientProvider 밖(단위 테스트 등)에서는 버튼을 숨긴다.
 */
export function SectionError({ message: fallbackMessage = '통계를 불러오지 못했습니다.', serverRetry = false, frame = 'card', error }: Props) {
  const restarting = isServerRestarting(error)
  const code = apiErrorCode(error)
  const message = restarting
    ? code === 'ENGINE_RESTARTING' ? apiInlineMsg(error, SERVER_RESTART_MESSAGE) : SERVER_RESTART_MESSAGE
    : code === 'BROKER_UNAVAILABLE' || code === 'BROKER_CALL_FAILED' ? apiMsg(error, fallbackMessage) : fallbackMessage
  if (serverRetry) return <ServerSectionError message={message} frame={frame} restarting={restarting} />
  return <QuerySectionError message={message} frame={frame} restarting={restarting} />
}

type CardProps = { message: string; frame: Frame; restarting: boolean }

// 재시작 안내는 곧 풀리는 상태라 실패 색을 쓰지 않는다
function ErrorCard({ message, frame, restarting, children }: CardProps & { children?: React.ReactNode }) {
  const body = (
    <>
      <p className={restarting ? 'text-sm text-muted-foreground' : 'text-sm text-status-error'}>{message}</p>
      {children}
    </>
  )
  if (frame === 'card') return <Surface size="flush" className="p-10 text-center">{body}</Surface>
  return <div className={cn('text-center', frame === 'inset' && 'py-10')}>{body}</div>
}

function RetryButton({ pending, onClick }: { pending: boolean; onClick: () => void }) {
  return (
    <Button variant="outline" size="sm" className="mt-3" aria-disabled={pending} onClick={onClick}>
      다시 시도
    </Button>
  )
}

function ServerSectionError(props: CardProps) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  return (
    <ErrorCard {...props}>
      <RetryButton pending={pending} onClick={() => { if (!pending) startTransition(() => router.refresh()) }} />
    </ErrorCard>
  )
}

function QuerySectionError(props: CardProps) {
  const queryClient = useContext(QueryClientContext)
  const [retrying, setRetrying] = useState(false)

  function handleRetry() {
    if (!queryClient || retrying) return
    setRetrying(true)
    void queryClient
      .refetchQueries({ type: 'active', predicate: (q) => q.state.status === 'error' })
      .finally(() => setRetrying(false))
  }

  return (
    <ErrorCard {...props}>
      {queryClient && <RetryButton pending={retrying} onClick={handleRetry} />}
    </ErrorCard>
  )
}
