'use client'

import { FormDialog } from '@shared/ui/FormDialog'
import { FormActions } from '@shared/ui/FormActions'
import { eitherMutation, useAppForm } from '@shared/ui/form/useAppForm'
import { $api } from '@shared/api/client'
import type { AdminPrivacyBase, AdminPrivacyOrder, AdminPrivacyOrderCreateRequest, AdminPrivacyOrderUpdateRequest } from '@domains/admin/privacy/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { describeBase } from './PrivacyBaseRows'
import { PrivacyOrderFields } from './PrivacyOrderFields'
import { newOrderDraft, privacyOrderSchema, toOrderRequest } from './privacyOrderSchema'
import type { Control, FieldValues } from 'react-hook-form'

interface Props {
  base: AdminPrivacyBase
  // 있으면 수정(가격·수량만), 없으면 추가
  order?: AdminPrivacyOrder
  open: boolean
  onClose: () => void
}

export function PrivacyOrderFormDialog({ base, order, open, onClose }: Props) {
  const { labelOf } = useMeta()
  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={order ? `${labelOf('orderDirections', order.direction)} ${labelOf('orderTypes', order.orderType)} 주문 수정` : '주문 추가'}
      description={`${describeBase(base)}. ${order ? '가격, 수량을 입력하세요.' : '방향, 유형, 가격, 수량을 입력하세요.'}`}
    >
      {(close) => <PrivacyOrderForm baseId={base.id} order={order} onDone={close} />}
    </FormDialog>
  )
}

function PrivacyOrderForm({ baseId, order, onDone }: { baseId: string; order?: AdminPrivacyOrder; onDone: () => void }) {
  const addMutation = $api.useMutation('post', '/api/admin/privacy-trade-bases/{baseId}/orders')
  const updateMutation = $api.useMutation('patch', '/api/admin/privacy-trade-bases/{baseId}/orders/{orderId}')
  const mutation = eitherMutation(
    !!order,
    addMutation, ({ create }: { create: AdminPrivacyOrderCreateRequest; update: AdminPrivacyOrderUpdateRequest }) => ({ body: create, params: { path: { baseId } } }),
    updateMutation, ({ update }) => ({ body: update, params: { path: { baseId, orderId: order?.id ?? '' } } }),
  )
  const form = useAppForm({
    schema: privacyOrderSchema,
    defaultValues: order
      ? { direction: order.direction, orderType: order.orderType, price: String(order.price), quantity: order.quantity == null ? '' : String(order.quantity) }
      : newOrderDraft(),
    mutation,
    toPayload: (v) => {
      const { price, quantity, ...create } = toOrderRequest(v)
      return { create: { ...create, price, quantity }, update: { price, quantity } }
    },
    successMessage: order ? '주문을 수정했습니다' : '주문을 추가했습니다',
    onDone,
  })
  return (
    <form onSubmit={form.submit} className="space-y-4 py-2">
      <PrivacyOrderFields control={form.control as unknown as Control<FieldValues>} showKind={!order} disabled={form.isPending} />
      <FormActions sticky="dialog" form={form} label={order ? '저장' : '추가'} onCancel={onDone} />
    </form>
  )
}
