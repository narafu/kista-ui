'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { FormActions } from '@shared/ui/FormActions'
import { serverErrorFieldNames, useAppForm, type MutationLike } from '@shared/ui/form/useAppForm'
import { StrategyValidationWarnings, useReconfigureVrMutation, useStrategyValidationQuery } from '@entities/strategy'
import type { ReconfigureVrRequest } from '@entities/strategy'
import { createReconfigureVrFormSchema, type ReconfigureVrFormValues } from './model/reconfigureVrFormSchema'
import type { ReconfigureVrStrategy } from './model/reconfigureVrStrategy'
import { ParamsSection, RampSection, InjectSection, WithdrawSection, initialRecurringMode } from './ReconfigureVrSections'

interface Props {
  accountId: string
  strategy: ReconfigureVrStrategy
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
    injectShares: values.injectShares ?? undefined,
    injectSharePrice: values.injectSharePrice ?? undefined,
    injectDeposit: values.injectDeposit ?? undefined,
    withdrawShares: values.withdrawShares ?? undefined,
    withdrawDeposit: values.withdrawDeposit ?? undefined,
  }
}

export function ReconfigureVrForm({ accountId, strategy }: Props) {
  const router = useRouter()
  const vr = strategy.vr

  const backHref = `/accounts/${accountId}/strategies/${strategy.id}`
  const handleDone = () => router.push(backHref)
  // 사이클 교체·미체결 취소로 낡는 조회(주문·이력·원장 합산·통계)는 hook이 다시 받은 뒤 이 콜백이 돈다
  const handleReconfigureSuccess = () => handleDone()

  const [confirmOpen, setConfirmOpen] = useState(false)

  function focusFirstInvalid(formEl: HTMLFormElement, framesLeft = 5) {
    requestAnimationFrame(() => {
      const invalid = formEl.querySelector<HTMLElement>('[aria-invalid="true"]')
      if (invalid) invalid.focus()
      else if (framesLeft > 0) focusFirstInvalid(formEl, framesLeft - 1)
    })
  }

  const schema = useMemo(
    () => createReconfigureVrFormSchema({
      initialGradient: vr.initialGradient,
      gStepWeeks: vr.gStepWeeks,
      gMax: vr.gMax,
      initialPoolLimitRate: vr.initialPoolLimitRate,
      pStepWeeks: vr.pStepWeeks,
      poolLimitFloor: vr.poolLimitFloor,
    }, strategy.ledgerDeposit),
    [vr.initialGradient, vr.gStepWeeks, vr.gMax, vr.initialPoolLimitRate, vr.pStepWeeks, vr.poolLimitFloor, strategy.ledgerDeposit],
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

  const form = useAppForm({
    schema,
    mutation,
    toPayload: toReconfigureVrRequest,
    defaultValues: {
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
      injectShares: null,
      injectSharePrice: null,
      injectDeposit: null,
      withdrawShares: null,
      withdrawDeposit: null,
    },
  })

  // 칸이 setValue로만 제어돼 RHF가 마운트로 보지 않는다 — 서버 fieldErrors가 그 칸에 붙도록 이름을 등록한다(안 하면 전부 버튼 위 한 줄로 간다)
  Object.keys(form.getValues()).forEach((name) => form.register(name as keyof ReconfigureVrFormValues))
  const disabled = form.isPending

  // 서버 검증 — 바디는 제출 바디 그대로. 거절은 지금 입력의 결과만 막고, 검증 중·실패면 막지 않는다(제출에서 서버가 다시 거른다)
  const validation = useStrategyValidationQuery(
    { kind: 'vr-config', strategyId: strategy.id },
    toReconfigureVrRequest(form.watch()),
    { enabled: true },
  )
  // 같은 칸에 화면 검증 오류가 있으면 서버의 같은 지적은 겹쳐 보이지 않게 숨긴다
  const rejected = validation.current?.fieldErrors[0]
  const serverError = rejected?.field && rejected.field in form.formState.errors ? undefined : rejected
  const serverErrorRef = useRef<HTMLParagraphElement>(null)
  const formRef = useRef<HTMLFormElement>(null)

  // 지금 입력의 검증 결과가 오면 제출 400 문장(root.server)을 숨긴다 — 문장이 있을 때만 지운다(없는데 지우면 루프)
  const hasCurrentValidation = !!validation.current
  const hasServerSentence = !!form.formState.errors.root?.server
  useEffect(() => {
    if (hasCurrentValidation && hasServerSentence) form.clearErrors('root.server')
  }, [hasCurrentValidation, hasServerSentence, form])
  // 칸에 붙은 제출 400(type 'server')은 새 검증 결과가 도착할 때(입력이 바뀐 뒤) 지운다 — 결과가 이미 있는 채 난 400은 그대로 보인다. zod 오류는 건드리지 않는다
  const currentValidation = validation.current
  const { errors: formErrors } = form.formState
  const { clearErrors } = form
  useEffect(() => {
    if (!currentValidation) return
    const names = serverErrorFieldNames(formErrors)
    if (names.length) clearErrors(names as never)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 도착 시점의 오류만 본다(formErrors를 deps에 넣으면 400 직후 바로 지운다)
  }, [currentValidation, clearErrors])

  // 형식·교차 검증(zod)을 통과했을 때만 확인 다이얼로그를 연다 — 서버가 거절한 입력이면 사유로 포커스를 옮긴다
  const onSubmit = form.handleSubmit(
    () => (serverError ? serverErrorRef.current?.focus() : setConfirmOpen(true)),
    () => focusFirstInvalid(formRef.current!),
  )

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-6">
      <div className="flex items-start gap-2.5 rounded-sm bg-warn-bg text-warn px-4 py-3 text-sm font-medium">
        <AlertTriangle className="size-4 shrink-0 mt-0.5" />
        <p>설정을 하나라도 변경하면 진행 중인 사이클이 즉시 종료되고 새 사이클이 시작되며, 오늘 접수된 미체결 주문이 모두 취소됩니다.</p>
      </div>

      <ParamsSection form={form} vr={vr} disabled={disabled} />

      <RampSection form={form} vr={vr} disabled={disabled} />

      <InjectSection form={form} disabled={disabled} />

      <WithdrawSection form={form} disabled={disabled} ledgerDeposit={strategy.ledgerDeposit} />

      <div aria-live="polite">{serverError && <p ref={serverErrorRef} tabIndex={-1} className="text-sm font-semibold text-warn">{serverError.detail}</p>}</div>
      <StrategyValidationWarnings warnings={validation.current?.warnings ?? []} unavailable={validation.isError} />

      <FormActions
        form={form}
        onCancel={handleDone}
        label="재설정"
        submitVariant="destructive"
        className="pt-2"
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="VR 전략을 재설정하시겠습니까?"
        description="진행 중인 사이클이 즉시 종료되고 새 사이클이 시작됩니다. 오늘 접수된 미체결 주문은 모두 취소됩니다. 이 작업은 되돌릴 수 없습니다."
        confirmLabel="재설정 확정"
        pendingLabel="재설정 중…"
        onConfirm={() => void form.submit()}
        pending={disabled}
      />
    </form>
  )
}
