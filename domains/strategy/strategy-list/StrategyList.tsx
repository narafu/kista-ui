import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { StrategyCard } from '@domains/strategy/strategy-card/StrategyCard'
import { NewStrategyButton } from '@domains/strategy/create-strategy/NewStrategyButton'
import { EmptyState } from '@shared/ui/EmptyState'
import { LoadingRow } from '@shared/ui/LoadingRow'
import type { Strategy } from '@domains/strategy/model/types'
import { SectionError } from '@shared/ui/SectionError'

interface Props {
  accountId: string
  /** undefined면 아직 조회 전(또는 실패) — 빈 목록 안내와 구분한다 */
  strategies: Strategy[] | undefined
  isError?: boolean
  error?: unknown
}

export function StrategyList({ accountId, strategies, isError = false, error }: Props) {
  return (
    <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
      <div className="px-4 pb-3">
        <div className="flex items-center justify-between">
          <SectionTitle>전략</SectionTitle>
          <NewStrategyButton accountId={accountId} />
        </div>
      </div>
      <div className="px-4">
        {!strategies && isError ? (
          <SectionError frame="inset" message="전략 목록을 불러오지 못했습니다." error={error} />
        ) : !strategies ? (
          <LoadingRow />
        ) : strategies.length === 0 ? (
          <EmptyState variant="text" message={`등록된 전략이 없습니다.\n종목당 1개씩, 여러 전략을 등록할 수 있습니다.`} />
        ) : (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 md:gap-3 xl:grid-cols-1 2xl:grid-cols-2">
            {strategies.map((s) => (
              <StrategyCard key={s.id} accountId={accountId} strategy={s} />
            ))}
          </div>
        )}
      </div>
    </Surface>
  )
}
