'use client'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { ControlSize } from '@/components/ui/control-size'
import type { FinanceCategory } from '@domains/finance/model/types'

export const ALL_FILTER_VALUE = 'ALL'

interface Props {
  // getCascadeLevels(categoryTree, path) 결과를 그대로 넘긴다
  levels: FinanceCategory[][]
  path: string[]
  onPathChange: (path: string[]) => void
  // true(기본값)면 모든 레벨에 "전체"(필터 해제) 옵션을 둔다 — 목록 필터 용도.
  // false면 "전체" 없이 선택이 필수다 — 예산/자산 등록 폼처럼 카테고리 지정이 필수인 곳에서 쓴다.
  allowClear?: boolean
  levelAriaLabel?: (levelIndex: number) => string
  // 폼 칸이면 form(기본), 목록 필터면 compact
  size?: ControlSize
  className?: string
  disabled?: boolean
  // 최상단(levelIndex===0) SelectTrigger에만 부여 — 등록 폼의 <Label htmlFor> 연결용.
  id?: string
  // FormField가 넘기는 ref·aria — 최상단 SelectTrigger에만 붙여 오류 포커스와 오류 문구 연결이 닿게 한다
  triggerRef?: React.Ref<HTMLButtonElement>
  'aria-invalid'?: boolean
  'aria-describedby'?: string
  'aria-required'?: boolean
}

/**
 * 임의 depth 계단식 카테고리 Select — 거래내역/예산/자산 기록 필터, 예산·거래내역·자산 등록
 * 폼(카테고리 필수 선택)이 동일한 getCascadeLevels 기반 UI를 재사용한다.
 */
export function CascadingCategorySelect({ levels, path, onPathChange, allowClear = true, levelAriaLabel, size, className, disabled, id, triggerRef, 'aria-invalid': ariaInvalid, 'aria-describedby': ariaDescribedBy, 'aria-required': ariaRequired }: Props) {
  return (
    <>
      {levels.map((level, levelIndex) => {
        // 필터가 모두 "전체"로만 보이면 무엇을 거르는 칸인지 알 수 없어 대상 이름을 붙인다
        const allLabel = levelIndex === 0 ? '카테고리 전체' : '하위 전체'
        const items = allowClear
          ? [{ value: ALL_FILTER_VALUE, label: allLabel }, ...level.map((c) => ({ value: c.id, label: c.name }))]
          : level.map((c) => ({ value: c.id, label: c.name }))
        const value = allowClear ? (path[levelIndex] ?? ALL_FILTER_VALUE) : (path[levelIndex] || null)
        return (
          <Select
            key={levelIndex}
            items={items}
            value={value}
            onValueChange={(next) => {
              if (!next) return
              if (next === ALL_FILTER_VALUE) {
                onPathChange(levelIndex === 0 ? [] : path.slice(0, levelIndex))
              } else {
                onPathChange([...path.slice(0, levelIndex), next])
              }
            }}
          >
            <SelectTrigger
              id={levelIndex === 0 ? id : undefined}
              ref={levelIndex === 0 ? triggerRef : undefined}
              aria-invalid={levelIndex === 0 ? ariaInvalid : undefined}
              aria-describedby={levelIndex === 0 ? ariaDescribedBy : undefined}
              aria-required={levelIndex === 0 ? ariaRequired : undefined}
              aria-label={levelAriaLabel?.(levelIndex) ?? (levelIndex === 0 ? '카테고리' : `하위 카테고리 ${levelIndex}`)}
              size={size}
              className={className}
              disabled={disabled}
            >
              <SelectValue placeholder={!allowClear ? (levelIndex === 0 ? '카테고리 선택' : '하위 카테고리 선택') : undefined} />
            </SelectTrigger>
            <SelectContent>
              {allowClear && <SelectItem value={ALL_FILTER_VALUE}>{allLabel}</SelectItem>}
              {level.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )
      })}
    </>
  )
}
