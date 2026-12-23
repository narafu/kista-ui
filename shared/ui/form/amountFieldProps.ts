import type { FieldPath, FieldValues } from 'react-hook-form'
import type { FormFieldProps } from './FormField'

// FormField 칸을 AmountInput에 잇는 묶음 — id·ref·onBlur·값과 FormField가 만든 aria-describedby(힌트·오류) 전체를 넘긴다.
// 칸 값은 숫자(또는 비움 null)여야 한다. 값을 바꿔 넣어야 하면(정수 반올림 등) 펼친 뒤 onChange만 덮는다
export function amountFieldProps<TValues extends FieldValues, TName extends FieldPath<TValues>>(f: FormFieldProps<TValues, TName>) {
  return {
    id: f.id,
    ref: f.ref,
    onBlur: f.onBlur,
    value: (f.value ?? null) as number | null,
    onChange: f.onChange as (value: number | null) => void,
    describedBy: f['aria-describedby'],
    invalid: f['aria-invalid'] || undefined,
  }
}
