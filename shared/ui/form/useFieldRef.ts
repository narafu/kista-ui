'use client'

import type { Ref } from 'react'
import { useController, type Control, type FieldValues, type Path } from 'react-hook-form'

// useController가 이름을 마운트로 등록하고, 돌려주는 ref가 서버 오류 포커스(setFocus)를 받는다
export function useFieldRef<T extends FieldValues>(control: Control<T>, name: Path<T>): Ref<HTMLInputElement> {
  return useController({ control, name }).field.ref
}
