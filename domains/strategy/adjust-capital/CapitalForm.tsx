'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useWatch } from 'react-hook-form'
import type { z } from 'zod'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { FormActions } from '@shared/ui/FormActions'
import { FormField } from '@shared/ui/form/FormField'
import { useAppForm } from '@shared/ui/form/useAppForm'
import { AmountInput } from '@shared/ui/AmountInput'
import { currencyUnit } from '@shared/lib/format'
import { Amount } from '@shared/ui/Amount'
import { type Currency } from '@shared/lib/api-schema'
import { useInjectCapitalMutation, useWithdrawCapitalMutation } from '@domains/strategy/hooks/useStrategyMutations'
import type { Strategy } from '@domains/strategy/model/types'
import { injectCapitalFormSchema } from './model/injectCapitalFormSchema'
import { createWithdrawCapitalFormSchema } from './model/withdrawCapitalFormSchema'
import { createVrWithdrawCapitalFormSchema, vrInjectCapitalFormSchema } from './model/vrCapitalFormSchema'

export type CapitalKind = 'inject' | 'withdraw'

// 추가·인출의 차이는 요청 필드·문구·한도뿐이다. 요청 바디 필드 이름(depositAmount·amount)은 서버 계약 그대로
const KIND = {
  inject: {
    field: 'depositAmount',
    label: '추가 예수금',
    action: '추가',
    part: '추가분',
    confirmTitle: '투자금을 추가하시겠습니까?',
    confirmVerb: '진행 중인 사이클에 추가합니다',
    effect: { INFINITE: '1회 매수금이 커지고 회차가 앞당겨집니다.', other: '추가 금액에 맞춰 배수가 다시 계산됩니다.' },
  },
  withdraw: {
    field: 'amount',
    label: '인출 예수금',
    action: '인출',
    part: '인출분',
    confirmTitle: '투자금을 인출하시겠습니까?',
    confirmVerb: '진행 중인 사이클에서 인출합니다',
    effect: { INFINITE: '1회 매수금이 줄고 회차가 뒤로 밀립니다.', other: '인출 금액에 맞춰 배수가 다시 계산되고, 넘친 보유분은 매수를 줄여 맞춥니다.' },
  },
} as const

type Values = Record<string, number | null>
type Field = { name: string; label: string; shares?: true }

// VR은 주식도 넣고 뺀다(서버 계약: 추가는 shares·sharePrice 함께). 칸 이름 = 요청 바디 이름
const VR_FIELDS: Record<CapitalKind, Field[]> = {
  inject: [{ name: 'shares', label: '편입 주식 수', shares: true }, { name: 'sharePrice', label: '매수단가' }, { name: 'depositAmount', label: '추가 예수금' }],
  withdraw: [{ name: 'shares', label: '인출 주식 수', shares: true }, { name: 'amount', label: '인출 예수금' }],
}
// VR 조정은 재설정과 같은 원장 동작이다(서버가 미체결 취소 + 강제 롤오버) — 재설정 화면 경고와 같은 문장
const VR_EFFECT = '진행 중인 사이클이 즉시 종료되고 새 사이클이 시작되며, 오늘 접수된 미체결 주문이 모두 취소됩니다.'

interface Props {
  kind: CapitalKind
  strategy: Strategy
  currency: Currency // 계좌 통화 — 입력 단위·자릿수·금액 표기
  onDone: () => void // 취소·성공 뒤 — FormDialog의 close
}

