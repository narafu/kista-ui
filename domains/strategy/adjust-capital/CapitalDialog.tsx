'use client'

import { FormDialog } from '@shared/ui/FormDialog'
import type { Currency } from '@shared/lib/api-schema'
import type { Strategy } from '@domains/strategy/model/types'
import { CapitalForm, type CapitalKind } from './CapitalForm'

const COPY = {
  inject: { title: '투자금 추가', description: '진행 중인 사이클에 예수금·주식을 추가합니다.' },
  withdraw: { title: '투자금 인출', description: '진행 중인 사이클에서 예수금·주식을 인출합니다.' },
} as const

interface Props {
  open: boolean
  onClose: () => void
  kind: CapitalKind
  strategy: Strategy
  currency: Currency
}

export function CapitalDialog({ open, onClose, kind, strategy, currency }: Props) {
  return (
    <FormDialog open={open} onClose={onClose} title={COPY[kind].title} description={COPY[kind].description}>
      {(close) => <CapitalForm key={kind} kind={kind} strategy={strategy} currency={currency} onDone={close} />}
    </FormDialog>
  )
}
