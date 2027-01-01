'use client'

import { flushSync } from 'react-dom'

import { Button } from '@/components/ui/button'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { fmtUsd } from '@shared/lib/format/money'
import { groupByDirection, isFoldable, type OrderGroup } from './orderFolding'
import { OrderRows } from './OrderRows'

type Props = Omit<React.ComponentProps<typeof OrderRows>, 'grouped'> & {
  /** 펼침 상태는 카드가 갖는다 — 접힌 목록뿐이면 카드 머리의 정렬을 감춘다 */
  expanded: boolean
  onToggle: () => void
}

/** 주문 목록 — 많으면 방향별 건수·가격 범위와 현재가에 가까운 몇 건만 보이고 나머지는 펼쳐 본다 */
export function OrderList({ expanded, onToggle, ...rows }: Props) {
  const foldable = isFoldable(rows.orders)

  function handleToggle(e: React.MouseEvent<HTMLElement>) {
    const button = e.currentTarget
    flushSync(onToggle)
    // 접으면 위쪽이 크게 줄어 보던 곳이 화면 밖으로 밀린다 — 버튼 자리로 맞춘다
    if (expanded) button.scrollIntoView({ block: 'nearest' })
  }

  return (
    <>
      {/* 모두 보일 때는 건수가 기준을 넘나들어도 같은 자리에 그린다 — 행이 다시 만들어지면 열린 취소 다이얼로그가 닫힌다 */}
      {!foldable || expanded ? <OrderRows {...rows} /> : groupByDirection(rows.orders).map((group) => (
        <section key={group.direction} className="border-border not-first:border-t">
          <GroupHeader group={group} />
          <OrderRows {...rows} orders={group.nearest} grouped />
        </section>
      ))}
      {foldable && (
        <div className="border-t border-border px-4 py-1.5 text-center">
          <Button type="button" variant="ghost" size="sm" aria-expanded={expanded} onClick={handleToggle}>
            {expanded ? '접기' : `전체 ${rows.orders.length}건 보기`}
          </Button>
        </div>
      )}
    </>
  )
}

function GroupHeader({ group: { direction, count, priceRange } }: { group: OrderGroup<unknown> }) {
  const { labelOf } = useMeta()
  return (
    <h3 className="flex items-center justify-between gap-2 bg-muted/50 max-lg:border-b max-lg:border-border px-4 py-2 text-sm font-semibold">
      {labelOf('orderDirections', direction)} {count}건
      {priceRange && <span className="font-normal text-muted-foreground tabular-nums">${fmtUsd(priceRange.near)} ~ ${fmtUsd(priceRange.far)}</span>}
    </h3>
  )
}
