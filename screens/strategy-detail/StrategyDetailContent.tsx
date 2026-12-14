'use client'

import { useState } from 'react'

import { $api } from '@shared/api/client'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { actionState } from '@domains/strategy/model/actionState'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { CapitalForm, type CapitalKind } from '@domains/strategy/adjust-capital/CapitalForm'
import { FormDialog } from '@shared/ui/FormDialog'
import { Button } from '@/components/ui/button'
import { ActionMenu, type ActionMenuEntry } from '@shared/ui/ActionMenu'
import { StrategyDetail } from './StrategyDetail'
import { DcaStrategyDetail } from './DcaStrategyDetail'

const CAPITAL_DIALOG = {
  inject: { title: '투자금 추가', description: '진행 중인 사이클에 예수금을 추가합니다.' },
  withdraw: { title: '투자금 인출', description: '진행 중인 사이클에서 예수금을 인출합니다.' },
} as const
// VR은 주식도 옮기고 사이클을 새로 시작한다(폼 안 경고가 자세히 말한다)
const VR_CAPITAL_DESCRIPTION = { inject: '전략에 주식·예수금을 추가합니다.', withdraw: '전략에서 주식·예수금을 인출합니다.' } as const

interface Props {
  accountId: string
  strategyId: string
}

export function StrategyDetailContent({ accountId, strategyId }: Props) {
  const { labelOf } = useMeta()
  const { data: account } = $api.useSuspenseQuery('get', '/api/accounts/{id}', { params: { path: { id: accountId } } })
  const { data: strategy } = $api.useSuspenseQuery('get', '/api/trading-cycles/{id}', { params: { path: { id: strategyId } } })

  // 닫히는 동안에도 제목·본문이 바뀌지 않게 마지막 종류를 남겨 둔다
  const [capital, setCapital] = useState<{ kind: CapitalKind; open: boolean }>({ kind: 'inject', open: false })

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
  const menuEntry = (key: string, state: ActionState, label: string, enabled: Omit<ActionMenuEntry, 'key' | 'label'>): ActionMenuEntry[] =>
    state.kind === 'hidden' ? []
      : state.kind === 'blocked' ? [{ key, label, disabledReason: reasonOf(state.reasonCode) }]
      : [{ key, label, ...enabled } as ActionMenuEntry]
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

      <FormDialog
        open={capital.open}
        onClose={() => setCapital((c) => ({ ...c, open: false }))}
        title={CAPITAL_DIALOG[capital.kind].title}
        description={strategy.type === 'VR' ? VR_CAPITAL_DESCRIPTION[capital.kind] : CAPITAL_DIALOG[capital.kind].description}
      >
        {(close) => <CapitalForm key={capital.kind} kind={capital.kind} strategy={strategy} currency={currency} onDone={close} />}
      </FormDialog>
    </div>
  )
}
