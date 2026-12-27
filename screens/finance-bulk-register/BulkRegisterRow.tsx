'use client'

import { Switch } from '@/components/ui/switch'
import { Badge } from '@shared/ui/Badge'
import { cn } from '@shared/lib/utils'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { KrwAmountField } from '@domains/finance/ui/KrwAmountField'
import type { BulkRegisterItem } from '@domains/finance/model/types'
import { bulkRowLabel, isAmountMissing, isOwnershipChanged, type RowState } from './bulkRegisterPayload'
import { OwnershipChip } from './OwnershipChip'

// 일괄 등록의 항목 한 줄 — 원본 정보, 등록할 소유(개인·그룹), 금액 입력, 포함 스위치. 확정 결과 이 줄이 실패했으면 사유를 줄 아래에 보인다

export function BulkRegisterRow({ item, state, saved, unconfirmed, showAssetColumns, showOwnership, failureReason, onChange }: {
  item: BulkRegisterItem
  state: RowState
  // 이 월 조합으로 이미 저장된 줄 — 다시 등록하지 못하게 잠근다
  saved: boolean
  // 응답을 받지 못해 저장됐는지 모르는 줄
  unconfirmed: boolean
  showAssetColumns: boolean
  showOwnership: boolean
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
            글자 폭이 거의 남지 않아 텍스트를 한 줄 전체(basis-full)로 올리고 소유 칩·금액·스위치는 다음 줄로 내린다. */}
        {(showAssetColumns || item.memo || saved || unconfirmed) && (
          // 소유 칩이 자리를 더 쓰므로 그때는 더 넓어야 한 줄에 둔다 — 좁으면 계좌명이 거의 잘린다
          <div className={cn('flex min-w-0 basis-full items-center gap-2', showOwnership ? '@md:basis-0 @md:flex-1' : '@sm:basis-0 @sm:flex-1')}>
            <div className="min-w-0 flex-1">
              {showAssetColumns && (
                <>
                  <p className="text-sm truncate">
                    <span className="font-medium">{item.accountName ?? '계좌 미지정'}</span>
                    {(item.accountInstitution || item.accountOwner) && (
                      <span className="text-muted-foreground"> · {[item.accountInstitution, item.accountOwner].filter(Boolean).join(' · ')}</span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {[labelOf('markets', item.market ?? ''), labelOf('assetClasses', item.assetClass ?? ''), item.strategy].filter(Boolean).join(' · ')}
                  </p>
                </>
              )}
              {item.memo && <p className={cn('text-muted-foreground truncate', showAssetColumns ? 'text-xs' : 'text-sm')}>{item.memo}</p>}
            </div>
            {saved && <Badge tone="ok">등록됨</Badge>}
            {unconfirmed && <Badge tone="warn">저장 확인 필요</Badge>}
            {/* 저장된 줄은 바꿀 수 없으니 어디에 등록됐는지만 보인다 */}
            {showOwnership && saved && <Badge>{state.shared ? '그룹' : '개인'}</Badge>}
          </div>
        )}
        {/* 칩·금액·스위치는 한 줄에 두고 좁으면 금액 칸을 줄인다. 수십억 원이 잘릴 만큼 좁으면(작은 폰, 깊은 분류) 칩만 윗줄로 올린다 */}
        <div className={cn('ml-auto flex min-w-0 basis-full flex-wrap items-center gap-x-3 gap-y-1', showOwnership ? '@md:basis-auto' : '@sm:basis-auto')}>
          {showOwnership && !saved && (
            <OwnershipChip
              rowLabel={rowLabel}
              shared={state.shared}
              changed={isOwnershipChanged(item, state)}
              onChange={(shared) => onChange({ shared })}
            />
          )}
          <div className="ml-auto flex min-w-0 max-w-55 grow basis-49 items-center gap-3 lg:basis-44">
            <KrwAmountField
              size="compact"
              value={state.amount === null ? '' : String(state.amount)}
              // 칸을 비우면 null — 0원으로 보내지 않는다(확정은 폼이 막는다)
              onValueChange={(digits) => onChange({ amount: digits === '' ? null : Number(digits) })}
              unitId={`${item.id}-unit`}
              wrapperClassName="ml-auto min-w-0"
              disabled={!state.included}
              // 원본과 다른 금액은 테두리로 표시한다(바꾼 줄을 한눈에 찾게)
              data-changed={state.amount !== item.amount || undefined}
              aria-invalid={isAmountMissing(state) || undefined}
              aria-describedby={failureReason ? failureId : undefined}
              // 입력 상한(999,999,999,999)이 모바일 글자 크기(16px)에서도 잘리지 않는 폭. 칩과 나란한 좁은 줄에서는 이보다 줄어든다
              className="w-44 max-w-full data-[changed]:border-brand-fg-soft"
              aria-label={`${rowLabel} 금액`}
            />
            <Switch
              checked={state.included}
              disabled={saved}
              onCheckedChange={(next) => onChange({ included: next })}
              aria-label={`${rowLabel} 포함`}
            />
          </div>
        </div>
        {failureReason && (
          <p id={failureId} className="basis-full text-xs text-status-error">등록 실패 · {failureReason}</p>
        )}
      </div>
    </div>
  )
}
