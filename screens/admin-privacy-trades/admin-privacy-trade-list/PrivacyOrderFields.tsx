import { useMemo } from 'react'
import { useWatch, type Control, type FieldPath, type FieldValues } from 'react-hook-form'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FormField } from '@shared/ui/form/FormField'
import { orderRequiresQuantity } from '@domains/admin/privacy/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { PRIVACY_ORDER_DIRECTIONS, PRIVACY_ORDER_TYPES } from '@domains/admin/privacy/model/options'

type OrderField = 'direction' | 'orderType' | 'price' | 'quantity'

interface Props<T extends FieldValues> {
  // 주문 행 값(direction·orderType·price·quantity)을 가진 폼의 control
  control: Control<T, unknown, unknown>
  // 주문 칸의 폼 안 이름 — 주문 추가는 그대로(f => f), 기준 등록은 행 앞머리를 붙인다(f => `orders.${i}.${f}`).
  // 폼 타입에 없는 이름이면 컴파일 때 막힌다
  name: (field: OrderField) => FieldPath<T>
  // 수정은 가격·수량만 편집한다
  showKind?: boolean
  // 등록 다이얼로그의 주문 행 — 2열 그리드 안에 낱개 필드로 놓인다
  compact?: boolean
  disabled?: boolean
}

// 주문 입력 필드 묶음 — 추가 다이얼로그와 기준 등록의 주문 행이 공유한다
export function PrivacyOrderFields<T extends FieldValues>({ control, name, showKind = true, compact, disabled }: Props<T>) {
  const { directionItems, orderTypeItems } = usePrivacyOrderSelectItems()
  const direction = useWatch({ control, name: name('direction') })
  const quantityRequired = orderRequiresQuantity(direction)
  const cls = compact ? 'space-y-1' : 'space-y-2'
  const label = (text: string) => (compact ? <span className="text-xs">{text}</span> : text)
  const size = compact ? 'compact' : 'form'

  const kind = (
    <>
      <FormField control={control} name={name('direction')} id={name('direction')} label={label('방향')} className={cls}>
        {(f) => (
          <Select items={directionItems} value={f.value} onValueChange={(v) => { if (v) f.onChange(v) }}>
            <SelectTrigger id={f.id} size={size} className={compact ? 'w-full' : undefined} disabled={disabled}><SelectValue /></SelectTrigger>
            <SelectContent>
              {directionItems.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </FormField>
      <FormField control={control} name={name('orderType')} id={name('orderType')} label={label('유형')} className={cls}>
        {(f) => (
          <Select items={orderTypeItems} value={f.value} onValueChange={(v) => { if (v) f.onChange(v) }}>
            <SelectTrigger id={f.id} size={size} className={compact ? 'w-full' : undefined} disabled={disabled}><SelectValue /></SelectTrigger>
            <SelectContent>
              {orderTypeItems.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </FormField>
    </>
  )

  return (
    <>
      {showKind && (compact ? kind : <div className="grid grid-cols-2 gap-3">{kind}</div>)}
      <FormField control={control} name={name('price')} id={name('price')} label={label('가격')} required className={cls}>
        {(f) => <Input {...f} type="number" step="0.01" min="0.01" disabled={disabled} size={size} />}
      </FormField>
      <FormField control={control} name={name('quantity')} id={name('quantity')} label={label(quantityRequired ? '수량' : '수량 (비우면 잔량 전부 매도)')} required={quantityRequired} className={cls}>
        {(f) => <Input {...f} type="number" step="1" min="1" disabled={disabled} size={size} />}
      </FormField>
    </>
  )
}

// 등록·추가 다이얼로그가 공유하는 Select 항목 (value + 표시 라벨)
function usePrivacyOrderSelectItems() {
  const { labelOf } = useMeta()
  return useMemo(() => ({
    directionItems: PRIVACY_ORDER_DIRECTIONS.map((value) => ({ value, label: labelOf('orderDirections', value) })),
    orderTypeItems: PRIVACY_ORDER_TYPES.map((value) => ({ value, label: labelOf('orderTypes', value) })),
  }), [labelOf])
}