export function CapitalForm({ kind, strategy, currency, onDone }: Props) {
  const c = KIND[kind]
  const [confirmOpen, setConfirmOpen] = useState(false)

  // 성공 토스트와 종속 조회(주문 미리보기·이력·원장 합산·통계) 무효화는 hook이 한다 — pending이 끝난 뒤 onDone으로 닫힌다
  const inject = useInjectCapitalMutation()
  const withdraw = useWithdrawCapitalMutation()

  const isVr = strategy.type === 'VR'
  const fields: Field[] = isVr ? VR_FIELDS[kind] : [{ name: c.field, label: c.label }]
  const schema = useMemo(
    () => (isVr
      ? kind === 'inject' ? vrInjectCapitalFormSchema : createVrWithdrawCapitalFormSchema(strategy.ledgerDeposit, strategy.currentHoldings, currency)
      : kind === 'inject' ? injectCapitalFormSchema : createWithdrawCapitalFormSchema(strategy.ledgerDeposit, currency)) as unknown as z.ZodType<Values, Values>,
    [isVr, kind, strategy.ledgerDeposit, strategy.currentHoldings, currency],
  )
  const form = useAppForm({
    schema,
    defaultValues: Object.fromEntries(fields.map((f) => [f.name, null])),
    // 두 hook의 요청 타입이 달라 하나로 맞춘다 — 바디는 칸 이름 그대로, 빈 칸은 뺀다(비VR은 금액 한 칸뿐)
    mutation: (kind === 'inject' ? inject : withdraw) as unknown as typeof inject,
    toPayload: (v) => ({ params: { path: { id: strategy.id } }, body: Object.fromEntries(Object.entries(v).filter(([, x]) => x != null)) }) as never,
    onDone,
  })
  // 실패하면 확인창을 닫아 칸·버튼 위 서버 오류가 보이게 한다(재설정 폼과 같음)
  const failed = (kind === 'inject' ? inject : withdraw).isError
  useEffect(() => {
    if (failed) setConfirmOpen(false)
  }, [failed])
  const values = useWatch({ control: form.control }) as Values

  // DCA는 거래일 배치가 아니라 규칙 회차마다 주문한다 — 반영 시점을 회차로 쓰고, 예수금 외에 바뀌는 계산이 없어 효과 문구는 두지 않는다
  const isDca = strategy.type === 'DCA'
  // 확인 문장에 보낼 값을 전부 싣는다 — VR은 주식만 보낼 수도 있다
  const amountOf = (n: string) => <Amount value={values[n] ?? 0} currency={currency} revealable={false} />
  const summary = isVr
    ? [
        values.shares != null && <>주식 {values.shares}주{kind === 'inject' && values.sharePrice != null && <>(매수단가 {amountOf('sharePrice')})</>}</>,
        values[c.field] != null ? <>예수금 {amountOf(c.field)}</> : null,
      ].filter(Boolean).map((part, i) => <Fragment key={i}>{i > 0 && ', '}{part}</Fragment>)
    : <>예수금 {amountOf(c.field)}</>
  const timing = isDca ? '다음 회차' : '다음 거래일 주문'
  const effectCaption = isDca ? '' : strategy.type === 'INFINITE' ? c.effect.INFINITE : c.effect.other

  return (
    // 검증을 통과했을 때만 확인 다이얼로그를 연다. 실패 시 handleSubmit이 오류 칸으로 포커스를 옮긴다
    <form onSubmit={form.handleSubmit(() => setConfirmOpen(true))} className="space-y-6">
      {isVr && (
        <div className="flex items-start gap-2.5 rounded-sm bg-warn-bg text-warn px-4 py-3 text-sm font-medium">
          <AlertTriangle className="size-4 shrink-0 mt-0.5" />
          <p>{VR_EFFECT}</p>
        </div>
      )}
      <div className="space-y-1 text-sm text-muted-foreground">
        {kind === 'withdraw' && isVr && strategy.currentHoldings != null && <p>현재 보유 {strategy.currentHoldings}주</p>}
        {kind === 'withdraw' && strategy.ledgerDeposit != null && <p>현재 장부 예수금 <Amount value={strategy.ledgerDeposit} currency={currency} /></p>}
        {!isVr && <p>{timing}부터 반영되고, 이번 사이클 수익률에서는 {c.part}이 빠집니다. {effectCaption}</p>}
      </div>

      {fields.map((field) => (
        <FormField key={field.name} control={form.control} name={field.name} label={field.label}>
          {(f) => (
            <AmountInput id={f.id} placeholder="0" disabled={form.isPending}
              {...(field.shares ? { unit: '주', unitClassName: 'ml-1.5', maxDecimals: 0 } : { unit: currencyUnit(currency), unitClassName: 'ml-2', currency })}
              ref={f.ref} onBlur={f.onBlur}
              errorId={f['aria-invalid'] ? `${f.id}-error` : undefined}
              value={f.value ?? null}
              onChange={f.onChange} />
          )}
        </FormField>
      ))}

      {/* 폼 버튼은 보통 단계로 두고 무엇이 일어나는지 이름에 담는다 — 되돌릴 수 없다는 경고는 다음 확인 단계가 맡는다 */}
      <FormActions sticky="dialog" form={form} onCancel={onDone} label={isVr ? `${c.action}하고 새 사이클 시작` : c.action} className="pt-2" />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        destructive={isVr}
        title={c.confirmTitle}
        description={isVr
          ? <>{summary}을(를) {kind === 'inject' ? '추가합니다' : '인출합니다'}. {VR_EFFECT} 이 작업은 되돌릴 수 없습니다.</>
          : <>{summary}을(를) {c.confirmVerb}. {timing}부터 반영되며, 이 작업은 되돌릴 수 없습니다.</>}
        confirmLabel={`${c.action} 확정`}
        pendingLabel={`${c.action} 중…`}
        onConfirm={() => form.submit()}
        pending={form.isPending}
      />
    </form>
  )
}
