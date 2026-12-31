import { cn } from '@shared/lib/utils'
import type { ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import { InfoPopover } from '@shared/ui/InfoPopover'

/**
 * 큰 금액(원화 9~10자리 등)을 담는 KPI 값 — 자릿수가 맞게 tabular-nums.
 * 모바일 2열 카드에 "123,456,789원"(text-base 약 117px)이 한 줄로 들어가도록 text-base로 시작한다. 섹션 카드 안에 든 칸은 360px 화면에서
 * 값 폭이 107px뿐이라 380px 미만에서는 글자(text-sm)와 카드 좌우 여백(KpiCard px-3)을 한 단계씩 줄인다.
 * 그래도 넘치면 카드 밖으로 나가지 않게 [overflow-wrap:anywhere]로 줄을 바꾼다(break-keep은 단어 단위만 지킨다).
 * 4열 격자는 xl부터 쓰므로(본문 폭이 넓어진 뒤) 글자도 2xl에서 한 단계만 키운다.
 * lg:text-xl은 중복이 아니다 — KpiCard 기본값 lg:text-3xl을 덮는다. 빼면 1280px 4열 카드(값 폭 182px)에서 8자리 금액부터 끊긴다
 */
export const KPI_AMOUNT_VALUE_CLASS = 'break-keep text-base max-[379px]:text-sm tabular-nums [overflow-wrap:anywhere] sm:text-xl lg:text-xl 2xl:text-2xl'

/**
 * 상세 화면 KPI 타일 값(보유 수량·금액·백테스트 요약 등) — 금액보다 짧은 값이 많아 text-lg에서 시작해 lg부터 2xl로 키운다.
 * 모바일 2열 값 칸은 360px 화면에서 약 100~124px라 "$123,456.78"(text-lg 약 120px)부터 넘친다 — 넘치면 숫자 중간에서라도 줄을 바꾼다.
 * 10자리 원화가 들어가는 칸은 모바일 글자를 text-base로 덮어 쓴다(AccountSummaryCard)
 */
export const KPI_TILE_VALUE_CLASS = 'text-lg sm:text-xl lg:text-2xl tabular-nums break-keep [overflow-wrap:anywhere]'

interface Props {
  label: string
  value?: ReactNode
  sub?: ReactNode
  /** 정의·산식 같은 긴 설명 — 보조 줄 대신 라벨 옆 (i) 버튼 안에 둔다(숫자보다 긴 정의문이 카드를 덮지 않게) */
  hint?: ReactNode
  className?: string
  valueClassName?: string
  skeleton?: boolean
}

export function KpiCard({ label, value, sub, hint, className, valueClassName, skeleton = false }: Props) {
  return (
    <div
      className={cn(
        'rounded-xl p-4 max-[379px]:px-3 sm:p-5 flex flex-col gap-1 bg-card border border-border shadow-card',
        className,
      )}
    >
      <div className="flex items-center gap-1">
        {/* 라벨은 숫자보다 작게 — 모바일에서 라벨이 값과 같은 크기면 핵심 숫자가 눈에 들어오지 않는다.
            대소문자는 라벨 문자열 그대로 보인다(uppercase를 걸지 않는다).
            색은 muted — 붉은 라벨 바로 아래 손익 빨강 값이 오면(라이트 1.09:1) 둘이 한 덩어리로 보인다 */}
        <span className="min-w-0 text-sm font-medium text-muted-foreground">
          {label}
        </span>
        {hint && <InfoPopover label={label}>{hint}</InfoPopover>}
      </div>
      <div
        className={cn('text-2xl lg:text-3xl font-bold leading-tight text-foreground', valueClassName)}
      >
        {skeleton ? (
          <Skeleton className="h-7 w-20" />
        ) : value}
      </div>
      {sub && (
        <div className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
          {sub}
        </div>
      )}
    </div>
  )
}
