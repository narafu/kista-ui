import type { ReactNode } from 'react'
import Link from 'next/link'
import { cn } from '@shared/lib/utils'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Spinner } from './Spinner'
import { FormServerError, type WithServerError } from './form/FormServerError'

interface Props {
  // 취소를 onClick 콜백(다이얼로그 닫기 등)으로 처리하면 onCancel, 다른 페이지로 이동(Link)해야
  // 하면 cancelHref를 준다 — 둘 다 없으면 취소 버튼 없이 제출 버튼만 렌더한다.
  onCancel?: () => void
  cancelHref?: string
  // 하위 화면에서 상위로 돌아가는 버튼이면 '이전' — 동작은 취소와 같다
  cancelLabel?: string
  // useAppForm 폼은 form만 넘긴다(진행 상태와 이름이 맞지 않는 서버 필드 오류를 거기서 읽는다). 제출 상태가 없는 하위 화면은 생략하면 진행 중이 아니다
  form?: { isPending: boolean } & WithServerError
  // 잠금: 지금 무엇을 입력해도 제출할 수 없는 서버 상태(월 마감 등)일 때만 준다. 빈 값·형식 오류로는
  // 잠그지 않는다 — 제출하면 zod가 필드에 오류를 붙인다
  locked?: boolean
  label: string
  pendingLabel?: string
  // 버튼 줄 아래 줄에 놓이는 보조 제출(예: "등록하고 하나 더", basis-full로 줄을 바꾼다) — sticky일 때 함께 붙어 있어야 해서 여기로 받는다
  extra?: ReactNode
  // 긴 폼은 버튼 줄을 스크롤 영역 아래에 붙인다(sticky). 값은 폼이 놓인 바탕 — 뒤로 지나가는 내용을 같은 색으로 가린다
  sticky?: StickySurface
  className?: string
}

type StickySurface = 'page' | 'card' | 'dialog'

const STICKY_CLASS: Record<StickySurface, string> = {
  page: 'bg-background/95',
  card: 'bg-card/95',
  // 모바일 전체 화면 시트는 스크롤 영역이 홈 표시줄까지 내려가므로 그만큼 띄운다
  dialog: 'bg-popover/95 pb-[max(0.75rem,env(safe-area-inset-bottom))]',
}

// 폼 맨 끝에 놓이는 취소(outline) + 제출(spinner) 버튼 행 — fixed로 띄우지 않고 콘텐츠 흐름 안에 둔다.
// sticky를 주면 폼이 화면보다 길 때만 스크롤 영역 아래에 붙고, 짧은 폼에서는 제자리에 그대로 있다.
export function FormActions({ onCancel, cancelHref, cancelLabel = '취소', form, locked = false, label, pendingLabel = `${label} 중…`, extra, sticky, className }: Props) {
  const isPending = form?.isPending ?? false
  const cancelClassName = cn(buttonVariants({ variant: 'outline', size: 'form' }), 'flex-1')
  return (
    <>
    <FormServerError form={form} />
    <div data-sticky-actions={sticky ? '' : undefined} className={cn('flex gap-3', extra && 'flex-wrap', sticky && ['sticky bottom-0 z-10 py-3 backdrop-blur', STICKY_CLASS[sticky]], className)}>
      {cancelHref ? (
        <Link href={cancelHref} className={cancelClassName}>{cancelLabel}</Link>
      ) : onCancel ? (
        <button type="button" onClick={onCancel} disabled={isPending} className={cancelClassName}>
          {cancelLabel}
        </button>
      ) : null}
      <Button type="submit" size="form" className="flex-1" disabled={isPending || locked}>
        {isPending ? (
          <>
            <Spinner size={14} />
            {pendingLabel}
          </>
        ) : label}
      </Button>
      {extra}
    </div>
    </>
  )
}
