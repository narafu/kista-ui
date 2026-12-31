import { describe, it } from 'vitest'
import { z } from 'zod'
import type { MutationLike } from './useAppForm'
import { useAppForm } from './useAppForm'

// 타입만 본다 — tsc(typecheck)가 @ts-expect-error 자리에 오류가 없으면 실패한다. 함수는 부르지 않는다
const schema = z.object({ name: z.string() })
const mutationOf = <T>(): MutationLike<T> => ({ mutate: () => {}, isPending: false })

export function useTypeCases() {
  // toPayload가 없으면 mutation이 폼 값을 그대로 받아야 한다
  useAppForm({ schema, defaultValues: { name: '' }, mutation: mutationOf<{ name: string }>() })
  // @ts-expect-error 폼 값에 없는 필드가 필요한 mutation은 toPayload 없이 받지 않는다
  useAppForm({ schema, defaultValues: { name: '' }, mutation: mutationOf<{ name: string; id: string }>() })
  useAppForm({ schema, defaultValues: { name: '' }, mutation: mutationOf<{ body: { name: string; id: string } }>(), toPayload: (v) => ({ body: { ...v, id: '1' } }) })
  // @ts-expect-error toPayload 결과가 필드를 빠뜨리면 받지 않는다
  useAppForm({ schema, defaultValues: { name: '' }, mutation: mutationOf<{ body: { name: string; id: string } }>(), toPayload: (v) => ({ body: v }) })
}

describe('useAppForm 타입', () => {
  it('타입 사례는 typecheck가 본다', () => {})
})
