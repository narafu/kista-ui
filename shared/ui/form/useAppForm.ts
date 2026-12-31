'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef, useState } from 'react'
import { useForm, type DefaultValues, type FieldValues, type Path, type SubmitErrorHandler, type UseFormProps, type UseFormReturn } from 'react-hook-form'
import { toast } from 'sonner'
import type { z } from 'zod'
import { apiFieldErrors } from '@shared/api/errors'

/** 서버 ProblemDetail의 `fieldErrors[{field, detail}]`(api T7)를 RHF 이름으로 바꾼다 — 배열 경로 `rules[0].amount` → `rules.0.amount`,
 * 맵 키 경로 `strategies[VR].fields.bandWidth` → `strategies.VR.fields.bandWidth`(운영 설정). field null은 그대로 */
export function serverFieldErrors(err: unknown): { field: string | null; message: string }[] {
  return apiFieldErrors(err).map((e) => ({ field: e.field?.replace(/\[([^\]]+)\]/g, '.$1') ?? null, message: e.detail }))
}

// 도메인 mutation hook·$api.useMutation의 결과(useMutation 결과)를 그대로 받는다
/** 제출 400이 칸에 붙인 오류(type 'server')가 있는 칸 이름 — zod 오류·root는 제외 */
export function serverErrorFieldNames(errors: object): string[] {
  return Object.entries(errors).filter(([name, e]) => name !== 'root' && (e as { type?: string } | undefined)?.type === 'server').map(([name]) => name)
}

/** 제출 400(칸에 붙은 type 'server'와 버튼 위 root.server)을 새 검증 결과(`validation`)가 도착할 때(입력이 바뀐 뒤) 지운다 — 결과가 이미 있는 채 난 400은 그대로 보인다.
 * 결과가 "있는 동안" 지우면 제출 전에 이미 결과가 있어 문장이 한 번도 보이지 않는다. zod 오류는 건드리지 않는다 */
export function useClearServerErrorsOn<TInput extends FieldValues>(
  validation: unknown,
  form: Pick<UseFormReturn<TInput, unknown, unknown>, 'formState' | 'clearErrors'>,
) {
  const { formState: { errors }, clearErrors } = form
  useEffect(() => {
    if (!validation) return
    // 이름은 formState.errors의 키에서 왔다 — 폼에 있는 칸 이름이다
    const names = serverErrorFieldNames(errors).map((name) => name as Path<TInput>)
    if (names.length) clearErrors(names)
    if (errors.root?.server) clearErrors('root.server')
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 도착 시점의 오류만 본다(errors를 deps에 넣으면 400 직후 바로 지운다)
  }, [validation, clearErrors])
}

export interface MutationLike<TPayload> {
  // 속성 문법으로 둔다 — 메서드 문법은 인자를 양방향으로 비교해 필드가 모자란 payload도 통과시킨다
  mutate: (payload: TPayload, options: { onSuccess: () => void; onError: (err: unknown) => void }) => void
  isPending: boolean
}

// 생성·수정처럼 변수 모양이 다른 두 mutation을 폼 하나에 넘긴다 — 폼 payload를 고른 쪽의 변수({ body, params })로 바꿔 보낸다.
// $api.useMutation 둘의 union은 mutate를 부를 수 없어서 둔다
export function eitherMutation<TPayload, A, B>(
  useSecond: boolean,
  first: MutationLike<A>, toFirst: (payload: TPayload) => A,
  second: MutationLike<B>, toSecond: (payload: TPayload) => B,
): MutationLike<TPayload> {
  return useSecond
    ? { isPending: second.isPending, mutate: (payload, options) => second.mutate(toSecond(payload), options) }
    : { isPending: first.isPending, mutate: (payload, options) => first.mutate(toFirst(payload), options) }
}

// 아래 일곱 개 밖의 옵션(mode 등)은 useForm에 그대로 넘긴다
type BaseOptions<TInput extends FieldValues, TOutput> = Omit<UseFormProps<TInput, unknown, TOutput>, 'resolver' | 'defaultValues' | 'values'> & {
  schema: z.ZodType<TOutput, TInput>
  defaultValues: DefaultValues<TInput>
  // 성공 토스트를 hook이 이미 띄우면 넘기지 않는다
  successMessage?: string
  onDone?: () => void
  // zod가 거절했을 때(제출 안 함) — 사유 포커스 등 폼별 처리
  onInvalid?: SubmitErrorHandler<TInput>
}
// 생성·수정은 호출부가 mode로 hook 하나를 골라 넘긴다. 폼 값 → 요청 변수(toPayload)가 없으면 mutation이 폼 값을 그대로 받아야 한다 —
// 두 경우를 오버로드로 나눠 "폼 값을 그대로 보낸다"를 단언 없이 타입으로 지킨다
type WithPayload<TOutput, TPayload> = { mutation: MutationLike<TPayload>; toPayload: (values: TOutput) => TPayload }
type AsIs<TOutput> = { mutation: MutationLike<TOutput>; toPayload?: undefined }

