'use client'

import { useFieldArray, type Control, type FieldValues } from 'react-hook-form'
import { Plus, X } from 'lucide-react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { FormDialog } from '@shared/ui/FormDialog'
import { FormActions } from '@shared/ui/FormActions'
import { IconButton } from '@shared/ui/IconButton'
import { eitherMutation, useAppForm } from '@shared/ui/form/useAppForm'
import { $api } from '@shared/api/client'
import { FormField } from '@shared/ui/form/FormField'
import { fmtDate, todayKst } from '@shared/lib/format/date'
import type { AdminPrivacyBase, AdminPrivacyBaseCreateRequest, AdminPrivacyBaseUpdateRequest } from '@domains/admin/privacy/model/types'
import { releaseDateHint } from './releaseDateHint'
import { PrivacyOrderFields } from './PrivacyOrderFields'
import { isWholeAtLeast, newOrderDraft, privacyOrderSchema, toOrderRequest } from './privacyOrderSchema'

const REQUIRED = '값을 입력하세요.'
const schema = z.object({
  releaseDate: z.string().min(1, REQUIRED),
  ticker: z.string().trim().min(1, REQUIRED),
  currentCycleStart: z.string().min(1, REQUIRED),
  currentCycleRealizedPnl: z.string().min(1, REQUIRED),
  // 서버 수정 요청이 평단가를 0보다 크게만 받는다(PrivacyBaseUpdateRequest) — 등록도 같은 기준으로 막는다
  avgPrice: z.string().refine((v) => v === '' || Number(v) > 0, '평단가는 0보다 커야 합니다.'),
  holdings: z.string().min(1, REQUIRED).refine((v) => isWholeAtLeast(v, 0), '보유는 0 이상의 정수여야 합니다.'),
  orders: z.array(privacyOrderSchema),
}).superRefine((v, ctx) => {
  // 평단가가 없으면 배수를 계산하지 못해 그날 P 주문이 모두 실패한다. 서버도 400으로 막지만 칸 없이 문장만 온다
  if (Number(v.holdings) > 0 && v.avgPrice === '') ctx.addIssue({ code: 'custom', path: ['avgPrice'], message: '보유가 있으면 평단가가 필요합니다.' })
})

interface Props {
  // 있으면 수정(주문 행 없이 4필드만), 없으면 등록
  base?: AdminPrivacyBase
  open: boolean
  onClose: () => void
}

export function PrivacyBaseFormDialog({ base, open, onClose }: Props) {
  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={base ? `${fmtDate(base.releaseDate)} ${base.ticker} 수정` : 'P 매매표 등록'}
      description={base ? '사이클 시작금액, 평단가, 보유, 실현손익을 입력하세요.' : '발행일, 종목, 사이클 시작금액, 주문을 입력하세요.'}
    >
      {(close) => <PrivacyBaseForm base={base} onDone={close} />}
    </FormDialog>
  )
}

