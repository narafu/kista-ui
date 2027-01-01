'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { strategyTypeShort } from '@domains/strategy/model/badges'
import type { AdminAccount, AdminStrategy } from '@domains/admin/model/types'
import { Badge } from '@shared/ui/Badge'
import { IconButton } from '@shared/ui/IconButton'
import { Surface } from '@shared/ui/Surface'
import { TableHeadCell, evenColumnsClass } from '@shared/ui/TableHeadCell'
import { TableDataCell } from '@shared/ui/TableDataCell'
import { cn } from '@shared/lib/utils'
import { fmtMoneyOrDash } from '@shared/lib/format/money'
import { fmtShares } from '@shared/lib/format/number'
import type { Currency } from '@shared/lib/api-schema'

const HEAD_CLASS = 'whitespace-nowrap'
// 금액 열이 증권사 잔고가 아니라 전략 원장 값임을 알리는 보조 라벨. 사용자 계좌 상세의 "전략 기준"과 같은 값이다
const LEDGER_BASIS = '원장 기준'
const LEDGER_BASIS_CLASS = 'text-[11px] font-medium normal-case tracking-normal text-muted-foreground'
// 펼친 전략 줄 — 계좌 표의 줄이라 계좌 열을 그대로 쓴다. 라벨은 작게, 값은 계좌 줄보다 한 단계 작게
const DETAILS_HEAD_CLASS = 'pt-2.5 pb-1 text-[11px] lg:text-[11px] font-medium normal-case tracking-normal text-muted-foreground'
const DETAILS_CELL_CLASS = 'py-2 text-[13px]'
const DETAILS_NUMBER_CLASS = cn(DETAILS_CELL_CLASS, 'tabular-nums whitespace-nowrap')

// 이름 배지는 상태와 상관없이 같은 모양이다 — 상태는 사용자 화면 StrategyCard처럼 별도 배지로 보인다
function StrategyNameBadge({ strategy }: { strategy: AdminStrategy }) {
  return <Badge tone="brand" size="sm">{strategyTypeShort(strategy.type)}-{strategy.ticker}</Badge>
}

// 운영중은 흐린 글자, 그 외는 회색 배지. 종료는 메타 라벨이 길어 접힌 행의 "종료 N개"와 같은 말로 줄인다
function StrategyStatus({ strategy }: { strategy: AdminStrategy }) {
  const { labelOf } = useMeta()
  if (strategy.status === 'ACTIVE') return <span className="text-muted-foreground whitespace-nowrap">{labelOf('strategyStatuses', strategy.status)}</span>
  return <Badge tone="neutral" size="sm">{strategy.status === 'ARCHIVED' ? '종료' : labelOf('strategyStatuses', strategy.status)}</Badge>
}

// 거래 화면은 사용자·계좌·전략 필터를 URL로 받는다 — 기간은 넘기지 않고 거래 화면 기본값을 쓴다
function tradesHref(account: AdminAccount, strategy: AdminStrategy): string {
  const params = new URLSearchParams({ user: account.userId, account: account.id, strategy: strategy.id })
  return `/admin/trades?${params.toString()}`
}

// 모바일 카드의 전략 배지 링크 — 접힌 행의 배지와 똑같이 생겨 hover가 없는 터치 화면에서도 링크로 보이도록 밑줄 친 "거래 내역"을 늘 보인다
// 배지와 글자를 한 링크로 묶어 줄바꿈 없이 한 덩어리로 둔다. {' '}은 링크 이름("I-SOXL 거래 내역")의 띄어쓰기용
function StrategyTradesLink({ account, strategy }: { account: AdminAccount; strategy: AdminStrategy }) {
  return (
    <Link
      href={tradesHref(account, strategy)}
      className="group inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap lg:min-h-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <StrategyNameBadge strategy={strategy} />{' '}
      <span className="text-xs font-medium text-brand-fg-soft underline underline-offset-4 transition-colors group-hover:text-foreground">
        거래 내역
      </span>
    </Link>
  )
}

// PC 펼친 표의 거래 링크 — 전략 이름은 앞 열 배지로 보이므로 글자만 둔다. 링크 이름에는 전략을 넣어 행마다 갈리게 한다
function TradesTextLink({ account, strategy }: { account: AdminAccount; strategy: AdminStrategy }) {
  return (
    <Link
      href={tradesHref(account, strategy)}
      aria-label={`${strategyTypeShort(strategy.type)}-${strategy.ticker} 거래 내역`}
      className="whitespace-nowrap rounded-md text-xs font-medium text-brand-fg-soft underline underline-offset-4 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
    >
      거래 내역
    </Link>
  )
}

