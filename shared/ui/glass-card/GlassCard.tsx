import { cn } from '@shared/lib/utils'
import type { ReactNode } from 'react'

interface Props {
  children: ReactNode
  className?: string
  maxWidth?: string
  /** 화면 좌우 상단 오버레이(로고·로그아웃 등) — justify-between 행으로 렌더 */
  topBar?: ReactNode
  /** 배경에 은은한 시세 그리드 텍스처 오버레이 (로그인 등 첫 진입 화면용) */
  texture?: boolean
}

export function GlassCard({ children, className, maxWidth = '440px', topBar, texture }: Props) {
  return (
    // topBar는 흐름 안의 행 — absolute로 띄우면 카드가 긴 화면(승인 대기)에서 390×750 기준 로고·로그아웃 줄이 카드 위에 겹친다.
    // 카드는 my-auto로 남은 높이 가운데에 둔다
    <div className={cn('relative flex min-h-dvh flex-col items-center p-4 brand-radial-bg', texture && 'brand-radial-texture')}>
      {topBar && (
        <div className="z-10 flex w-full items-center justify-between px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-4 sm:px-5">
          {topBar}
        </div>
      )}
      <div className={cn('glass-card my-auto w-full p-8 sm:p-10', className)} style={{ maxWidth }}>
        {children}
      </div>
    </div>
  )
}