function PrivacyBaseForm({ base, onDone }: { base?: AdminPrivacyBase; onDone: () => void }) {
  // 종목 후보는 PRIVACY 전략이 지원하는 종목(메타 availableTickers) — 서버가 그 밖의 값은 400으로 거부한다
  const { meta } = useMeta()
  const tickers = meta.strategyTypes.find((type) => type.code === 'PRIVACY')?.availableTickers ?? []
  // 단건 응답은 cycleBoundary·yearlyReset이 null이고 이웃 행 판정도 바뀔 수 있다 — 캐시에 넣지 않고 전역 무효화로 목록·시계열을 다시 받는다
  const createMutation = $api.useMutation('post', '/api/admin/privacy-trade-bases')
  const updateMutation = $api.useMutation('patch', '/api/admin/privacy-trade-bases/{id}')
  const mutation = eitherMutation(
    !!base,
    createMutation, ({ create }: { create: AdminPrivacyBaseCreateRequest; update: AdminPrivacyBaseUpdateRequest }) => ({ body: create }),
    updateMutation, ({ update }) => ({ body: update, params: { path: { id: base?.id ?? '' } } }),
  )
  const form = useAppForm({
    schema,
    defaultValues: base
      ? {
          releaseDate: base.releaseDate,
          ticker: base.ticker,
          currentCycleStart: String(base.currentCycleStart),
          currentCycleRealizedPnl: String(base.currentCycleRealizedPnl),
          avgPrice: base.avgPrice == null ? '' : String(base.avgPrice),
          holdings: String(base.holdings),
          orders: [],
        }
      : { releaseDate: todayKst(), ticker: tickers[0] ?? '', currentCycleStart: '', currentCycleRealizedPnl: '0', avgPrice: '', holdings: '0', orders: [newOrderDraft()] },
    mutation,
    toPayload: (v) => {
      const fields = {
        currentCycleStart: Number(v.currentCycleStart),
        currentCycleRealizedPnl: Number(v.currentCycleRealizedPnl),
        avgPrice: v.avgPrice === '' ? null : Number(v.avgPrice),
        holdings: Number(v.holdings),
      }
      // 메타 후보에서 고른 값이다(후보가 비는 낡은 메타에서만 직접 입력) — 스펙 enum 밖의 값은 서버가 400으로 거부한다
      const ticker = v.ticker as AdminPrivacyBaseCreateRequest['ticker']
      return { create: { releaseDate: v.releaseDate, ticker, ...fields, orders: v.orders.map(toOrderRequest) }, update: fields }
    },
    successMessage: base ? 'P 매매표를 수정했습니다' : 'P 매매표를 등록했습니다',
    onDone,
  })
  const { fields: orderRows, append, remove } = useFieldArray({ control: form.control, name: 'orders' })
  const { control, isPending } = form
  const releaseDate = form.watch('releaseDate')

  return (
    <form onSubmit={form.submit} className="space-y-4 py-2">
      {!base && (
        // iOS 사파리의 date 입력은 고유 최소 폭이 있어 2열에서 옆 칸을 침범한다 — 모바일은 한 줄씩 둔다
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField control={control} name="releaseDate" label="발행일" required hint={releaseDateHint(releaseDate)}>
            {(f) => <Input {...f} type="date" disabled={isPending} />}
          </FormField>
          <FormField control={control} name="ticker" label="종목" required>
            {(f) => tickers.length > 0 ? (
              <Select items={tickers.map((t) => ({ value: t, label: t }))} value={f.value} onValueChange={(v) => { if (v) f.onChange(v) }}>
                <SelectTrigger id={f.id} className="w-full" disabled={isPending}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {tickers.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            ) : (
              <Input {...f} maxLength={20} disabled={isPending} />
            )}
          </FormField>
        </div>
      )}

      <div className={base ? 'space-y-4' : 'grid grid-cols-2 gap-x-3 gap-y-4'}>
        <FormField control={control} name="currentCycleStart" label="사이클 시작금액" required>
          {(f) => <Input {...f} type="number" step="0.01" disabled={isPending} />}
        </FormField>
        <FormField control={control} name="avgPrice" label="평단가 (보유 0이면 비움)">
          {(f) => <Input {...f} type="number" step="0.01" min="0.01" disabled={isPending} />}
        </FormField>
        <FormField control={control} name="holdings" label="보유" required>
          {(f) => <Input {...f} type="number" step="1" min="0" disabled={isPending} />}
        </FormField>
        <FormField control={control} name="currentCycleRealizedPnl" label="실현손익" required>
          {(f) => <Input {...f} type="number" step="0.01" disabled={isPending} />}
        </FormField>
      </div>

      {!base && (
        <div role="group" aria-labelledby="createOrdersLabel" className="space-y-2">
          <div className="flex items-center justify-between">
            <span id="createOrdersLabel" className="text-sm font-medium">주문</span>
            <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={() => append(newOrderDraft())} disabled={isPending}>
              <Plus className="size-3.5" />주문 추가
            </Button>
          </div>

          {/* 2열(방향·유형 / 가격·수량) — 다이얼로그 폭이 좁아 PC에서도 한 줄에 넷을 넣으면 가격·수량 칸이 찌그러진다 */}
          {orderRows.map((row, i) => (
            <div key={row.id} className="grid grid-cols-2 items-end gap-2 rounded-sm border border-border p-3">
              <PrivacyOrderFields control={control as unknown as Control<FieldValues>} prefix={`orders.${i}.`} compact disabled={isPending} />
              {orderRows.length > 1 && (
                <IconButton aria-label={`주문 ${i + 1} 삭제`} className="col-span-2 justify-self-end" onClick={() => remove(i)} disabled={isPending}>
                  <X className="size-4" />
                </IconButton>
              )}
            </div>
          ))}
        </div>
      )}

      <FormActions sticky="dialog" form={form} label={base ? '저장' : '등록'} onCancel={onDone} />
    </form>
  )
}
