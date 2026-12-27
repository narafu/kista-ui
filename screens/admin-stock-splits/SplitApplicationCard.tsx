'use client'

import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import { $api } from '@shared/api/client'
import { isMockBroker, type Schema } from '@shared/lib/api-schema'
import { fmtDate, fmtDateTime, fmtQuantity, fmtShares, fmtUsd } from '@shared/lib/format'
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
const closedDatesText = (app: SplitApplication) => app.closedTradeDates.map(fmtDate).join(', ')
const APPLICATIONS_PATH = '/api/admin/stock-splits/{id}/applications'
// 반영과 끝수 대금은 원장과 감사 로그도 바꾼다
const INVALIDATES = ['/api/admin/accounts', '/api/admin/logs']

type ApplyRequest = Schema<'SplitApplyRequest'>
type Ledger = Schema<'SplitLedgerValues'>
/** 이 전략의 최신 반영 상태를 다시 받는다. 실패하면 undefined */
type Refresh = () => Promise<SplitApplication | undefined>

// 입력값이 딛고 선 서버 값 — 이 값이 바뀌면 옛 입력을 쓰지 않는다
const basisOf = (app: SplitApplication) => JSON.stringify([app.status, app.before, app.computed, app.blockedReason, app.reasonRequiredMessage, app.closedTradeDates])

// 값 세 줄(수량·평단·종가)의 이름과 표시 — 카드 본문과 확인창이 함께 쓴다
const ROWS = [
  { key: 'holdings', label: '수량', text: (v: number | null | undefined) => (v == null ? '-' : fmtShares(v)) },
  { key: 'avgPrice', label: '평단가', text: usd },
  { key: 'closingPrice', label: '종가', text: usd },
] as const

// 되돌릴 수 없는 요청을 한 번만 보낸다. 폼 검증이 비동기라 isPending이 켜지기 전의 두 번째 클릭은 ref로 막고,
// 성공한 뒤에는 풀지 않는다. 실패하면 다시 보낼 수 있다
function useOnce<P, V>(mutation: MutationLike<V>, toVariables: (payload: P) => V): MutationLike<P> {
  const sent = useRef(false)
  return {
    isPending: mutation.isPending,
    mutate: (payload, options) => {
      if (sent.current) return
      sent.current = true
      mutation.mutate(toVariables(payload), { ...options, onError: (err) => { sent.current = false; options.onError(err) } })
    },
  }
}

export function SplitApplicationCard({ splitId, app, refresh }: { splitId: string; app: SplitApplication; refresh: Refresh }) {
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
  const target = `${title}, ${labelOf('strategyTypes', app.strategyType)}`
  // 성공은 다시 받기까지 끝난 뒤에 온다 — 그래도 값이 그대로면 다시 받기가 실패한 것이다. 폼을 되살리면 또 보낼 수 있어 안내로 바꾼다
  const unconfirmed = (!applied && apply.isSuccess) || (applied && app.cashInLieu == null && recordCash.isSuccess)

  return (
    <Surface as="section" aria-label={target} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="break-words text-base font-semibold">{title}</h3>
          <p className="text-sm text-muted-foreground">{labelOf('brokers', app.broker)}, {labelOf('strategyTypes', app.strategyType)}</p>
        </div>
        <Badge tone={applied ? 'ok' : 'warn'}>{labelOf('splitApplicationStatuses', app.status)}</Badge>
      </div>

      {unconfirmed ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-warn-bg p-3 text-sm text-warn">
          <p>{applied ? '끝수 대금을 기록했지만' : '주식분할을 반영했지만'} 최신 상태를 불러오지 못했습니다.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void refresh()}>다시 불러오기</Button>
        </div>
      ) : applied ? (
        <AppliedBody
          app={app}
          target={target}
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
          key={basisOf(app)}
          app={app}
          target={target}
          refresh={refresh}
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
    else if (v.avgPrice != null && v.holdings === 0) issue('avgPrice', '수량이 0이면 평단가를 비우세요.')
    if (v.closingPrice == null ? app.before.closingPrice != null : v.closingPrice <= 0) issue('closingPrice', '종가를 0보다 크게 입력하세요.')
    if (v.cashInLieu != null && v.cashInLieu <= 0) issue('cashInLieu', '끝수 대금을 0보다 크게 입력하세요.')
    if (!v.reason && needsReason(app, v)) issue('reason', '사유를 입력하세요.')
  })
}

