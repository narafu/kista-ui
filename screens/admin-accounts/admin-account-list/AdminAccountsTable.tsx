'use client'

import { useMeta } from '@domains/meta/providers/MetaProvider'
import { strategyStatusAccent, strategyTypeShort } from '@domains/strategy/model/badges'
import type { AdminAccount, AdminStrategy } from '@domains/admin/model/types'
import { Badge } from '@shared/ui/Badge'
import { TableHeadCell, evenColumnsClass } from '@shared/ui/TableHeadCell'
import { TableDataCell } from '@shared/ui/TableDataCell'
import { cn } from '@shared/lib/utils'
import { fmtMoneyOrDash, fmtShares } from '@shared/lib/format'
import type { Currency } from '@shared/lib/api-schema'

const HEAD_CLASS = 'whitespace-nowrap'

function StrategyBadge({ strategy, statusLabel }: { strategy: AdminStrategy; statusLabel: string }) {
  const color = strategyStatusAccent(strategy.status)
  return (
    <Badge tone='none' size='sm' className="border bg-muted/40 font-bold" style={{ borderColor: color, color }}>
      {strategyTypeShort(strategy.type)}-{strategy.ticker}
      {strategy.status !== 'ACTIVE' && ` · ${statusLabel}`}
    </Badge>
  )
}

// 계좌 통화 — 원장이 없으면(이 목록 외 응답) 달러로 본다
function currencyOf(account: AdminAccount): Currency {
  return account.ledger?.currency ?? 'USD'
}

// 전략 한 줄 — 배지 옆에 최신 원장(보유·평단가·예수금·평가금). 원장이 없는 응답이면 배지만.
// 종료 전략은 계좌 합계에서 빠지므로 원장 줄 없이 배지만 그린다(합계와 전략 줄의 예수금이 어긋나 보이지 않게)
function StrategyLine({ strategy, statusLabel, currency }: { strategy: AdminStrategy; statusLabel: string; currency: Currency }) {
  const ledger = strategy.status === 'ARCHIVED' ? null : strategy.ledger
  return (
    <li className="flex items-center justify-center gap-x-2">
      <StrategyBadge strategy={strategy} statusLabel={statusLabel} />
      {ledger && (
        <span className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
          {fmtShares(ledger.holdings)} · 평단가 {fmtMoneyOrDash(ledger.avgPrice, currency)} · 예수금 {fmtMoneyOrDash(ledger.deposit, currency)} · 평가금 {fmtMoneyOrDash(ledger.evaluation, currency)}
        </span>
      )}
    </li>
  )
}

export function AdminAccountsTable({ accounts }: { accounts: AdminAccount[] }) {
  const { labelOf } = useMeta()

  return (
    <div className="rounded-xl border border-border overflow-x-auto" role="region" aria-label="계좌 목록" tabIndex={0}>
      <table className={cn('min-w-[1080px] w-full text-sm', evenColumnsClass(7))}>
        <thead className="bg-muted/50 border-b border-border">
          <tr>
            <TableHeadCell className={HEAD_CLASS}>소유자</TableHeadCell>
            <TableHeadCell className={HEAD_CLASS}>계좌명</TableHeadCell>
            <TableHeadCell className={HEAD_CLASS}>증권사</TableHeadCell>
            <TableHeadCell className={HEAD_CLASS}>계좌번호</TableHeadCell>
            {/* 합계는 종료 전략을 뺀 원장 기준 — 사용자 계좌 상세 "전략 기준"과 같은 값 */}
            <TableHeadCell className={HEAD_CLASS} numeric>예수금</TableHeadCell>
            <TableHeadCell className={HEAD_CLASS} numeric>평가금</TableHeadCell>
            {/* 전략·원장 줄은 균등 폭보다 넓어 내용 폭을 유지한다 */}
            <TableHeadCell className={HEAD_CLASS}>전략</TableHeadCell>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {accounts.map((acc) => (
            <tr key={acc.id} className="hover:bg-muted/30 transition-colors">
              <TableDataCell className="font-medium">{acc.ownerNickname ?? '-'}</TableDataCell>
              <TableDataCell className="whitespace-nowrap">{acc.nickname || '-'}</TableDataCell>
              <TableDataCell className="text-muted-foreground">{acc.broker ? labelOf('brokers', acc.broker) : '-'}</TableDataCell>
              {/* 서버가 이미 마스킹해 내려주는 번호라 공개 토글이 없다 */}
              <TableDataCell className="text-muted-foreground font-mono">{acc.accountNoMasked || '-'}</TableDataCell>
              <TableDataCell className="tabular-nums whitespace-nowrap">{fmtMoneyOrDash(acc.ledger?.deposit, currencyOf(acc))}</TableDataCell>
              <TableDataCell className="tabular-nums whitespace-nowrap">{fmtMoneyOrDash(acc.ledger?.evaluation, currencyOf(acc))}</TableDataCell>
              <TableDataCell>
                {acc.strategies.length > 0 ? (
                  <ul className="flex flex-col gap-1">
                    {acc.strategies.map((s) => (
                      <StrategyLine key={s.id} strategy={s} statusLabel={labelOf('strategyStatuses', s.status)} currency={currencyOf(acc)} />
                    ))}
                  </ul>
                ) : (
                  <span className="text-muted-foreground">-</span>
                )}
              </TableDataCell>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