export type AppForm<TInput extends FieldValues = FieldValues, TOutput = TInput> = UseFormReturn<TInput, unknown, TOutput> & {
  /** `<form onSubmit>`에 건다. 검증 → mutate → 성공 토스트·onDone */
  submit: (e?: React.BaseSyntheticEvent) => Promise<void>
  isPending: boolean
}

// 폼 구현 하나 — zod 검증(형식만), 제출, 진행 상태, 성공 처리, 서버 필드 오류 매핑을 묶는다.
// 진행 상태는 RHF isSubmitting이 아니라 mutation.isPending이다(mutate는 기다리지 않고, hook의 async onSuccess까지 pending이 이어진다)
export function useAppForm<TInput extends FieldValues, TOutput = TInput, TPayload = TOutput>(
  options: BaseOptions<TInput, TOutput> & WithPayload<TOutput, TPayload>,
): AppForm<TInput, TOutput>
export function useAppForm<TInput extends FieldValues, TOutput = TInput>(options: BaseOptions<TInput, TOutput> & AsIs<TOutput>): AppForm<TInput, TOutput>
export function useAppForm<TInput extends FieldValues, TOutput>({
  schema, mutation, toPayload, successMessage, onDone, onInvalid, ...formProps
}: BaseOptions<TInput, TOutput> & { mutation: MutationLike<unknown>; toPayload?: (values: TOutput) => unknown }): AppForm<TInput, TOutput> {
  const form = useForm<TInput, unknown, TOutput>({ ...formProps, resolver: zodResolver(schema) })
  // 서버 거절 칸 포커스는 진행이 끝난 뒤에 준다 — onError 시점엔 disabled={isPending} 입력이 아직 잠겨 focus()가 먹지 않는다
  // 상태로 둔다 — 응답이 빨라 진행 중 렌더가 건너뛰어져도 이 값의 변경이 렌더·effect를 부른다
  const [focusField, setFocusField] = useState<Path<TInput> | null>(null)
  useEffect(() => {
    if (mutation.isPending || !focusField) return
    form.setFocus(focusField)
    setFocusField(null)
  }, [mutation.isPending, focusField, form])
  // 검증이 비동기라 두 번째 클릭·Enter가 isPending이 화면에 반영되기 전에 들어온다 — 그 사이를 막는다
  const inFlight = useRef(false)
  const send = form.handleSubmit((values) => {
    mutation.mutate(toPayload ? toPayload(values) : values, {
      onSuccess: () => {
        if (successMessage) toast.success(successMessage)
        onDone?.()
      },
      // 실패 토스트(detail 요약)는 전역 MutationCache($api mutation) 또는 옛 hook의 onError가 띄운다. 여기는 필드 문장을 붙인다 — 이름이 등록된 필드면 그 칸에(첫 칸 포커스),
      // 아니면(field null, 요청 바디에만 있는 이름) root.server로 모아 FormActions가 버튼 위 한 줄로 그린다. 폼마다 이름 대응표를 두지 않는다
      onError: (err) => {
        const unmatched: string[] = []
        let first: Path<TInput> | null = null
        for (const { field, message } of serverFieldErrors(err)) {
          // ponytail: RHF 내부 `_names.mount`(지금 마운트된 필드 이름)로 판정한다 — 공개 API에 없음. RHF 올릴 때 이 테스트가 깨지면 확인
          if (field && form.control._names.mount.has(field)) {
            form.setError(field as Path<TInput>, { type: 'server', message })
            first ??= field as Path<TInput>
          } else unmatched.push(message)
        }
        if (first) setFocusField(first)
        if (unmatched.length > 0) form.setError('root.server', { type: 'server', message: unmatched.join(' ') })
      },
    })
  }, (errors, event) => {
    inFlight.current = false
    return onInvalid?.(errors, event)
  })
  const submit = async (e?: React.BaseSyntheticEvent) => {
    if (inFlight.current) {
      // 막은 제출이 브라우저 기본 제출(화면 이동)로 넘어가지 않게 한다
      e?.preventDefault()
      return
    }
    inFlight.current = true
    try {
      await send(e)
    } finally {
      // React Query는 isPending을 setTimeout(0)으로 알린다 — 먼저 건 그 타이머가 돈 뒤에 푼다. 그 뒤는 isPending이 버튼을 잠근다.
      // 진행 중에도 다시 실행하는 폼(백테스트)이 있어 응답까지 막지는 않는다.
      // 검증 중 reset()되면 RHF가 두 콜백을 모두 건너뛰므로 콜백이 아니라 여기서 푼다
      setTimeout(() => { inFlight.current = false })
    }
  }
  return { ...form, submit, isPending: mutation.isPending }
}
