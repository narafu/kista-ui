'use client'

import { useSyncExternalStore } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { fmtTime } from '@shared/lib/format/date'
import { useReportClientError } from '@shared/lib/error-report/useReportClientError'
import { cn } from '@shared/lib/utils'
import { useReloadOnChunkError } from '@shared/lib/hooks/use-reload-on-chunk-error'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'

type ErrCfg = { label: string; title: string; desc: string; toneClass: string; dotClass: string }
// 호출부(app/**/error.tsx, not-found.tsx) 4곳이 실제로 전달하는 코드는 404·500뿐이다.
type ErrorCode = 404 | 500

// 색은 상태 토큰으로 — 손익색(pos 빨강·neg 파랑)을 오류에 쓰면 "수익·손실"로 읽힌다
const NOT_FOUND: ErrCfg = {
  label: '페이지 없음',
  title: '페이지를 찾을 수 없습니다',
  desc: '주소가 바뀌었거나 없는 페이지입니다. 대시보드에서 다시 찾아보세요.',
  toneClass: 'bg-info-bg text-info',
  dotClass: 'bg-info',
}

// 서버 컴포넌트에서 난 오류는 Next가 digest를 붙여 넘긴다 — digest가 없으면 브라우저에서 화면을 그리다 난 오류다
const SERVER_ERROR: ErrCfg = {
  label: '서버 오류',
  title: '서버에서 화면을 만들지 못했습니다',
  desc: '잠시 후 다시 시도해주세요. 계속되면 관리자에게 알리세요.',
  toneClass: 'bg-status-error-bg text-status-error',
  dotClass: 'bg-status-error',
}

const RENDER_ERROR: ErrCfg = {
  label: '화면 오류',
  title: '화면을 표시하지 못했습니다',
  desc: '화면을 그리는 중에 오류가 났습니다. 다시 시도하거나 이전 페이지로 돌아가세요.',
  toneClass: 'bg-warn-bg text-warn',
  dotClass: 'bg-warn',
}

function configFor(code: ErrorCode, error?: Error & { digest?: string }): ErrCfg {
  if (code === 404) return NOT_FOUND
  return error?.digest ? SERVER_ERROR : RENDER_ERROR
}

interface ErrorDisplayProps {
  code: ErrorCode
  error?: Error & { digest?: string }
  // error.tsx의 unstable_retry — reset()은 에러 상태만 지워 RSC를 다시 받지 않아 네트워크 실패(iOS "Load failed")로 난 오류는 복구되지 않는다
  retry?: () => void
  standalone: boolean
}

export function ErrorDisplay({ code, error, retry, standalone }: ErrorDisplayProps) {
  const router = useRouter()
  const pathname = usePathname()
  const cfg = configFor(code, error)
  const timeStr = useSyncExternalStore(
    () => () => {},
    () => fmtTime(new Date()),
    () => '',
  )
  // 서버의 404 렌더는 pathname이 `/_not-found`다 — 첫 렌더는 높이만 잡는 빈칸으로 맞추고 hydration 뒤에 실제 주소를 그린다
  const pathLabel = useSyncExternalStore(
    () => () => {},
    () => pathname ?? '/',
    () => '\u00a0',
  )

  useReportClientError(error, pathname)
  useReloadOnChunkError(error)

  const content = (
    <div className="text-center max-w-[440px] w-full min-w-0 px-6">
      {/* 에러 코드 */}
      <div className="error-code-num">{code}</div>

      {/* 에러 상태 + 감지 시각 */}
      <div className={cn('error-status-line', cfg.toneClass)}>
        <span className={cn('error-pulse-dot', cfg.dotClass)} />
        <span>{cfg.label}</span>
        {timeStr && (
          <>
            <span className="error-status-line-sep" />
            <span className="error-status-line-time">{timeStr}</span>
          </>
        )}
      </div>

      <h1 className="text-xl font-bold tracking-[-0.02em] text-foreground mb-2">
        {cfg.title}
      </h1>
      <p className="text-sm text-muted-foreground leading-[1.65] mb-8">
        {cfg.desc}
      </p>

      {/* 액션 버튼 */}
      <div className="flex gap-2 justify-center flex-wrap mb-9">
        <Link
          href="/dashboard"
          className={cn(buttonVariants({ size: 'form' }), 'px-6')}
        >
          대시보드
        </Link>
        <Button type="button" variant="outline" size="form" className="px-6" onClick={() => router.back()}>
          이전 페이지
        </Button>
        {retry && (
          <Button type="button" variant="outline" size="form" className="px-6" onClick={retry}>
            다시 시도
          </Button>
        )}
      </div>

      {/* 하단 경로 정보 */}
      <div className="error-path-trace">
        {pathLabel}
      </div>
    </div>
  )

  if (!standalone) {
    return (
      <div className="flex items-center justify-center min-h-[62vh] py-10">
        {content}
      </div>
    )
  }

  return (
    // 레이아웃 밖(루트 오류·404)에서 그려지므로 스스로 main 랜드마크가 된다
    <main className="error-page-bg min-h-screen grid place-items-center relative overflow-hidden">
      <div className="absolute top-6 left-8 flex items-center gap-2">
        <Image src="/logo.png" alt="" width={22} height={22} className="size-[22px] rounded-[5px]" />
        <span
          className="text-sm font-extrabold text-rose-700 tracking-[2px]"
        >
          KISTA
        </span>
      </div>
      {content}
    </main>
  )
}
