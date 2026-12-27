'use client'

import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import { $api } from '@shared/api/client'
import { isMockBroker, type Schema } from '@shared/lib/api-schema'
import { fmtDateTime, fmtQuantity, fmtShares, fmtUsd } from '@shared/lib/format'
import { AmountInput } from '@shared/ui/AmountInput'
import { Badge } from '@shared/ui/Badge'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { Surface } from '@shared/ui/Surface'
import { FormField } from '@shared/ui/form/FormField'
import { FormServerError } from '@shared/ui/form/FormServerError'
import { amountFieldProps } from '@shared/ui/form/amountFieldProps'
import { useAppForm, type MutationLike } from '@shared/ui/form/useAppForm'
import { needsReason, type SplitApplication } from './splitApplication'

const usd = (v: number | null | undefined) => (v == null ? '-' : `$${fmtUsd(v)}`)
const APPLICATIONS_PATH = '/api/admin/stock-splits/{id}/applications'
// 반영과 끝수 대금은 원장과 감사 로그도 바꾼다
const INVALIDATES = ['/api/admin/accounts', '/api/admin/logs']

type ApplyRequest = Schema<'SplitApplyRequest'>
type Ledger = Schema<'SplitLedgerValues'>

// 값 세 줄(수량·평단·종가)의 이름과 표시 — 카드 본문과 확인창이 함께 쓴다
const ROWS = [
  { key: 'holdings', label: '수량', text: (v: number | null | undefined) => (v == null ? '-' : fmtShares(v)) },
  { key: 'avgPrice', label: '평단가', text: usd },
  { key: 'closingPrice', label: '종가', text: usd },
] as const

// 되돌릴 수 없는 요청을 한 번만 보낸다. 폼 검증이 비동기라 isPending이 켜지기 전의 두 번째 클릭은 ref로 막고,
// 성공한 뒤에는 다시 받은 값이 화면을 바꿀 때까지 잠가 둔다. 실패하면 다시 보낼 수 있다
function useOnce<P, V>(mutation: MutationLike<V> & { isSuccess: boolean }, toVariables: (payload: P) => V): MutationLike<P> {
  const sent = useRef(false)
  return {
    isPending: mutation.isPending || mutation.isSuccess,
    mutate: (payload, options) => {
      if (sent.current) return
      sent.current = true
      mutation.mutate(toVariables(payload), { ...options, onError: (err) => { sent.current = false; options.onError(err) } })
    },
  }
}

export function SplitApplicationCard({ splitId, app }: { splitId: string; app: SplitApplication }) {
  const { labelOf } = useMeta()
  const queryClient = useQueryClient()
  // 응답만 유실되고 서버에는 반영됐을 수 있다 — 전역 정책은 실패 때 다시 받지 않으므로 여기서 받는다.
  // promise를 돌려줘 다시 받을 때까지 진행 중으로 두고 그 사이 재제출을 막는다
  const onError = () => invalidateApiPaths(queryClient, ['/api/admin/stock-splits'])
  // mutation은 폼이 아니라 카드가 갖는다 — 폼은 원장이 바뀌면 다시 마운트돼 진행 상태와 성공 토스트를 잃는다
  const apply = $api.useMutation('post', APPLICATIONS_PATH, { meta: { invalidates: INVALIDATES }, onError })
  const recordCash = $api.useMutation('patch', `${APPLICATIONS_PATH}/{strategyId}/cash-in-lieu`, { meta: { invalidates: INVALIDATES }, onError })
  const applyOnce = useOnce(apply, (body: ApplyRequest) => ({ params: { path: { id: splitId } }, body }))
  const cashOnce = useOnce(recordCash, (body: { amount: number }) => ({ params: { path: { id: splitId, strategyId: app.strategyId } }, body }))
  const applied = app.status === 'APPLIED'
  const title = [app.ownerNickname, app.accountNickname].filter(Boolean).join(' · ')

  return (
    <Surface as="section" aria-label={`${title} ${labelOf('strategyTypes', app.strategyType)}`} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="break-words text-base font-semibold">{title}</h3>
          <p className="text-sm text-muted-foreground">{labelOf('brokers', app.broker)}, {labelOf('strategyTypes', app.strategyType)}</p>
        </div>
        <Badge tone={applied ? 'ok' : 'warn'}>{labelOf('splitApplicationStatuses', app.status)}</Badge>
      </div>

      {applied ? (
        <AppliedBody
          app={app}
          mutation={cashOnce}
        />
      ) : app.blockedReason ? (
        <>
          <Values rows={[['현재 원장', app.before]]} />
          <p className="rounded-lg bg-warn-bg p-3 text-sm text-warn">{app.blockedReason}</p>
        </>
      ) : (
        <ApplyForm
          // 입력하는 사이 원장이나 계산값이 바뀌면 옛 입력과 열린 확인창을 버리고 새 값으로 시작한다
          key={JSON.stringify([app.before, app.computed, app.reasonRequiredMessage])}
          app={app}
          mutation={applyOnce}
        />
      )}
    </Surface>
  )
}

