'use client'

import { z } from 'zod'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { $api } from '@shared/api/client'
import { FormActions } from '@shared/ui/FormActions'
import { FormDialog } from '@shared/ui/FormDialog'
import { FormField } from '@shared/ui/form/FormField'
import { eitherMutation, useAppForm } from '@shared/ui/form/useAppForm'
import { splitRatioText, type StockSplit } from './splitApplication'

const quantity = z.string().refine((v) => Number(v) > 0, '0보다 큰 수를 입력하세요.')
  .refine((v) => !/\.\d{5}/.test(v), '소수점 아래 4자리까지 입력하세요.')
const schema = z.object({
  ticker: z.string().min(1, '종목을 선택하세요.'),
  exDate: z.string().min(1, '분할일을 입력하세요.'),
  fromQuantity: quantity,
  toQuantity: quantity,
}).refine((v) => Number(v.fromQuantity) !== Number(v.toQuantity), { path: ['toQuantity'], message: '이전 수량과 다른 수를 입력하세요.' })

interface Props {
  // 있으면 날짜·비율 확정, 없으면 등록
  split?: StockSplit
  open: boolean
  onClose: () => void
}

export function StockSplitFormDialog({ split, open, onClose }: Props) {
  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={split ? `${split.ticker} 분할 확정` : '주식분할 등록'}
      description={[
        '1주가 2주로 나뉘면 이전 1, 이후 2를 입력하세요. 병합은 반대로 입력하세요.',
        split?.status === 'DISMISSED' && '확정하면 분할이 발효한 뒤부터 반영할 때까지 이 종목의 주문이 막힙니다.',
        // 비율을 확정한 뒤 해제하면 급등락 동안 주문이 계속 막힌다
        split?.status === 'DETECTED' && !splitRatioText(split) && '실제 분할이 아니면 확정하지 말고 해제하세요.',
      ].filter(Boolean).join(' ')}
    >
      {(close) => <StockSplitForm split={split} onDone={close} />}
    </FormDialog>
  )
}

function StockSplitForm({ split, onDone }: { split?: StockSplit; onDone: () => void }) {
  const { meta } = useMeta()
  const tickers = meta.tickers.map(({ code }) => ({ value: code, label: code }))
  const register = $api.useMutation('post', '/api/admin/stock-splits', { meta: { invalidates: ['/api/admin/logs'] } })
  const confirm = $api.useMutation('patch', '/api/admin/stock-splits/{id}', { meta: { invalidates: ['/api/admin/logs'] } })
  const form = useAppForm({
    schema,
    defaultValues: {
      ticker: split?.ticker ?? '',
      exDate: split?.exDate ?? '',
      fromQuantity: split?.fromQuantity == null ? '' : String(split.fromQuantity),
      toQuantity: split?.toQuantity == null ? '' : String(split.toQuantity),
    },
    mutation: eitherMutation(
      !!split,
      register, (v: { ticker: string; exDate: string; fromQuantity: number; toQuantity: number }) => ({ body: v }),
      confirm, ({ exDate, fromQuantity, toQuantity }) => ({ params: { path: { id: split?.id ?? '' } }, body: { exDate, fromQuantity, toQuantity } }),
    ),
    toPayload: (v) => ({ ...v, fromQuantity: Number(v.fromQuantity), toQuantity: Number(v.toQuantity) }),
    successMessage: split ? '주식분할을 확정했습니다' : '주식분할을 등록했습니다',
    onDone,
  })
  const { control, isPending } = form

  return (
    <form onSubmit={form.submit} className="space-y-4 py-2">
      {!split && (
        <FormField control={control} name="ticker" label="종목" required>
          {(f) => (
            <Select items={tickers} value={f.value || null} onValueChange={(v) => f.onChange(v ?? '')}>
              <SelectTrigger ref={f.ref} id={f.id} size="form" aria-label="종목" aria-invalid={f['aria-invalid']} aria-describedby={f['aria-describedby']} disabled={isPending}>
                <SelectValue placeholder="종목 선택" />
              </SelectTrigger>
              <SelectContent>{tickers.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
            </Select>
          )}
        </FormField>
      )}
      <FormField control={control} name="exDate" label="분할일" required>
        {(f) => <Input {...f} type="date" disabled={isPending} />}
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField control={control} name="fromQuantity" label="이전 수량" required>
          {(f) => <Input {...f} type="number" step="any" min="0" disabled={isPending} />}
        </FormField>
        <FormField control={control} name="toQuantity" label="이후 수량" required>
          {(f) => <Input {...f} type="number" step="any" min="0" disabled={isPending} />}
        </FormField>
      </div>
      <FormActions sticky="dialog" form={form} label={split ? '확정' : '등록'} onCancel={onDone} />
    </form>
  )
}
