'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { $api } from '@shared/api/client'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { FormActions } from '@shared/ui/FormActions'
import { serverErrorFieldNames, useAppForm, type MutationLike } from '@shared/ui/form/useAppForm'
import { StrategyValidationWarnings } from '@domains/strategy/ui/StrategyValidationWarnings'
import { useReconfigureVrMutation } from '@domains/strategy/hooks/useStrategyMutations'
import { useStrategyValidationQuery } from '@domains/strategy/hooks/useStrategyQueries'
import type { ReconfigureVrRequest } from '@domains/strategy/model/types'
import { createReconfigureVrFormSchema, type ReconfigureVrFormValues } from './model/reconfigureVrFormSchema'
import { changedVrFields, describeVrChanges } from './model/reconfigureVrChanges'
import { hasVr, type ReconfigureVrStrategy } from './model/reconfigureVrStrategy'
import { ParamsSection, RampSection, initialRecurringMode } from './ReconfigureVrSections'
import { focusFirstInvalid } from '@shared/ui/form/focusFirstInvalid'

interface Props {
  accountId: string
  strategyId: string
}

// ReconfigureVrFormValues는 zod 스키마상 각 필드가 number|null|undefined이지만
// ReconfigureVrRequest(API 요청 바디)는 number|undefined만 허용한다 — null을 undefined로 정규화한다.
function toReconfigureVrRequest(values: ReconfigureVrFormValues): ReconfigureVrRequest {
  return {
    bandWidth: values.bandWidth ?? undefined,
    intervalWeeks: values.intervalWeeks ?? undefined,
    // 거치 모드에서 비운 칸(null)은 0 — undefined면 서버가 현재 값을 이어받는다. 적립·인출의 빈 칸은 스키마가 막는다
    recurringAmount: values.recurringAmount ?? 0,
    initialGradient: values.initialGradient ?? undefined,
    gGraceWeeks: values.gGraceWeeks ?? undefined,
    gStepWeeks: values.gStepWeeks ?? undefined,
    gMax: values.gMax ?? undefined,
    initialPoolLimitRate: values.initialPoolLimitRate ?? undefined,
    pGraceWeeks: values.pGraceWeeks ?? undefined,
    pStepWeeks: values.pStepWeeks ?? undefined,
    poolLimitFloor: values.poolLimitFloor ?? undefined,
  }
}

function toFormValues(vr: ReconfigureVrStrategy['vr']): ReconfigureVrFormValues {
  return {
    bandWidth: vr.bandWidth,
    intervalWeeks: vr.intervalWeeks,
    recurringAmount: vr.recurringAmount,
    recurringMode: initialRecurringMode(vr.recurringAmount),
    initialGradient: vr.initialGradient,
    gGraceWeeks: vr.gGraceWeeks,
    gStepWeeks: vr.gStepWeeks,
    gMax: vr.gMax,
    initialPoolLimitRate: vr.initialPoolLimitRate,
    pGraceWeeks: vr.pGraceWeeks,
    pStepWeeks: vr.pStepWeeks,
    poolLimitFloor: vr.poolLimitFloor,
  }
}

// 전략은 prop이 아니라 단건 캐시에서 읽는다 — 재설정 뒤 뒤로 가기로 돌아오면 브라우저가 저장 전 페이지를 다시 쓰는데,
// 캐시에는 저장 응답이 들어 있어 옛 설정으로 폼이 열리지 않는다
export function ReconfigureVrForm({ accountId, strategyId }: Props) {
  const { data: strategy } = $api.useSuspenseQuery('get', '/api/trading-cycles/{id}', { params: { path: { id: strategyId } } })
  return hasVr(strategy) ? <ReconfigureVrFields accountId={accountId} strategy={strategy} /> : null
}

