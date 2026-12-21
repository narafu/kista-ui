'use client'

import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import { selectAllOnFocus } from '@shared/ui/select-all-on-focus'
import { InputWithUnit } from '@shared/ui/InputUnitSuffix'
import { digitsOnly, formatAmountDisplay, fmtKrw } from '@shared/lib/format'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { BulkRegisterItem } from '@domains/finance/model/types'
import { isAmountMissing, type RowState } from './bulkRegisterPayload'

// 일괄 등록의 항목 한 줄 — 원본 정보, 금액 입력, 포함 스위치

export function BulkRegisterRow({ item, state, showAssetColumns, onChange }: {
  item: BulkRegisterItem
  state: RowState
  showAssetColumns: boolean
  onChange: (patch: Partial<RowState>) => void
}) {
  const { labelOf } = useMeta()
  // 같은 카테고리+메모 조합이 두 행 이상일 수 있어(예: 같은 가맹점 메모의 카드 결제 2건) 원본
  // 금액까지 이어 붙여 접근성 이름을 행마다 고유하게 만든다 — categoryName+memo만으로는 충돌한다.
  const rowLabel = `${item.categoryName}${item.memo ? ' ' + item.memo : ''} ${fmtKrw(item.amount)}`
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 border-t border-border first:border-t-0">
      {/* 카테고리명은 이미 그룹 헤더(대/중/소분류)가 표시하므로 행에서 반복하지 않는다. 자산은 계좌(계좌명·기관·소유자) /
          시장·자산군·운용전략 2줄로 고정하고 각 줄을 말줄임한다. 모바일은 카드 패딩 중첩 + 금액 입력·스위치를 빼면 글자 폭이
          거의 남지 않아 텍스트를 한 줄 전체(basis-full)로 올리고 금액·스위치는 다음 줄 오른쪽으로 내린다. */}
      {showAssetColumns ? (
        <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
          <p className="text-sm truncate">
            <span className="font-medium">{item.accountName ?? '계좌 미지정'}</span>
            {(item.accountInstitution || item.accountOwner) && (
              <span className="text-muted-foreground"> · {[item.accountInstitution, item.accountOwner].filter(Boolean).join(' · ')}</span>
            )}
          </p>
          <p className="text-xs text-muted-foreground truncate">
            {[labelOf('markets', item.market ?? ''), labelOf('assetClasses', item.assetClass ?? ''), item.strategy].filter(Boolean).join(' · ')}
          </p>
        </div>
      ) : (
        item.memo && (
          <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
            <p className="text-sm text-muted-foreground truncate">{item.memo}</p>
          </div>
        )
      )}
      <InputWithUnit unit="원" unitId={`${item.id}-unit`} className="ml-auto shrink-0">
        <Input
          inputMode="numeric"
          value={state.amount === null ? '' : formatAmountDisplay(String(state.amount))}
          // 칸을 비우면 null — 0원으로 보내지 않는다(확정은 폼이 막는다)
          onChange={(e) => {
            const digits = digitsOnly(e.target.value)
            onChange({ amount: digits === '' ? null : Number(digits) })
          }}
          onFocus={selectAllOnFocus}
          disabled={!state.included}
          // 원본과 다른 금액은 테두리로 표시한다(바꾼 줄을 한눈에 찾게)
          data-changed={state.amount !== item.amount || undefined}
          aria-invalid={isAmountMissing(state) || undefined}
          className="h-9 w-32 pr-8 text-right tabular-nums data-[changed]:border-brand-fg-soft"
          aria-label={`${rowLabel} 금액`}
          aria-describedby={`${item.id}-unit`}
        />
      </InputWithUnit>
      <Switch
        checked={state.included}
        onCheckedChange={(next) => onChange({ included: next })}
        aria-label={`${rowLabel} 포함`}
      />
    </div>
  )
}