function Values({ rows }: { rows: [name: string, values: Ledger | null | undefined][] }) {
  return (
    <dl className="space-y-3 text-sm">
      {ROWS.map(({ key, label, text }) => (
        <div key={key} className="grid grid-cols-3 gap-x-4 gap-y-1 lg:grid-cols-[5rem_repeat(3,8rem)]">
          <dt className="col-span-3 font-medium lg:col-span-1">{label}</dt>
          {rows.map(([name, values]) => (
            <dd key={name} className="tabular-nums"><span className="block text-xs text-muted-foreground">{name}</span>{' '}{text(values?.[key])}</dd>
          ))}
        </div>
      ))}
    </dl>
  )
}

// 실패하면 확인창을 닫아 칸 오류가 보이게 한다. 토스트는 전역이 띄운다
function closeOnError<T>({ isPending, mutate }: MutationLike<T>, close: () => void): MutationLike<T> {
  return { isPending, mutate: (payload, options) => mutate(payload, { ...options, onError: (err) => { close(); options.onError(err) } }) }
}

function applySchema(app: SplitApplication) {
  return z.object({
    holdings: z.number().nullable(),
    avgPrice: z.number().nullable(),
    closingPrice: z.number().nullable(),
    cashInLieu: z.number().nullable(),
    reason: z.string().trim(),
  }).superRefine((v, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
    if (v.holdings == null || v.holdings < 0) issue('holdings', '수량을 0 이상으로 입력하세요.')
    // 보유가 없으면 평단가도 없다. 종가는 지금 원장에 없을 때만 비울 수 있다
    if (v.avgPrice == null ? v.holdings !== 0 : v.avgPrice <= 0) issue('avgPrice', '평단가를 0보다 크게 입력하세요.')
    if (v.closingPrice == null ? app.before.closingPrice != null : v.closingPrice <= 0) issue('closingPrice', '종가를 0보다 크게 입력하세요.')
    if (v.cashInLieu != null && v.cashInLieu <= 0) issue('cashInLieu', '끝수 대금을 0보다 크게 입력하세요.')
    if (!v.reason && needsReason(app, v)) issue('reason', '사유를 입력하세요.')
  })
}

function ApplyForm({ app, mutation }: { app: SplitApplication; mutation: MutationLike<ApplyRequest> }) {
  const [confirming, setConfirming] = useState(false)
  const { computed, brokerQuantity } = app
  const form = useAppForm({
    schema: applySchema(app),
    defaultValues: {
      holdings: computed?.holdings ?? null,
      avgPrice: computed?.avgPrice ?? null,
      closingPrice: computed?.closingPrice ?? null,
      cashInLieu: null as number | null,
      reason: '',
    },
    mutation: closeOnError(mutation, () => setConfirming(false)),
    toPayload: (v): ApplyRequest => ({
      strategyId: app.strategyId, holdings: v.holdings!, avgPrice: v.avgPrice, closingPrice: v.closingPrice, cashInLieu: v.cashInLieu, reason: v.reason || null,
    }),
    successMessage: '주식분할을 반영했습니다',
  })
  const { control, isPending } = form
  const values = useWatch({ control }) as { holdings: number | null; avgPrice: number | null; closingPrice: number | null; cashInLieu: number | null }
  const reasonRequired = needsReason(app, values)
  const brokerText = brokerQuantity != null ? fmtShares(brokerQuantity) : isMockBroker(app.broker) ? '비교 대상 없음' : '조회 실패'
  const brokerMismatch = brokerQuantity != null && values.holdings != null && brokerQuantity !== values.holdings
    ? `증권사 수량(${fmtShares(brokerQuantity)})과 반영할 수량(${fmtShares(values.holdings)})이 다릅니다.`
    : null

  return (
    <form onSubmit={form.handleSubmit(() => { if (!isPending) setConfirming(true) })} className="space-y-4" noValidate>
      <div className="space-y-4 text-sm">
        {ROWS.map(({ key, label, text }) => (
          <div key={key} className="grid grid-cols-3 gap-x-4 gap-y-2 border-t border-border pt-3 lg:grid-cols-[5rem_repeat(3,8rem)_minmax(12rem,1fr)]">
            <p className="col-span-3 font-medium lg:col-span-1">{label}</p>
            <ValueCell name="현재 원장" value={text(app.before[key])} />
            <ValueCell name="계산값" value={text(computed?.[key])} />
            <ValueCell name="증권사" value={key === 'holdings' ? brokerText : '-'} />
            <FormField control={control} name={key} id={`${app.strategyId}-${key}`} label={`반영할 ${label}`} required={key === 'holdings'} className="col-span-3 space-y-1 lg:col-span-1">
              {(f) => key === 'holdings'
                ? <AmountInput {...amountFieldProps(f)} unit="주" maxDecimals={0} disabled={isPending} />
                : <AmountInput {...amountFieldProps(f)} unit="$" currency="USD" disabled={isPending} />}
            </FormField>
          </div>
        ))}
      </div>

      {brokerMismatch && <p role="status" className="rounded-lg bg-warn-bg p-3 text-sm text-warn">{brokerMismatch} 증권사가 분할을 아직 반영하지 않았을 수 있습니다.</p>}
      {app.reasonRequiredMessage && <p className="rounded-lg bg-warn-bg p-3 text-sm text-warn">{app.reasonRequiredMessage}</p>}

      <div className="grid gap-4 border-t border-border pt-4 lg:grid-cols-[minmax(12rem,1fr)_2fr]">
        <FormField
          control={control} name="cashInLieu" id={`${app.strategyId}-cashInLieu`} label="끝수 대금"
          hint={computed && computed.fraction > 0 ? `1주 미만 ${fmtQuantity(computed.fraction)}주가 현금으로 정산됩니다. 입금액을 모르면 비워 두고 나중에 입력하세요.` : '입금된 금액이 있을 때만 입력하세요.'}
        >
          {(f) => <AmountInput {...amountFieldProps(f)} unit="$" currency="USD" disabled={isPending} />}
        </FormField>
        <FormField
          control={control} name="reason" id={`${app.strategyId}-reason`} label="사유" required={reasonRequired}
          hint={reasonRequired && !app.reasonRequiredMessage ? '계산값과 다른 값을 반영하므로 사유가 필요합니다.' : undefined}
        >
          {(f) => <Input {...f} disabled={isPending} autoComplete="off" />}
        </FormField>
      </div>

      <FormServerError form={form} />
      <div className="flex justify-end">
        <Button type="submit" disabled={isPending} focusableWhenDisabled className="w-full lg:w-auto">{isPending ? '반영 중…' : '반영'}</Button>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        size="default"
        title="주식분할을 반영하시겠습니까?"
        description={
          <>
            <span className="block">{[app.ownerNickname, app.accountNickname].filter(Boolean).join(' · ')}</span>
            {ROWS.map(({ key, label, text }) => (
              <span key={key} className="block tabular-nums text-foreground">{label} {text(app.before[key])} → {text(values[key])}</span>
            ))}
            {values.cashInLieu != null && <span className="block tabular-nums text-foreground">끝수 대금 {usd(values.cashInLieu)}</span>}
            {brokerMismatch && <span className="block text-warn">{brokerMismatch}</span>}
            <span className="mt-2 block">반영하면 되돌릴 수 없습니다.</span>
          </>
        }
        confirmLabel="반영"
        onConfirm={() => void form.submit()}
        pending={isPending}
      />
    </form>
  )
}