function ReconfigureVrFields({ accountId, strategy }: { accountId: string; strategy: ReconfigureVrStrategy }) {
  const router = useRouter()
  const vr = strategy.vr

  const backHref = `/accounts/${accountId}/strategies/${strategy.id}`
  const handleDone = () => router.push(backHref)
  // 새 설정 버전으로 바뀌는 조회(전략 상세·다음 롤오버 미리보기 등)는 hook이 다시 받은 뒤 이 콜백이 돈다
  const handleReconfigureSuccess = () => {
    setLeaving(true)
    handleDone()
  }

  const [confirmOpen, setConfirmOpen] = useState(false)
  // 성공 뒤 상세로 이동하기 전까지 확인창이 열려 있어 확인이 다시 눌리지 않게 잠근다. 실패하면 켜지지 않는다
  const [leaving, setLeaving] = useState(false)

  const schema = useMemo(
    () => createReconfigureVrFormSchema({
      initialGradient: vr.initialGradient,
      gStepWeeks: vr.gStepWeeks,
      gMax: vr.gMax,
      initialPoolLimitRate: vr.initialPoolLimitRate,
      pStepWeeks: vr.pStepWeeks,
      poolLimitFloor: vr.poolLimitFloor,
    }),
    [vr.initialGradient, vr.gStepWeeks, vr.gMax, vr.initialPoolLimitRate, vr.pStepWeeks, vr.poolLimitFloor],
  )

  const reconfigure = useReconfigureVrMutation(handleReconfigureSuccess)
  // 실패하면 다이얼로그를 닫아 칸·버튼 위 오류가 보이게 한다(진행 중에는 열어 둔다)
  const reconfigureFailed = reconfigure.isError
  useEffect(() => {
    if (reconfigureFailed) setConfirmOpen(false)
  }, [reconfigureFailed])
  // $api mutation 변수({ params, body })에 맞춘다 — 성공 토스트·이동은 hook이 한다
  const mutation: MutationLike<ReconfigureVrRequest> = {
    isPending: reconfigure.isPending,
    mutate: (body, options) => reconfigure.mutate({ params: { path: { id: strategy.id } }, body }, options),
  }

  // 화면을 연 때의 값 — 여기서 바뀐 칸만 보낸다(그사이 다른 곳에서 바꾼 설정을 옛 값으로 되돌리지 않게)
  const liveValues = toFormValues(vr)
  const [defaultValues, setDefaultValues] = useState(liveValues)
  const initialRequest = toReconfigureVrRequest(defaultValues)
  const toPayload = (values: ReconfigureVrFormValues) => changedVrFields(initialRequest, toReconfigureVrRequest(values))

  const form = useAppForm({
    schema,
    mutation,
    toPayload,
    defaultValues,
  })

  // 폼을 연 채 설정이 바뀌면 칸과 비교 기준을 함께 새 값으로 맞춘다 — 캐시에 옛 설정이 있으면 서버가 준 새 설정은 첫 렌더 뒤에 들어온다.
  // 입력한 값은 옛 설정을 보고 정한 것이라 알리고 다시 입력하게 한다
  const liveState = JSON.stringify(liveValues)
  const seenState = useRef(liveState)
  const disabled = form.isPending || leaving
  useEffect(() => {
    // 저장 중이면 끝난 뒤에 맞춘다 — 이미 보낸 입력을 되돌렸다고 알리지 않게.
    // 성공하면 맞추지 않고 떠난다 — 저장 상태는 여기서, 설정은 부모가 읽어 저장이 끝난 렌더에 옛 설정이 남아 있을 수 있다
    if (disabled || seenState.current === liveState) return
    seenState.current = liveState
    const edited = changedVrFields(initialRequest, toReconfigureVrRequest(form.getValues()))
    // 고친 칸이 모두 새 설정과 같으면 잃은 입력이 없다(방금 저장한 값이 돌아온 경우 — 다른 칸은 그사이 바뀌었을 수 있다)
    const lost = Object.keys(changedVrFields(toReconfigureVrRequest(liveValues), edited)).length > 0
    setDefaultValues(liveValues)
    form.reset(liveValues)
    // 확인창의 "바뀌는 값"은 옛 설정과 비교한 것이다
    setConfirmOpen(false)
    if (!lost) return
    toast.info('VR 설정이 바뀌어 입력한 값을 되돌렸습니다. 새 설정을 확인한 뒤 다시 입력하세요.')
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 설정이 바뀐 시점에만 맞춘다(liveState가 liveValues를 대표한다)
  }, [liveState, disabled])

  // 서버 검증 — 바디는 제출 바디 그대로. 거절은 지금 입력의 결과만 막고, 검증 중·실패면 막지 않는다(제출에서 서버가 다시 거른다)
  const validation = useStrategyValidationQuery(
    { kind: 'vr-config', strategyId: strategy.id },
    toPayload(form.watch()),
    // 바뀐 칸만 보내므로 같은 바디라도 지금 설정이 다르면 판정이 다르다
    { enabled: true, basis: liveState },
  )
  // 같은 칸에 화면 검증 오류가 있으면 서버의 같은 지적은 겹쳐 보이지 않게 숨긴다
  const rejected = validation.current?.fieldErrors[0]
  const serverError = rejected?.field && rejected.field in form.formState.errors ? undefined : rejected
  const serverErrorRef = useRef<HTMLParagraphElement>(null)
  const formRef = useRef<HTMLFormElement>(null)

  // 제출 400(칸에 붙은 type 'server'와 버튼 위 root.server)은 새 검증 결과가 도착할 때(입력이 바뀐 뒤) 지운다 — 결과가 이미 있는 채 난 400은 그대로 보인다.
  // 결과가 "있는 동안" 지우면 제출 전에 이미 결과가 있어 문장이 한 번도 보이지 않는다. zod 오류는 건드리지 않는다
  const currentValidation = validation.current
  const { errors: formErrors } = form.formState
  const { clearErrors } = form
  useEffect(() => {
    if (!currentValidation) return
    const names = serverErrorFieldNames(formErrors)
    if (formErrors.root?.server) names.push('root.server')
    if (names.length) clearErrors(names as never)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 도착 시점의 오류만 본다(formErrors를 deps에 넣으면 400 직후 바로 지운다)
  }, [currentValidation, clearErrors])

  // 형식·교차 검증(zod)을 통과했을 때만 확인 다이얼로그를 연다 — 서버가 거절한 입력이면 사유로 포커스를 옮긴다
  const onSubmit = form.handleSubmit(
    () => (serverError ? serverErrorRef.current?.focus() : setConfirmOpen(true)),
    () => focusFirstInvalid(formRef.current),
  )

  // 확인 단계에 무엇이 바뀌는지 전후로 보인다 — 다이얼로그가 열린 동안만 계산한다
  const changes = confirmOpen ? describeVrChanges(initialRequest, toReconfigureVrRequest(form.getValues())) : []

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-6">
      {/* 진행 중인 사이클·주문을 건드리지 않아 경고가 아니라 안내다 — 투자금 폼 VR 안내와 같은 표현 */}
      <p className="text-sm text-muted-foreground">설정을 바꾸면 다음 롤오버부터 새 설정으로 주문합니다. 진행 중인 사이클과 오늘 접수된 주문은 그대로 두며, 첫 미국장이 열리기 전인 전략은 바로 새 설정으로 바뀝니다.</p>

      <ParamsSection form={form} vr={vr} disabled={disabled} />

      <RampSection form={form} vr={vr} disabled={disabled} />

      <div aria-live="polite">{serverError && <p ref={serverErrorRef} tabIndex={-1} className="text-sm font-semibold text-warn">{serverError.detail}</p>}</div>
      <StrategyValidationWarnings warnings={validation.current?.warnings ?? []} unavailable={validation.isError} />

      <FormActions sticky="page"
        form={form}
        onCancel={handleDone}
        label="재설정"
        className="pt-2"
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="VR 전략을 재설정하시겠습니까?"
        description={`${changes.length > 0 ? `바뀌는 값: ${changes.join(', ')}. ` : ''}새 설정은 다음 롤오버부터 적용되고, 진행 중인 사이클과 오늘 접수된 주문은 바뀌지 않습니다. 전략의 첫 미국장이 열리기 전이면 지금 사이클에 바로 적용됩니다.`}
        confirmLabel="재설정 확정"
        // 다음 롤오버부터(첫 미국장 개장 전이면 바로) 적용되는 설정 변경이라 파괴적 작업이 아니다
        destructive={false}
        pendingLabel="재설정 중…"
        onConfirm={() => void form.submit()}
        pending={disabled}
      />
    </form>
  )
}