// 금액 열 머리 — 열 이름 아래에 "원장 기준"을 작게 붙인다. {' '}은 열 이름("예수금 원장 기준")의 띄어쓰기용
function LedgerHeadLabel({ label }: { label: string }) {
  return (
    <span className="inline-flex flex-col items-center leading-tight">
      {label}{' '}
      <span className={cn('mt-0.5', LEDGER_BASIS_CLASS)}>{LEDGER_BASIS}</span>
    </span>
  )
}

// 계좌 통화 — 원장이 없으면(이 목록 외 응답) 달러로 본다
function currencyOf(account: AdminAccount): Currency {
  return account.ledger?.currency ?? 'USD'
}

function statusRank(status: AdminStrategy['status']): number {
  if (status === 'ACTIVE') return 0
  return status === 'ARCHIVED' ? 2 : 1
}

// 운영중 → 일시중지 → 종료 순. sort는 안정 정렬이라 같은 상태 안에서는 서버 순서가 지켜진다
function sortByStatus(strategies: AdminStrategy[]): AdminStrategy[] {
  return [...strategies].sort((a, b) => statusRank(a.status) - statusRank(b.status))
}

// 종료 전략은 계좌 합계에 들지 않아 원장 값이 있어도 금액을 보이지 않는다
function shownLedger(strategy: AdminStrategy): AdminStrategy['ledger'] {
  return strategy.status === 'ARCHIVED' ? null : strategy.ledger
}

export function AdminAccountsTable({ accounts }: { accounts: AdminAccount[] }) {
  // 펼침은 그 순간만 의미 있는 상태라 URL에 두지 않는다
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <Surface size="flush" className="overflow-hidden">
      <ul aria-label="계좌 목록" className="m-0 list-none divide-y p-0 lg:hidden">
        {accounts.map((acc) => (
          <AccountCard key={acc.id} account={acc} open={expanded.has(acc.id)} onToggle={() => toggle(acc.id)} />
        ))}
      </ul>
      <div className="hidden overflow-x-auto lg:block scroll-cue-x" role="region" aria-label="계좌 목록 표" tabIndex={0}>
        <table className={cn('min-w-[880px] w-full text-sm', evenColumnsClass(7))}>
          <thead className="bg-muted/50 border-b border-border">
            <tr>
              <TableHeadCell className="w-px px-2"><span className="sr-only">펼치기</span></TableHeadCell>
              <TableHeadCell className={HEAD_CLASS}>소유자</TableHeadCell>
              <TableHeadCell className={HEAD_CLASS}>계좌명</TableHeadCell>
              <TableHeadCell className={HEAD_CLASS}>증권사</TableHeadCell>
              <TableHeadCell className={HEAD_CLASS}>계좌번호</TableHeadCell>
              {/* 합계는 종료 전략을 뺀 원장 기준 — 사용자 계좌 상세 "전략 기준"과 같은 값 */}
              <TableHeadCell className={HEAD_CLASS} numeric><LedgerHeadLabel label="예수금" /></TableHeadCell>
              <TableHeadCell className={HEAD_CLASS} numeric><LedgerHeadLabel label="평가금" /></TableHeadCell>
              <TableHeadCell className={HEAD_CLASS}>전략</TableHeadCell>
            </tr>
          </thead>
          {/* 계좌마다 tbody를 따로 둔다 — 펼친 전략 줄이 같은 표의 줄이라 열이 계좌 줄과 늘 맞는다 */}
          {accounts.map((acc) => (
            <AccountRows key={acc.id} account={acc} open={expanded.has(acc.id)} onToggle={() => toggle(acc.id)} />
          ))}
        </table>
      </div>
    </Surface>
  )
}

interface AccountItemProps {
  account: AdminAccount
  open: boolean
  onToggle: () => void
}

function accountNameOf(account: AdminAccount): string {
  return [account.ownerNickname, account.nickname, account.accountNoMasked].filter(Boolean).join(' ')
}

// 접힌 상태의 전략 요약. 종료 전략은 계좌 합계에서 빠지므로 배지 없이 개수로만 보인다.
// 배지는 링크가 아니다 — 펼치기와 겹치지 않게 링크는 펼친 영역에만 둔다
// 일시중지 배지는 이름 앞에 붙여 한 묶음(gap-1)으로 두고, 전략 사이 간격(gap-x-3)은 그보다 넓혀 어느 상태가 어느 전략의 것인지 갈리게 한다
function StrategyBadges({ strategies, className }: { strategies: AdminStrategy[]; className?: string }) {
  const live = strategies.filter((s) => s.status !== 'ARCHIVED')
  const archivedCount = strategies.length - live.length
  return (
    <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1', className)}>
      {live.map((s) => (
        <span key={s.id} className="inline-flex items-center gap-1 whitespace-nowrap">
          {s.status !== 'ACTIVE' && <StrategyStatus strategy={s} />}
          <StrategyNameBadge strategy={s} />
        </span>
      ))}
      {archivedCount > 0 && <span className="text-xs text-muted-foreground whitespace-nowrap">종료 {archivedCount}개</span>}
    </div>
  )
}