function ValueCell({ name, value }: { name: string; value: string }) {
  return <p className="tabular-nums"><span className="block text-xs text-muted-foreground">{name}</span>{' '}{value}</p>
}

const cashSchema = z.object({ amount: z.number().nullable().refine((v) => v != null && v > 0, '끝수 대금을 0보다 크게 입력하세요.') })

function AppliedBody({ app, mutation }: { app: SplitApplication; mutation: MutationLike<{ amount: number }> }) {
  return (
    <>
      <Values rows={[['반영 전', app.before], ['반영한 값', app.applied]]} />
      <p className="text-sm text-muted-foreground">
        {app.appliedAt && `${fmtDateTime(app.appliedAt)}에 반영했습니다. `}
        {app.cashInLieu != null && `끝수 대금 ${usd(app.cashInLieu)}을 더했습니다.`}
      </p>
      {app.cashInLieu == null && <CashInLieuForm app={app} mutation={mutation} />}
    </>
  )
}

function CashInLieuForm({ app, mutation }: { app: SplitApplication; mutation: MutationLike<{ amount: number }> }) {
  const [confirming, setConfirming] = useState(false)
  const form = useAppForm({
    schema: cashSchema,
    defaultValues: { amount: null as number | null },
    mutation: closeOnError(mutation, () => setConfirming(false)),
    toPayload: (v) => ({ amount: v.amount! }),
    successMessage: '끝수 대금을 기록했습니다',
  })
  const amount = useWatch({ control: form.control, name: 'amount' })
  return (
    <form onSubmit={form.handleSubmit(() => { if (!form.isPending) setConfirming(true) })} className="flex flex-wrap items-start gap-3 border-t border-border pt-4" noValidate>
      <FormField control={form.control} name="amount" id={`${app.strategyId}-amount`} label="끝수 대금" hint="입금된 금액이 있을 때만 입력하세요. 한 번만 기록할 수 있습니다." className="min-w-0 flex-1 space-y-2">
        {(f) => <AmountInput {...amountFieldProps(f)} unit="$" currency="USD" disabled={form.isPending} />}
      </FormField>
      <Button type="submit" variant="outline" disabled={form.isPending} focusableWhenDisabled className="mt-7 h-11">기록</Button>
      <FormServerError form={form} />
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="끝수 대금을 기록하시겠습니까?"
        description={`전략 예수금에 ${usd(amount)}을 더합니다. 한 번만 기록할 수 있고 되돌릴 수 없습니다.`}
        confirmLabel="기록"
        onConfirm={() => void form.submit()}
        pending={form.isPending}
      />
    </form>
  )
}
