'use client'

import { Switch } from '@/components/ui/switch'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { KrwAmountField } from '@domains/finance/ui/KrwAmountField'
import type { BulkRegisterItem } from '@domains/finance/model/types'
import { bulkRowLabel, isAmountMissing, type RowState } from './bulkRegisterPayload'

// 일괄 등록의 항목 한 줄 — 원본 정보, 금액 입력, 포함 스위치. 확정 결과 이 줄이 실패했으면 사유를 줄 아래에 보인다

export function BulkRegisterRow({ item, state, showAssetColumns, failureReason, onChange }: {
  item: BulkRegisterItem
  state: RowState
  showAssetColumns: boolean
  // 확정 결과 이 줄이 실패했을 때의 사유 문구
  failureReason?: string
  onChange: (patch: Partial<RowState>) => void
}) {
  const { labelOf } = useMeta()
  const rowLabel = bulkRowLabel(item)
  const failureId = `${item.id}-failure`
  return (
    <div className="@container border-t border-border py-3 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {/* 카테고리명은 이미 그룹 헤더(대/중/소분류)가 표시하므로 행에서 반복하지 않는다. 자산은 계좌(계좌명·기관·소유자) /
            시장·자산군·운용전략 / 메모(있을 때만)로 줄을 나누고 각 줄을 말줄임한다 — 계좌 없는 기록끼리는 메모로만 구분된다. 행이 좁으면(모바일, 1024px 2열) 금액 입력·스위치를 뺀
            글자 폭이 거의 남지 않아 텍스트를 한 줄 전체(basis-full)로 올리고 금액·스위치는 다음 줄 오른쪽으로 내린다. */}
        {showAssetColumns ? (
          <div className="min-w-0 basis-full @sm:basis-0 @sm:flex-1">
            <p className="text-sm truncate">
              <span className="font-medium">{item.accountName ?? '계좌 미지정'}</span>
              {(item.accountInstitution || item.accountOwner) && (
                <span className="text-muted-foreground"> · {[item.accountInstitution, item.accountOwner].filter(Boolean).join(' · ')}</span>
              )}
            </p>
            <p className="text-xs text-muted-foreground truncate">
              {[labelOf('markets', item.market ?? ''), labelOf('assetClasses', item.assetClass ?? ''), item.strategy].filter(Boolean).join(' · ')}
            </p>
            {item.memo && <p className="text-xs text-muted-foreground truncate">{item.memo}</p>}
          </div>
        ) : (
          item.memo && (
            <div className="min-w-0 basis-full @sm:basis-0 @sm:flex-1">
              <p className="text-sm text-muted-foreground truncate">{item.memo}</p>
            </div>
          )
        )}
        <KrwAmountField
          size="compact"
          value={state.amount === null ? '' : String(state.amount)}
          // 칸을 비우면 null — 0원으로 보내지 않는다(확정은 폼이 막는다)
          onValueChange={(digits) => onChange({ amount: digits === '' ? null : Number(digits) })}
          unitId={`${item.id}-unit`}
          wrapperClassName="ml-auto shrink-0"
          disabled={!state.included}
          // 원본과 다른 금액은 테두리로 표시한다(바꾼 줄을 한눈에 찾게)
          data-changed={state.amount !== item.amount || undefined}
          aria-invalid={isAmountMissing(state) || undefined}
          aria-describedby={failureReason ? failureId : undefined}
          // 입력 상한(999,999,999,999)이 모바일 글자 크기(16px)에서도 잘리지 않는 폭
          className="w-44 data-[changed]:border-brand-fg-soft"
          aria-label={`${rowLabel} 금액`}
        />
        <Switch
          checked={state.included}
          onCheckedChange={(next) => onChange({ included: next })}
          aria-label={`${rowLabel} 포함`}
        />
        {failureReason && (
          <p id={failureId} className="basis-full text-xs text-status-error">등록 실패 · {failureReason}</p>
        )}
      </div>
    </div>
  )
}
