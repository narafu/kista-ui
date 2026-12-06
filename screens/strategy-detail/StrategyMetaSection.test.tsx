import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { strategyTypeMeta } from '@domains/meta/__fixtures__/testMeta'
import type { NextOrderPreview } from '@domains/strategy/order/model/types'
import { strategy as buildStrategy } from '@domains/strategy/model/fixtures'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { StrategyMetaSection } from './StrategyMetaSection'

const strategy = buildStrategy({ cycleSeedType: 'MAX', divisionCount: 40 })
const strategyType = strategyTypeMeta({ label: '무한매수', divisionCounts: [20, 40] })

// KpiCard 타일 — 라벨 span → 라벨 줄 div → 타일
const tile = (label: string) => screen.getByText(label).parentElement!.parentElement!

function renderSection(preview: Partial<NextOrderPreview> | undefined, o: { loading?: boolean; error?: boolean } = {}) {
  // 보유 그리드(HoldingGrid)가 현재가를 조회한다 — 이 파일은 보유 타일 값을 보지 않는다
  mockApi({ 'GET /api/accounts/{accountId}/prices': { prices: [] } })
  return renderApp(
    <StrategyMetaSection
      strategy={strategy}
      preview={preview as NextOrderPreview | undefined}
      isLoadingPreview={o.loading ?? false}
      isPreviewError={o.error ?? false}
    />,
    { meta: { strategyTypes: [strategyType] } },
  )
}

describe('StrategyMetaSection PositionGrid', () => {
  it('미리보기는 왔는데 position·사유가 없으면 타일을 "-"로 남긴다', () => {
    renderSection({ position: null, skipReason: null })
    expect(screen.getByText('회차(T)')).toBeInTheDocument()
    expect(tile('회차(T)')).toHaveTextContent('-')
    expect(tile('목표가')).toHaveTextContent('-')
  })

  it('조회 오류나 skipReason이 있으면 타일을 그리지 않는다', () => {
    renderSection(undefined, { error: true })
    expect(screen.queryByText('회차(T)')).toBeNull()
  })

  it('skipReason이 있으면 타일을 그리지 않는다', () => {
    renderSection({ position: null, skipReason: 'CYCLE_ENDED' } as Partial<NextOrderPreview>)
    expect(screen.queryByText('회차(T)')).toBeNull()
  })

  it('로딩 중이면 라벨은 보이고 값은 "-"가 아니다', () => {
    renderSection(undefined, { loading: true })
    expect(screen.getByText('회차(T)')).toBeInTheDocument()
    expect(tile('회차(T)')).not.toHaveTextContent('-')
  })
})

describe('StrategyMetaSection SummaryGrid', () => {
  it('분할 · 예수금 · 사이클 시작 자산 · 시작일 타일을 보이고 "시작 예수금"은 없다', () => {
    renderSection(undefined)
    for (const l of ['분할', '사이클 시작 자산', '예수금', '시작일', '보유 수량']) expect(screen.getByText(l)).toBeInTheDocument()
    expect(screen.queryByText('시작 예수금')).toBeNull()
  })
})
