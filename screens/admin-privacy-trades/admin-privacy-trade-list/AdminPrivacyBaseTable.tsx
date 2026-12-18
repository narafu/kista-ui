'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@shared/lib/utils'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { EmptyState } from '@shared/ui/EmptyState'
import { SectionError } from '@shared/ui/SectionError'
import { LoadMoreButton } from '@shared/ui/data-list/LoadMoreButton'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { PAGE_SIZE, type RangePreset } from '@shared/lib/date-range'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { TableHeadCell, evenColumnsClass } from '@shared/ui/TableHeadCell'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { $api } from '@shared/api/client'
import { privacyRangeParams } from '@domains/admin/privacy/model/range'
import { useAdminPrivacyBasesQuery } from '@domains/admin/privacy/hooks/useAdminPrivacyBasesQuery'
import { PrivacyBaseFormDialog } from './PrivacyBaseFormDialog'
import { PrivacyOrderFormDialog } from './PrivacyOrderFormDialog'
import { FragmentRow, MobileBaseCard, describeOrder } from './PrivacyBaseRows'

interface Props {
  // 기간 프리셋과 URL의 from/to — 서버 조회 조건(privacyRangeParams)으로 바꿔 보낸다
  range: RangePreset
  from?: string
  to?: string
}

