'use client'

import { useEffect, useId, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { Menu } from '@base-ui/react/menu'
import { MoreHorizontal } from 'lucide-react'

import { $api } from '@shared/api/client'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { actionState } from '@domains/strategy/model/actionState'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import type { CapitalKind } from '@domains/strategy/adjust-capital/CapitalForm'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { StrategyDetail } from './StrategyDetail'
import { DcaStrategyDetail } from './DcaStrategyDetail'

// 폼·검증 코드(zod)를 첫 화면 코드에서 뺀다
const loadCapitalDialog = () => import('@domains/strategy/adjust-capital/CapitalDialog').then((m) => m.CapitalDialog)
const CapitalDialog = dynamic(loadCapitalDialog, { ssr: false })

interface Props {
  accountId: string
  strategyId: string
}

export function StrategyDetailContent({ accountId, strategyId }: Props) {
  const { labelOf } = useMeta()
  const { data: account } = $api.useSuspenseQuery('get', '/api/accounts/{id}', { params: { path: { id: accountId } } })
  const { data: strategy } = $api.useSuspenseQuery('get', '/api/trading-cycles/{id}', { params: { path: { id: strategyId } } })

  // 닫히는 동안에도 제목·본문이 바뀌지 않게 마지막 종류를 남겨 둔다. 처음 열 때까지는 null — 열지도 않은 다이얼로그 코드를
  // 못 받았다고 화면 전체가 오류로 바뀌지 않게 한다(dynamic은 받기 실패를 오류 경계로 던진다)
  const [capital, setCapital] = useState<{ kind: CapitalKind; open: boolean } | null>(null)
  // 화면이 뜬 뒤 미리 받아 두어 바로 열리게 한다. 실패하면 열 때 다시 받는다
  useEffect(() => { loadCapitalDialog().catch(() => {}) }, [])

  const currency = 'USD'
  // 서버 판정(allowed/blocked/미지원)을 그대로 따른다 — blocked는 비활성 + 사유를 접근 가능한 설명으로 연결
  type ActionState = ReturnType<typeof actionState>
  const resetVr = actionState(strategy, 'RESET_VR')
  const inject = actionState(strategy, 'INJECT_CAPITAL')
  const withdraw = actionState(strategy, 'WITHDRAW_CAPITAL')
  // VR은 재설정 화면이 수정을 대신하고(밴드·주기·램프만), 투자금 추가·인출은 다른 유형과 같은 버튼·CapitalForm을 쓴다. DCA는 전용 행위 코드를 따르고, INFINITE·PRIVACY는 코드가 없어 보관 사유만 본다
  // (EDIT_SEED는 보유가 있으면 막히지만 수정 화면의 연속 사이클 설정은 바꿀 수 있다)
  const edit: ActionState = strategy.type === 'VR' ? { kind: 'hidden' }
    : strategy.type === 'DCA' ? actionState(strategy, 'EDIT_DCA_CONFIG')
    : strategy.blockedActions.some((b) => b.reasonCode === 'ARCHIVED') ? { kind: 'blocked', reasonCode: 'ARCHIVED' }
    : { kind: 'allowed' }
  const base = `/accounts/${accountId}/strategies/${strategyId}`
  const reasonOf = (code: string) => labelOf('strategyActionBlockReasons', code)

  // 주 행동은 투자금 추가 하나(brand-soft), 나머지는 더보기 메뉴로 모은다 — 막힌 항목은 메뉴 안에서 사유와 함께 비활성
  const menuEntry = (key: string, state: ActionState, label: string, enabled: { onSelect: () => void } | { href: string }): ActionMenuEntry[] =>
    state.kind === 'hidden' ? []
      : state.kind === 'blocked' ? [{ key, label, disabledReason: reasonOf(state.reasonCode) }]
      : [{ key, label, ...enabled }]
  const menuEntries = [
    ...menuEntry('withdraw', withdraw, '투자금 인출', { onSelect: () => setCapital({ kind: 'withdraw', open: true }) }),
    ...menuEntry('edit', edit, '수정', { href: `${base}/edit` }),
    ...menuEntry('reset-vr', resetVr, 'VR 재설정', { href: `${base}/reconfigure-vr` }),
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={account.nickname}
        eyebrowHref={`/accounts/${accountId}`}
        title={strategy.ticker}
        titleSuffix={<span className="text-sm text-muted-foreground">{labelOf('strategyTypes', strategy.type)}</span>}
        actions={
          <div className="flex flex-col gap-1 sm:items-end">
            <div className="flex flex-wrap items-center gap-2">
              {inject.kind === 'allowed' && (
                <Button type="button" variant="brand-soft" size="sm" onClick={() => setCapital({ kind: 'inject', open: true })}>투자금 추가</Button>
              )}
              {inject.kind === 'blocked' && (
                <Button type="button" variant="brand-soft" size="sm" disabled focusableWhenDisabled aria-describedby="blocked-reason-inject">투자금 추가</Button>
              )}
              <ActionMenu entries={menuEntries} />
            </div>
            {inject.kind === 'blocked' && (
              // 시각 사용자에게도 사유를 보이되, aria-hidden으로 가려 aria-describedby 설명과 중복 낭독되지 않게 한다
              <span id="blocked-reason-inject" aria-hidden="true" className="text-xs text-muted-foreground">{reasonOf(inject.reasonCode)}</span>
            )}
          </div>
        }
      />

      {strategy.type === 'DCA'
        ? <DcaStrategyDetail accountId={accountId} broker={account.broker} strategy={strategy} />
        : <StrategyDetail accountId={accountId} broker={account.broker} strategy={strategy} />}

      {capital && (
        <CapitalDialog
          open={capital.open}
          onClose={() => setCapital({ ...capital, open: false })}
          kind={capital.kind}
          strategy={strategy}
          currency={currency}
        />
      )}
    </div>
  )
}

/**
 * 상세 화면 헤더의 "더보기" 메뉴 — 주 행동 버튼 하나 옆에 나머지 행동을 모은다(docs/agents/ui.md 버튼 위계).
 * 항목은 링크(href)·동작(onSelect)·막힘(disabledReason) 중 하나다. 막힌 항목은 메뉴 안에서 사유와 함께 비활성으로 보인다.
 */
type ActionMenuEntry =
  | { key: string; label: string; href: string }
  | { key: string; label: string; onSelect: () => void }
  | { key: string; label: string; disabledReason: string }

const ITEM_CLASS =
  'flex w-full cursor-default flex-col items-start gap-0.5 rounded-md px-2.5 py-2 text-left text-sm outline-none select-none data-highlighted:bg-muted data-disabled:cursor-not-allowed data-disabled:text-muted-foreground'

function ActionMenu({ entries, label = '더보기' }: { entries: ActionMenuEntry[]; label?: string }) {
  const idPrefix = useId()
  if (entries.length === 0) return null

  return (
    <Menu.Root>
      <Menu.Trigger className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
        <MoreHorizontal aria-hidden="true" />
        {label}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="isolate z-50">
          <Menu.Popup className="z-50 min-w-44 rounded-lg bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-border-strong outline-hidden dark:bg-secondary">
            {entries.map((entry) => {
              if ('href' in entry) {
                return (
                  <Menu.LinkItem key={entry.key} label={entry.label} className={ITEM_CLASS} render={<Link href={entry.href} />}>
                    {entry.label}
                  </Menu.LinkItem>
                )
              }
              if ('onSelect' in entry) {
                return (
                  <Menu.Item key={entry.key} label={entry.label} className={ITEM_CLASS} onClick={entry.onSelect}>
                    {entry.label}
                  </Menu.Item>
                )
              }
              const reasonId = `${idPrefix}-${entry.key}-reason`
              return (
                <Menu.Item key={entry.key} label={entry.label} className={ITEM_CLASS} disabled aria-describedby={reasonId}>
                  {entry.label}
                  {/* 이름에는 넣지 않고 설명으로만 읽힌다 */}
                  <span id={reasonId} aria-hidden="true" className="text-xs">{entry.disabledReason}</span>
                </Menu.Item>
              )
            })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