function ApplyForm({ app, target, refresh, mutation }: { app: SplitApplication; target: string; refresh: Refresh; mutation: MutationLike<ApplyRequest> }) {
  const [confirming, setConfirming] = useState(false)
  const [checking, setChecking] = useState(false)
  const { computed, brokerQuantity } = app
  const closedDates = closedDatesText(app)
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
      // 화면이 본 원장과 리포트 없이 닫을 거래일 — 서버가 잠근 뒤 다시 계산한 값과 다르면 거절한다
      strategyId: app.strategyId, expectedBefore: app.before, expectedClosedTradeDates: app.closedTradeDates, holdings: v.holdings!, avgPrice: v.avgPrice, closingPrice: v.closingPrice, cashInLieu: v.cashInLieu, reason: v.reason || null,
    }),
    successMessage: '주식분할을 반영했습니다',
  })
  const { control } = form
  const isPending = form.isPending || checking
  // 오래 열어 둔 화면의 옛 원장으로 반영하지 않게, 확인창을 열기 전에 최신 값을 받아 견준다
  const openConfirm = form.handleSubmit(async () => {
    setChecking(true)
    const latest = await refresh()
    setChecking(false)
    if (!latest) toast.error('최신 원장을 확인하지 못했습니다. 잠시 후 다시 시도해주세요.')
    // 값이 바뀌었으면 이 폼은 새 값으로 다시 마운트된다
    else if (basisOf(latest) !== basisOf(app)) toast.info('반영할 내용이 바뀌어 최신 값을 불러왔습니다. 다시 확인하세요.')
    else setConfirming(true)
  })
  const values = useWatch({ control }) as { holdings: number | null; avgPrice: number | null; closingPrice: number | null; cashInLieu: number | null }
  const reasonRequired = needsReason(app, values)
  const brokerText = brokerQuantity != null ? fmtShares(brokerQuantity) : isMockBroker(app.broker) ? '비교 대상 없음' : '조회 실패'
  const brokerMismatch = brokerQuantity != null && values.holdings != null && brokerQuantity !== values.holdings
    ? `증권사 수량(${fmtShares(brokerQuantity)})과 반영할 수량(${fmtShares(values.holdings)})이 다릅니다.`
    : null

  return (
    <form onSubmit={(e) => (isPending ? e.preventDefault() : openConfirm(e))} className="space-y-4" noValidate>
      <div className="space-y-4 text-sm">
        {ROWS.map(({ key, label, text }) => (
          <div key={key} className="grid grid-cols-3 gap-x-4 gap-y-2 border-t border-border pt-3 lg:grid-cols-[5rem_repeat(3,8rem)_minmax(12rem,1fr)]">
            <p className="col-span-3 font-medium lg:col-span-1">{label}</p>
            <ValueCell name="현재 원장" value={text(app.before[key])} />
            <ValueCell name="계산값" value={text(computed?.[key])} />
            {/* 증권사는 수량만 비교한다 — 나머지 줄은 칸만 비워 열을 맞춘다 */}
            {key === 'holdings' ? <ValueCell name="증권사" value={brokerText} /> : <span />}
            <FormField control={control} name={key} id={`${app.strategyId}-${key}`} label={`반영할 ${label}`} required={key === 'holdings' || (key === 'avgPrice' ? values.holdings !== 0 : app.before.closingPrice != null)} className="col-span-3 space-y-1 lg:col-span-1">
              {(f) => key === 'holdings'
                ? <AmountInput {...amountFieldProps(f)} unit="주" maxDecimals={0} disabled={isPending} />
                : <AmountInput {...amountFieldProps(f)} unit="$" currency="USD" disabled={isPending} />}
            </FormField>
          </div>
        ))}
      </div>

      {brokerMismatch && <p role="status" className="rounded-lg bg-warn-bg p-3 text-sm text-warn">{brokerMismatch} 증권사가 분할을 아직 반영하지 않았을 수 있습니다.</p>}
      {(app.reasonRequiredMessage || closedDates) && (
        <div className="space-y-1 rounded-lg bg-warn-bg p-3 text-sm text-warn">
          {app.reasonRequiredMessage && <p>{app.reasonRequiredMessage}</p>}
          {closedDates && <p>마감 리포트는 매시 5분에 다시 시도합니다. 기다릴 수 있으면 리포트가 끝난 뒤 반영하세요. 결과를 모르는 주문이 있으면 그 주문부터 정정하세요.</p>}
        </div>
      )}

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
          {(f) => <Input {...f} disabled={isPending} autoComplete="off" maxLength={500} />}
        </FormField>
      </div>

      <FormServerError form={form} />
      <div className="flex justify-end">
        <Button type="submit" disabled={isPending} focusableWhenDisabled className="w-full lg:w-auto">{checking ? '확인 중…' : isPending ? '반영 중…' : '반영'}</Button>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        size="default"
        title="주식분할을 반영하시겠습니까?"
        description={
          <>
            <span className="block">{target}</span>
            {ROWS.map(({ key, label, text }) => (
              <span key={key} className="block tabular-nums text-foreground">{label} {text(app.before[key])} → {text(values[key])}</span>
            ))}
            {values.cashInLieu != null && <span className="block tabular-nums text-foreground">끝수 대금 {usd(values.cashInLieu)}</span>}
            {closedDates && <span className="block text-warn">{closedDates} 거래일은 마감 리포트 없이 닫습니다.</span>}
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

function AppliedBody({ app, target, mutation }: { app: SplitApplication; target: string; mutation: MutationLike<{ amount: number }> }) {
  return (
    <>
      <Values rows={[['반영 전', app.before], ['반영한 값', app.applied]]} />
      <p className="text-sm text-muted-foreground">
        {app.appliedAt && `${fmtDateTime(app.appliedAt)}에 반영했습니다. `}
        {app.cashInLieu != null && `끝수 대금 ${usd(app.cashInLieu)}을 더했습니다.`}
      </p>
      {app.cashInLieu == null && <CashInLieuForm app={app} target={target} mutation={mutation} />}
    </>
  )
}

function CashInLieuForm({ app, target, mutation }: { app: SplitApplication; target: string; mutation: MutationLike<{ amount: number }> }) {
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
        description={`${target} 전략의 예수금에 ${usd(amount)}을 더합니다. 한 번만 기록할 수 있고 되돌릴 수 없습니다.`}
        confirmLabel="기록"
        onConfirm={() => void form.submit()}
        pending={form.isPending}
      />
    </form>
  )
}
