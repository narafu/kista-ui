'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import { useWatch } from 'react-hook-form'
import type { z } from 'zod'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { FormActions } from '@shared/ui/FormActions'
import { FormField } from '@shared/ui/form/FormField'
import { amountFieldProps } from '@shared/ui/form/amountFieldProps'
import { eitherMutation, useAppForm } from '@shared/ui/form/useAppForm'
import { AmountInput } from '@shared/ui/AmountInput'
import { currencyUnit, fmtShares } from '@shared/lib/format'
import { Amount } from '@shared/ui/Amount'
import { type Currency } from '@shared/lib/api-schema'
import { useInjectCapitalMutation, useWithdrawCapitalMutation } from '@domains/strategy/hooks/useStrategyMutations'
import type { Strategy } from '@domains/strategy/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { createInjectCapitalFormSchema, createWithdrawCapitalFormSchema } from './model/capitalFormSchema'
import { cycleEndNotice, endsCycle } from './model/fullWithdrawal'

export type CapitalKind = 'inject' | 'withdraw'

// 추가·인출의 차이는 요청 필드·문구·한도뿐이다. 모든 전략이 예수금과 주식을 함께 넣고 뺀다. 칸 이름 = 요청 바디 이름(depositAmount·amount·shares·sharePrice)
const KIND = {
  inject: {
    field: 'depositAmount',
    action: '추가',
    part: '추가분',
    confirmTitle: '투자금을 추가하시겠습니까?',
    confirmVerb: '진행 중인 사이클에 추가합니다',
    effect: { INFINITE: '1회 매수금이 커지고 회차가 앞당겨집니다.', other: '추가 금액에 맞춰 배수가 다시 계산됩니다.' },
  },
  withdraw: {
    field: 'amount',
    action: '인출',
    part: '인출분',
    confirmTitle: '투자금을 인출하시겠습니까?',
    confirmVerb: '진행 중인 사이클에서 인출합니다',
    effect: { INFINITE: '1회 매수금이 줄고 회차가 뒤로 밀립니다.', other: '인출 금액에 맞춰 배수가 다시 계산되고, 넘친 보유분은 매수를 줄여 맞춥니다.' },
  },
} as const

// 리버스모드 INFINITE에 추가할 때 INFINITE 효과 문구 대신 쓴다 — 해제 여부는 서버가 추가 직후 잔고로 정한다
const REVERSE_INJECT_EFFECT = '추가한 뒤 예수금이 1회 매수금과 1주 가격 이상이면 리버스모드가 해제되고 다음 주문부터 일반모드로 매매합니다. 오늘 이미 만든 주문은 그대로입니다.'

type Values = Record<string, number | null>
type Field = { name: string; label: string; shares?: true; hint?: string }

// 값이 있는 칸만 남긴다 — 빈 칸(null)은 요청 바디에서 빠진다
const filledFields = (v: Values): Record<string, number> =>
  Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => e[1] != null))

// 매수단가가 선택인 전략(메타 requiresCapitalSharePrice=false)은 비우면 서버가 현재가로 넣는다
const fieldsOf = (kind: CapitalKind, requiresSharePrice: boolean): Field[] => kind === 'inject'
  ? [
      { name: 'depositAmount', label: '추가 예수금' },
      { name: 'shares', label: '추가 주식 수', shares: true },
      requiresSharePrice
        ? { name: 'sharePrice', label: '매수단가', hint: '주식을 추가할 때 필수입니다. 평단가 계산에 씁니다.' }
        : { name: 'sharePrice', label: '매수단가', hint: '비우면 현재가로 넣습니다.' },
    ]
  : [
      { name: 'amount', label: '인출 예수금' },
      { name: 'shares', label: '인출 주식 수', shares: true, hint: '체결 전 매도 주문 수량은 뺄 수 없고, 원금은 평단가 기준으로 줄어듭니다.' },
    ]