function CardField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>{' '}
      <dd className="mt-0.5 break-words tabular-nums">{children}</dd>
    </div>
  )
}

// 모바일 카드 — 펼친 내용(전략별 금액)이 있어 DataList 대신 직접 그린다. 생김새는 DataList 카드와 맞춘다
function AccountCard({ account: acc, open, onToggle }: AccountItemProps) {
  const { labelOf } = useMeta()
  const strategies = sortByStatus(acc.strategies)
  const expandable = strategies.length > 0
  const detailsId = `admin-account-${acc.id}-strategies-mobile`
  const currency = currencyOf(acc)
  return (
    <li className="space-y-3 p-4 text-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 break-words font-semibold">{acc.ownerNickname ?? '-'} <span className="font-normal text-muted-foreground">{acc.nickname || '-'}</span></p>
        {expandable && (
          <IconButton className="-my-2 -mr-2" onClick={onToggle} aria-expanded={open} aria-controls={open ? detailsId : undefined} aria-label={`${accountNameOf(acc)} 전략별 금액`}>
            {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
          </IconButton>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        <CardField label="증권사">{acc.broker ? labelOf('brokers', acc.broker) : '-'}</CardField>
        <CardField label="계좌번호"><span className="font-mono text-muted-foreground">{acc.accountNoMasked || '-'}</span></CardField>
      </dl>
      {/* 금액은 원장 기준 묶음으로 따로 둔다 — 사용자 계좌 상세의 "전략 기준" 묶음과 같은 모양 */}
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted-foreground">{LEDGER_BASIS}</p>
        <dl className="grid grid-cols-2 gap-x-4">
          <CardField label="예수금">{fmtMoneyOrDash(acc.ledger?.deposit, currency)}</CardField>
          <CardField label="평가금">{fmtMoneyOrDash(acc.ledger?.evaluation, currency)}</CardField>
        </dl>
      </div>
      {expandable && <StrategyBadges strategies={strategies} />}
      {open && expandable && (
        <ul id={detailsId} aria-label="전략별 금액" className="m-0 list-none divide-y rounded-lg border border-border bg-muted/10 p-0">
          {strategies.map((s) => {
            const ledger = shownLedger(s)
            return (
              <li key={s.id} className="space-y-2 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <StrategyTradesLink account={acc} strategy={s} />
                  <StrategyStatus strategy={s} />
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                  <CardField label="보유">{ledger ? fmtShares(ledger.holdings) : '-'}</CardField>
                  <CardField label="평단가">{fmtMoneyOrDash(ledger?.avgPrice, currency)}</CardField>
                  <CardField label="예수금">{fmtMoneyOrDash(ledger?.deposit, currency)}</CardField>
                  <CardField label="평가금">{fmtMoneyOrDash(ledger?.evaluation, currency)}</CardField>
                </dl>
              </li>
            )
          })}
        </ul>
      )}
    </li>
  )
}

function AccountRows({ account: acc, open, onToggle }: AccountItemProps) {
  const { labelOf } = useMeta()
  const strategies = sortByStatus(acc.strategies)
  // 전략이 없으면 펼칠 내용이 없어 버튼도 행 클릭도 두지 않는다
  const expandable = acc.strategies.length > 0
  const detailsId = `admin-account-${acc.id}-strategies`

  return (
    <>
      {/* 표 기본 스타일이 border-collapse라 첫 계좌의 위 선은 머리 아래 선과 겹친다 */}
      <tbody className="border-t border-border">
        <tr
          className={cn('hover:bg-muted/30 transition-colors', expandable && 'cursor-pointer', open && expandable && 'bg-muted/30 hover:bg-muted/45')}
          onClick={expandable ? onToggle : undefined}
        >
          <TableDataCell className="px-2 py-3 text-muted-foreground">
            {expandable && (
              // 행 높이를 키우지 않도록 IconButton 기본 44px 대신 32px로 줄인다 — 행 전체 클릭으로도 펼쳐져 터치 영역은 그 이상이다
              <IconButton
                className="-my-1 size-8"
                onClick={(e) => { e.stopPropagation(); onToggle() }}
                aria-expanded={open}
                aria-controls={open ? detailsId : undefined}
                aria-label={`${accountNameOf(acc)} 전략별 금액`}
              >
                {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
              </IconButton>
            )}
          </TableDataCell>
          <TableDataCell className="font-medium whitespace-nowrap">{acc.ownerNickname ?? '-'}</TableDataCell>
          <TableDataCell className="whitespace-nowrap">{acc.nickname || '-'}</TableDataCell>
          <TableDataCell className="text-muted-foreground whitespace-nowrap">{acc.broker ? labelOf('brokers', acc.broker) : '-'}</TableDataCell>
          {/* 서버가 이미 마스킹해 내려주는 번호라 공개 토글이 없다 */}
          <TableDataCell className="text-muted-foreground font-mono">{acc.accountNoMasked || '-'}</TableDataCell>
          <TableDataCell className="tabular-nums whitespace-nowrap">{fmtMoneyOrDash(acc.ledger?.deposit, currencyOf(acc))}</TableDataCell>
          <TableDataCell className="tabular-nums whitespace-nowrap">{fmtMoneyOrDash(acc.ledger?.evaluation, currencyOf(acc))}</TableDataCell>
          <TableDataCell>
            {expandable ? (
              <StrategyBadges strategies={strategies} className="justify-center" />
            ) : (
              <span className="text-muted-foreground">-</span>
            )}
          </TableDataCell>
        </tr>
      </tbody>
      {open && expandable && (
        // role="table"로 접근성 트리에서만 별도 표로 가른다. 한 표로 두면 브라우저가 같은 열의 머리 칸을 위아래 구분 없이 모두 붙여,
        // 다른 계좌 칸에 전략 줄 라벨이, 전략 칸에 계좌 표 머리가 함께 읽힌다(Chromium은 headers 속성을 반영하지 않는다)
        <tbody id={detailsId} role="table" aria-label={`전략별 ${LEDGER_BASIS} 금액`} className="bg-muted/15">
          <StrategyLedgerRows account={acc} strategies={strategies} />
        </tbody>
      )}
    </>
  )
}

// 펼치기 열 자리의 세로선 — 전략 줄이 위 계좌에 딸린 줄임을 보인다
function GuideCell() {
  return (
    <td className="relative p-0">
      <span aria-hidden className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-brand-fg-soft/25" />
    </td>
  )
}

// 전략별 최신 원장. 합계 행은 두지 않는다 — 계좌 줄의 예수금·평가금이 합계다.
// 계좌 표의 줄이라 예수금·평가금이 계좌 합계와 같은 열에 온다. 전략 이름을 맨 앞에, 거래 링크를 계좌 표의 전략 열 자리에 둔다.
// 라벨 줄의 칸은 scope="col" 머리 칸이다. 감싸는 tbody가 role="table"이라 이 전략 줄에만 걸린다
function StrategyLedgerRows({ account, strategies }: { account: AdminAccount; strategies: AdminStrategy[] }) {
  const currency = currencyOf(account)
  return (
    <>
      <tr>
        <GuideCell />
        <TableHeadCell scope="col" className={DETAILS_HEAD_CLASS}>전략</TableHeadCell>
        <TableHeadCell scope="col" className={DETAILS_HEAD_CLASS}>상태</TableHeadCell>
        <TableHeadCell scope="col" numeric className={DETAILS_HEAD_CLASS}>보유</TableHeadCell>
        <TableHeadCell scope="col" numeric className={DETAILS_HEAD_CLASS}>평단가</TableHeadCell>
        <TableHeadCell scope="col" numeric className={DETAILS_HEAD_CLASS}>예수금</TableHeadCell>
        <TableHeadCell scope="col" numeric className={DETAILS_HEAD_CLASS}>평가금</TableHeadCell>
        <TableHeadCell scope="col" className={DETAILS_HEAD_CLASS}><span className="sr-only">거래</span></TableHeadCell>
      </tr>
      {strategies.map((s) => {
        const ledger = shownLedger(s)
        return (
          <tr key={s.id} className="border-t border-border/60">
            <GuideCell />
            <TableDataCell className={DETAILS_CELL_CLASS}>
              <StrategyNameBadge strategy={s} />
            </TableDataCell>
            <TableDataCell className={DETAILS_CELL_CLASS}>
              <StrategyStatus strategy={s} />
            </TableDataCell>
            <TableDataCell className={DETAILS_NUMBER_CLASS}>{ledger ? fmtShares(ledger.holdings) : '-'}</TableDataCell>
            <TableDataCell className={DETAILS_NUMBER_CLASS}>{fmtMoneyOrDash(ledger?.avgPrice, currency)}</TableDataCell>
            <TableDataCell className={DETAILS_NUMBER_CLASS}>{fmtMoneyOrDash(ledger?.deposit, currency)}</TableDataCell>
            <TableDataCell className={DETAILS_NUMBER_CLASS}>{fmtMoneyOrDash(ledger?.evaluation, currency)}</TableDataCell>
            <TableDataCell className={DETAILS_CELL_CLASS}>
              <TradesTextLink account={account} strategy={s} />
            </TableDataCell>
          </tr>
        )
      })}
    </>
  )
}
