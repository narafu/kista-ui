import { fmtQuantity, fmtShares } from '@shared/lib/format/number'

// 체결 수량이 있으면 체결/주문 수량, 없거나 0이면(장중 취소 후 미체결 포함) 주문 수량
export function OrderQuantity({ o }: { o: { quantity: number; filledQuantity?: number | null } }) {
  if (!o.filledQuantity) return <>{fmtShares(o.quantity)}</>
  return (
    <span>
      {o.filledQuantity === o.quantity
        ? <span className="font-medium">{fmtShares(o.filledQuantity)}</span>
        : <><span className="font-medium">{fmtQuantity(o.filledQuantity)}</span><span className="text-muted-foreground text-xs">/{fmtShares(o.quantity)}</span></>}
    </span>
  )
}