// VR 조정은 현재 사이클 안에서 바로 반영된다(새 사이클·주문 취소 없음). V는 주식 수량만 따라 움직인다
// 매수 한도는 다음 롤오버부터 바뀌고, 최초 사이클이 시작되기 전(첫 미국장 개장 전)이면 첫 사이클부터다 — 시작 여부는 서버가 판정하고 응답에 없어 조건을 문장으로만 안내한다
// 이번 사이클 매수 예산은 서버가 min(남은 한도, 현재 예수금)으로, 개장 예수금이 0이면 현재 예수금으로 정한다(VrStrategy.remainingBudget) — 그래서 한도가 그대로여도 매수가 바로 바뀔 수 있다
const vrBudget = (change: string) => `이번 사이클에는 남은 매수 한도와 예수금 중 적은 금액까지 매수하므로(예수금 없이 시작한 사이클은 예수금 전액) 매수가 바로 ${change} 수 있습니다.`
const VR_BUDGET = { inject: vrBudget('늘어날'), withdraw: vrBudget('줄어들') } as const
const VR_NOTE = {
  inject: `현재 사이클 안에서 바로 반영됩니다. 주식을 추가하면 V가 추가 수량 × 현재가만큼 커집니다(V가 0이고 보유 주식이 있으면 V는 다음 롤오버에서 정해집니다). 예수금만 추가하면 V는 그대로이고 매수 한도는 다음 롤오버부터 늘어납니다. 전략의 첫 미국장이 열리기 전이면 매수 한도도 첫 사이클부터 늘어납니다. ${VR_BUDGET.inject}`,
  withdraw: `현재 사이클 안에서 바로 반영됩니다. 주식을 인출하면 V가 남은 수량 비율로 줄어듭니다. 예수금만 인출하면 V는 그대로이고 매수 한도는 다음 롤오버부터 줄어듭니다. 전략의 첫 미국장이 열리기 전이면 매수 한도도 첫 사이클부터 줄어듭니다. ${VR_BUDGET.withdraw} 보유 주식은 모두 인출할 수 없습니다.`,
} as const

interface Props {
  kind: CapitalKind
  strategy: Strategy
  currency: Currency // 계좌 통화 — 입력 단위·자릿수·금액 표기
  onDone: () => void // 취소·성공 뒤 — FormDialog의 close
}

