'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { $api } from '@shared/api/client'
import { fmtDate } from '@shared/lib/format'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { blockTriggerWhile } from '@shared/ui/blockTriggerWhile'
import { isSplitEditable, splitRatioText, type StockSplit } from './splitApplication'
import { StockSplitFormDialog } from './StockSplitFormDialog'

/** 확정·해제 버튼 — 목록과 반영 화면이 함께 쓴다. 서버가 거절하는 분할에는 그리지 않는다 */
export function StockSplitActions({ split }: { split: StockSplit }) {
  const [editing, setEditing] = useState(false)
  const [dismissing, setDismissing] = useState(false)
  const dismiss = $api.useMutation('patch', '/api/admin/stock-splits/{id}/dismiss', { meta: { invalidates: ['/api/admin/logs'] } })
  if (!isSplitEditable(split)) return null
  const dismissed = split.status === 'DISMISSED'
  const editLabel = dismissed ? '다시 확정' : splitRatioText(split) ? '수정' : '비율 확정'

  return (
    <div className="flex items-center gap-2 lg:justify-center">
      <Button type="button" variant="outline" size="sm" aria-label={`${split.ticker} ${editLabel}`} onClick={() => setEditing(true)}>
        {editLabel}
      </Button>
      <StockSplitFormDialog split={split} open={editing} onClose={() => setEditing(false)} />
      {!dismissed && <ConfirmDialog
        trigger={
          <button type="button" aria-label={`${split.ticker} 해제`} aria-disabled={dismiss.isPending} onClick={blockTriggerWhile(dismiss.isPending)} className={buttonVariants({ variant: 'destructive', size: 'sm' })}>
            해제
          </button>
        }
        open={dismissing}
        onOpenChange={setDismissing}
        title="주식분할을 해제하시겠습니까?"
        description={`${split.ticker} ${fmtDate(split.exDate)} 분할을 잘못 감지된 것으로 처리합니다. 이 분할로 막힌 주문이 다시 나갑니다. 실제 분할을 해제하면 환산하지 않은 원장으로 주문이 나갈 수 있습니다.${splitRatioText(split) ? ' 현재가가 전일 종가와 크게 다르면 해제해도 계속 막힐 수 있습니다.' : ''}`}
        confirmLabel="해제"
        mutation={dismiss}
        variables={{ params: { path: { id: split.id } } }}
        onSuccess={() => toast.success('주식분할을 해제했습니다')}
      />}
    </div>
  )
}