export function AdminPrivacyBaseTable({ range, from, to }: Props) {
  const { labelOf } = useMeta()
  const { items: allBases, isLoading, isError, error, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } =
    useAdminPrivacyBasesQuery({ ...privacyRangeParams(range, from, to), size: PAGE_SIZE })
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [createOpen, setCreateOpen] = useState(false)
  // 서버 객체를 복사해 두면 뮤테이션 후 낡은 값이 남으므로 id만 보관하고 렌더 때 캐시에서 찾는다.
  // 대상이 캐시에서 사라지면 find가 undefined를 돌려줘 다이얼로그가 닫힌다.
  const [editBaseId, setEditBaseId] = useState<string | null>(null)
  const [editOrderRef, setEditOrderRef] = useState<{ baseId: string; orderId: string } | null>(null)
  const [addOrderBaseId, setAddOrderBaseId] = useState<string | null>(null)
  const [deleteOrderRef, setDeleteOrderRef] = useState<{ baseId: string; orderId: string } | null>(null)
  const deleteOrderMutation = $api.useMutation('delete', '/api/admin/privacy-trade-bases/{baseId}/orders/{orderId}')

  const findOrder = (ref: { baseId: string; orderId: string } | null) => {
    if (!ref) return undefined
    const order = allBases.find((b) => b.id === ref.baseId)?.orders.find((o) => o.id === ref.orderId)
    return order && { baseId: ref.baseId, order }
  }
  const editBase = allBases.find((b) => b.id === editBaseId)
  const editOrder = findOrder(editOrderRef)
  const deleteOrderTarget = findOrder(deleteOrderRef)
  const addOrderBase = allBases.find((b) => b.id === addOrderBaseId)
  // 기본('올해')·전체가 아닌 기간만 기간 조건으로 본다 — 서버 필터라 원본 유무는 모른다
  const isRangeFiltered = range !== 'ytd' && range !== 'all'

  const toggle = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  function handleDeleteOrder() {
    if (!deleteOrderTarget) return
    deleteOrderMutation.mutate(
      { params: { path: { baseId: deleteOrderTarget.baseId, orderId: deleteOrderTarget.order.id } } },
      {
        onSuccess: () => {
          toast.success('주문을 삭제했습니다')
          setDeleteOrderRef(null)
        },
      },
    )
  }

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <RefreshingStatus active={isPlaceholderData} />
        <div className="flex items-center gap-2">
          <Button type="button" variant="brand-soft" size="sm" className="gap-1.5" onClick={() => setCreateOpen(true)}>
          <Plus className="size-3.5" />
          매매표 등록
          </Button>
        </div>
      </div>

      {isError ? (
        <SectionError message="P 매매표를 불러오지 못했습니다." error={error} />
      ) : isLoading ? (
        <LoadingRow />
      ) : allBases.length === 0 ? (
        <EmptyState message={isRangeFiltered ? '선택한 기간에 매매표가 없습니다. 기간을 넓혀 보세요.' : 'P 매매표가 없습니다. 매매표 등록 버튼으로 추가할 수 있습니다.'} />
      ) : (
        <div aria-busy={isPlaceholderData}>
          {/* 위 차트 카드 제목(h2) 아래에 모바일 카드 h3이 이어 붙지 않도록 이 목록 자체의 제목을 둔다 */}
          <h2 className="sr-only">P 매매표 목록</h2>
          <div className="space-y-3 lg:hidden" data-testid="admin-privacy-mobile-list">
            {allBases.map((b) => {
              const open = expanded.has(b.id)
              return (
                <MobileBaseCard
                  key={b.id}
                  base={b}
                  open={open}
                  onToggle={() => toggle(b.id)}
                  onEditBase={() => setEditBaseId(b.id)}
                  onEditOrder={(order) => setEditOrderRef({ baseId: b.id, orderId: order.id })}
                  onAddOrder={() => setAddOrderBaseId(b.id)}
                  onDeleteOrder={(order) => setDeleteOrderRef({ baseId: b.id, orderId: order.id })}
                />
              )
            })}
          </div>

          <div className="hidden rounded-xl border border-border overflow-x-auto lg:block scroll-cue-x" role="region" aria-label="P 매매표 목록" tabIndex={0} data-testid="admin-privacy-desktop-table-wrap">
            <table className={cn('w-full text-sm min-w-[760px]', evenColumnsClass(7))} data-testid="admin-privacy-desktop-table">
              <thead className="bg-muted/50 border-b border-border">
                <tr>
                  <TableHeadCell className="w-px px-2"><span className="sr-only">펼치기</span></TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">날짜</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">종목</TableHeadCell>
                  <TableHeadCell numeric className="whitespace-nowrap">사이클 시작금액</TableHeadCell>
                  <TableHeadCell numeric className="whitespace-nowrap">평단가</TableHeadCell>
                  <TableHeadCell numeric className="whitespace-nowrap">보유</TableHeadCell>
                  <TableHeadCell numeric className="whitespace-nowrap">실현손익</TableHeadCell>
                  <TableHeadCell numeric className="whitespace-nowrap">주문</TableHeadCell>
                  <TableHeadCell className="w-px whitespace-nowrap"><span className="sr-only">수정</span></TableHeadCell>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {allBases.map((b) => {
                  const open = expanded.has(b.id)
                  return (
                    <FragmentRow
                      key={b.id}
                      base={b}
                      open={open}
                      onToggle={() => toggle(b.id)}
                      onEditBase={() => setEditBaseId(b.id)}
                      onEditOrder={(order) => setEditOrderRef({ baseId: b.id, orderId: order.id })}
                      onAddOrder={() => setAddOrderBaseId(b.id)}
                      onDeleteOrder={(order) => setDeleteOrderRef({ baseId: b.id, orderId: order.id })}
                    />
                  )
                })}
              </tbody>
            </table>
          </div>
          <LoadMoreButton hasMore={hasNextPage} isFetching={isFetchingNextPage} isError={isFetchNextPageError} onLoadMore={fetchNextPage} />
        </div>
      )}

      {createOpen && (
        <PrivacyBaseFormDialog open={createOpen} onClose={() => setCreateOpen(false)} />
      )}

      {editBase && (
        <PrivacyBaseFormDialog base={editBase} open onClose={() => setEditBaseId(null)} />
      )}

      {editOrder && (
        <PrivacyOrderFormDialog baseId={editOrder.baseId} order={editOrder.order} open onClose={() => setEditOrderRef(null)} />
      )}

      {addOrderBase && (
        <PrivacyOrderFormDialog baseId={addOrderBase.id} open onClose={() => setAddOrderBaseId(null)} />
      )}

      <ConfirmDialog
        open={deleteOrderTarget != null}
        onOpenChange={(next) => { if (!next) setDeleteOrderRef(null) }}
        title="주문 삭제"
        description={deleteOrderTarget ? `${describeOrder(deleteOrderTarget.order, labelOf)} 주문을 삭제합니다.` : ''}
        onConfirm={handleDeleteOrder}
        pending={deleteOrderMutation.isPending}
      />
    </>
  )
}
