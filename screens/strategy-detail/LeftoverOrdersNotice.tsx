import { Button } from '@/components/ui/button'
import { isMockBroker } from '@shared/lib/api-schema'
import { canRetryCancel, type LeftoverOrders } from './useLeftoverOrders'

interface Props {
  leftover: LeftoverOrders
  broker: string | undefined
  isCancelling: boolean
  /** 일시중지·재개·종료·취소 중 하나라도 진행 중이다 */
  blocked: boolean
  onRetry: () => void
}

/** 일시중지했지만 증권사에 주문이 남았다는 안내 — 체결될 수 있어 해결될 때까지 남겨 둔다 */
export function LeftoverOrdersNotice({ leftover, broker, isCancelling, blocked, onRetry }: Props) {
  const canRetry = canRetryCancel(leftover)
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-status-error-bg px-3 py-2.5">
      <p role="alert" className="min-w-0 text-sm text-status-error break-keep">
        {leftoverMessage(leftover, canRetry)} {isMockBroker(broker) ? '잠시 후 다시 시도해주세요.' : '증권사 앱에서 확인해주세요.'}
      </p>
      {/* 일시중지 때 이미 확인한 취소를 이어서 하는 것이라 확인 다이얼로그를 다시 띄우지 않는다 */}
      {canRetry && (
        <Button type="button" variant="outline" size="sm" className="shrink-0" disabled={blocked} focusableWhenDisabled onClick={onRetry}>
          {isCancelling ? '취소 중…' : '다시 취소'}
        </Button>
      )}
    </div>
  )
}

function leftoverMessage(leftover: LeftoverOrders, canRetry: boolean): string {
  if (leftover === 'unknown') return '주문이 모두 취소됐는지 확인하지 못했습니다.'
  const count = `취소하지 못한 주문이 ${leftover.failedCount}건 있습니다.`
  return canRetry ? count : `증권사 키가 만료·철회돼 ${count}`
}