export function CapitalForm({ kind, strategy, currency, onDone }: Props) {
  const c = KIND[kind]
  const [confirmOpen, setConfirmOpen] = useState(false)
  // 확정을 누른 시점의 사이클 종료 안내 — strategy는 캐시라 성공 직후 보유 0으로 바뀌어, 다시 계산하면 처리 중에 문구가 바뀐다
  const [submitted, setSubmitted] = useState<{ endNotice: string | null } | null>(null)
  const changeConfirmOpen = (open: boolean) => {
    setSubmitted(null)
    setConfirmOpen(open)
  }
  const { findStrategyType } = useMeta()

  // 성공 토스트와 종속 조회(주문 미리보기·이력·원장 합산·통계) 무효화는 hook이 한다 — pending이 끝난 뒤 onDone으로 닫힌다
  const inject = useInjectCapitalMutation()
  const withdraw = useWithdrawCapitalMutation()

  const isVr = strategy.type === 'VR'
  // 메타가 아직 없으면 필수로 본다 — 서버가 받는 쪽으로 틀린다
  const requiresSharePrice = findStrategyType(strategy.type)?.requiresCapitalSharePrice ?? true
  const fields = fieldsOf(kind, requiresSharePrice)
  const schema = useMemo<z.ZodType<Values, Values>>(
    () => (kind === 'inject'
      ? createInjectCapitalFormSchema(requiresSharePrice)
      : createWithdrawCapitalFormSchema({ ledgerDeposit: strategy.ledgerDeposit, holdings: strategy.currentHoldings, keepOneShare: isVr, currency })),
    [kind, requiresSharePrice, isVr, strategy.ledgerDeposit, strategy.currentHoldings, currency],
  )
  // 바디는 칸 이름 그대로, 빈 칸은 뺀다
  const toVariables = (v: Values) => ({ params: { path: { id: strategy.id } }, body: filledFields(v) })
  const form = useAppForm({
    schema,
    defaultValues: Object.fromEntries(fields.map((f) => [f.name, null])),
    mutation: eitherMutation(kind === 'withdraw', inject, toVariables, withdraw, toVariables),
    onDone,
  })
  // 실패하면 확인창을 닫아 칸·버튼 위 서버 오류가 보이게 한다(재설정 폼과 같음)
  const { isError: failed, isSuccess: done } = kind === 'inject' ? inject : withdraw
  useEffect(() => {
    if (!failed) return
    setSubmitted(null)
    setConfirmOpen(false)
  }, [failed])
  const values = useWatch({ control: form.control }) as Values
  const liveEndNotice = kind === 'withdraw' && endsCycle(strategy, values.shares) ? cycleEndNotice(strategy) : null
  const endNotice = submitted ? submitted.endNotice : liveEndNotice

  // DCA는 거래일 배치가 아니라 규칙 회차마다 주문한다 — 반영 시점을 회차로 쓰고, 예수금 외에 바뀌는 계산이 없어 효과 문구는 두지 않는다
  const isDca = strategy.type === 'DCA'
  // 확인 문장에 보낼 값을 전부 싣는다 — 주식만 보낼 수도 있다. 매수단가를 비운 추가는 현재가로 들어간다
  const amountOf = (n: string) => <Amount value={values[n] ?? 0} currency={currency} revealable={false} />
  const sharePart = values.shares != null && (
    <>
      주식 {fmtShares(values.shares)}
      {kind === 'inject' && (values.sharePrice != null ? <>(매수단가 {amountOf('sharePrice')})</> : '(현재가)')}
    </>
  )
  const summary = [values[c.field] != null ? <>예수금 {amountOf(c.field)}</> : null, sharePart]
    .filter(Boolean)
    .map((part, i) => <Fragment key={i}>{i > 0 && ', '}{part}</Fragment>)
  const timing = isDca ? '다음 회차' : '다음 거래일 주문'
  const isReverseInject = kind === 'inject' && strategy.type === 'INFINITE' && strategy.isReverseMode
  const effectCaption = isDca ? '' : isReverseInject ? REVERSE_INJECT_EFFECT : strategy.type === 'INFINITE' ? c.effect.INFINITE : c.effect.other

  return (
    // 검증을 통과했을 때만 확인 다이얼로그를 연다. 실패 시 handleSubmit이 오류 칸으로 포커스를 옮긴다
    <form onSubmit={form.handleSubmit(() => changeConfirmOpen(true))} className="space-y-6">
      <div className="space-y-1 text-sm text-muted-foreground">
        {kind === 'withdraw' && strategy.currentHoldings != null && <p>현재 보유 {fmtShares(strategy.currentHoldings)}</p>}
        {kind === 'withdraw' && strategy.ledgerDeposit != null && <p>현재 장부 예수금 <Amount value={strategy.ledgerDeposit} currency={currency} /></p>}
        {isVr ? <p>{VR_NOTE[kind]}</p>
          : endNotice ? <p>{endNotice}</p>
          : <p>{timing}부터 반영되고, 이번 사이클 수익률에서는 {c.part}이 빠집니다. {effectCaption}</p>}
      </div>

      {fields.map((field) => (
        <FormField key={field.name} control={form.control} name={field.name} label={field.label} hint={field.hint}>
          {(f) => (
            <AmountInput {...amountFieldProps(f)} placeholder="0" disabled={form.isPending}
              {...(field.shares ? { unit: '주', maxDecimals: 0 } : { unit: currencyUnit(currency), currency })} />
          )}
        </FormField>
      ))}

      <FormActions sticky="dialog" form={form} onCancel={onDone} label={c.action} className="pt-2" />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={changeConfirmOpen}
        title={c.confirmTitle}
        description={endNotice
          ? <>{summary}을(를) 인출합니다. {endNotice} 이 작업은 되돌릴 수 없습니다.</>
          : isVr
          ? <>{summary}을(를) {c.confirmVerb}. 현재 사이클 안에서 바로 반영되며, {values[c.field] ? `매수 한도는 다음 롤오버부터 바뀝니다(전략의 첫 미국장이 열리기 전이면 첫 사이클부터). ${VR_BUDGET[kind]} ` : ''}이 작업은 되돌릴 수 없습니다.</>
          : <>{summary}을(를) {c.confirmVerb}. {timing}부터 반영되며, 이 작업은 되돌릴 수 없습니다.</>}
        confirmLabel={`${c.action} 확정`}
        pendingLabel={`${c.action} 중…`}
        // 사용자가 고른 동작을 마무리하는 버튼이라 기본 색으로 둔다 — 파괴적 색(옅은 빨강)이면 뒤 시트의 [추가]·[인출]보다 약해 보인다
        destructive={false}
        onConfirm={() => {
          setSubmitted({ endNotice })
          void form.submit()
        }}
        // 성공 뒤 폼이 닫히는 동안에도 잠근다 — 뒤로 가기와 닫힘 애니메이션 사이에 다시 누르면 한 번 더 나간다
        pending={form.isPending || done}
      />
    </form>
  )
}
