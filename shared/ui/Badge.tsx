import type { HTMLAttributes } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@shared/lib/utils'

const badgeVariants = cva(
  'inline-flex shrink-0 items-center rounded-full font-semibold whitespace-nowrap',
  {
    variants: {
      tone: {
        neutral: 'bg-muted text-foreground',
        warn: 'bg-warn-bg text-warn',
        info: 'bg-info-bg text-info',
        ok: 'bg-status-ok-bg text-status-ok',
        error: 'bg-status-error-bg text-status-error',
        brand: 'border border-rose-200 bg-rose-50 text-brand-fg-soft',
        admin: 'bg-admin-bg text-admin-fg',
        // 색은 className으로 주입 — 도메인 배지 클래스(seedBadgeClass 등) 조합용
        none: '',
      },
      size: {
        sm: 'px-2 h-[20px] text-xs',
        md: 'px-2.5 h-[24px] text-xs',
        lg: 'px-3 h-[28px] text-xs lg:text-sm',
      },
      // 사용자·서버가 정한 긴 값(별칭·카테고리명·오류 코드)은 줄바꿈 안 되는 배지가 화면 밖으로 밀어낸다 — 부모 폭 안에 가둔다
      overflow: {
        /** 한 줄 말줄임 — 전체 값은 title로 본다 */
        truncate: 'max-w-full',
        /** 원본 그대로 보여야 하는 코드값(관리자 로그) — 어디서든 줄을 바꾼다 */
        wrap: 'h-auto max-w-full py-0.5 whitespace-normal [overflow-wrap:anywhere]',
      },
    },
    defaultVariants: { tone: 'neutral', size: 'sm' },
  },
)

type Props = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>

/** 상태·유형 표시 공용 배지. 색 변형은 tone, 크기는 size, 긴 값 처리는 overflow로 지정한다. */
export function Badge({ tone, size, overflow, className, children, title, ...props }: Props) {
  const classes = cn(badgeVariants({ tone, size, overflow }), className)
  if (overflow !== 'truncate') return <span className={classes} title={title} {...props}>{children}</span>
  // 말줄임은 flex 컨테이너 자신에겐 걸리지 않아 안쪽 span에서 자른다
  return (
    <span className={classes} title={title ?? (typeof children === 'string' ? children : undefined)} {...props}>
      <span className="truncate">{children}</span>
    </span>
  )
}
