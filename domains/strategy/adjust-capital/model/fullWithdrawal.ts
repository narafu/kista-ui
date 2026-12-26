import type { Strategy } from '@domains/strategy/model/types'

// 무한매수는 보유 주식을 모두 인출하면 그 자리에서 사이클이 끝난다(서버 규칙). PRIVACY·DCA는 0주로 이어 가고 VR은 전량 인출을 막는다
export function endsCycle(strategy: Strategy, shares: number | null | undefined): boolean {
  return strategy.type === 'INFINITE' && shares != null && shares > 0 && shares === strategy.currentHoldings
}

function nextCycleNotice({ status, cycleAutoStart }: Strategy): string {
  if (status === 'PAUSED') return '전략은 일시중지 상태로 남고, 재개하면 새 사이클이 시작됩니다.'
  if (!cycleAutoStart) return '다음 사이클 자동 시작이 꺼져 있어 전략이 일시중지되고, 재개하면 새 사이클이 시작됩니다.'
  return '이어서 새 사이클이 자동으로 시작됩니다. 새 사이클을 시작하지 못하면 전략이 일시중지됩니다.'
}

// 재투자 비율은 자동 시작이 꺼져 있어도 재개할 때 쓰인다 — 상태와 무관하게 안내한다
function reinvestNotice(percent: number): string {
  if (percent >= 100) return ''
  return percent === 0
    ? ' 수익이 있으면 새 사이클에 넣지 않고 계좌 예수금으로 남깁니다.'
    : ` 수익이 있으면 ${percent}%만 새 사이클에 넣고, 나머지는 계좌 예수금으로 남깁니다.`
}

/** 인출로 사이클이 끝날 때 그 뒤에 일어날 일. 매매를 다시 시작하는 날은 인출 시각에 따라 달라 적지 않는다 */
export function cycleEndNotice(strategy: Strategy): string {
  return `보유 주식을 모두 인출하면 진행 중인 사이클이 끝납니다. ${nextCycleNotice(strategy)}${reinvestNotice(strategy.cycleReinvestPercent)}`
}

/**
 * 인출 성공 토스트. saved는 처리 뒤 상태라 새 사이클이 열려도 보유가 0이다 — 주식을 인출했고 보유가 0이면 전량 인출이다.
 * before(인출 전 캐시)는 원래 일시중지였는지, 이번 인출로 일시중지됐는지를 가른다
 */
export function withdrawSuccessMessage(before: Strategy | undefined, saved: Strategy, shares: number | null | undefined): string {
  if (saved.type !== 'INFINITE' || !shares || saved.currentHoldings !== 0) return '투자금을 인출했습니다'
  if (saved.cycleInProgress) return '투자금을 인출해 사이클을 끝내고 새 사이클을 시작했습니다'
  if (saved.status !== 'PAUSED') return '투자금을 인출하고 사이클을 끝냈습니다'
  if (before?.status === 'PAUSED') return '투자금을 인출하고 사이클을 끝냈습니다. 전략을 재개하면 새 사이클이 시작됩니다.'
  return saved.cycleAutoStart
    ? '투자금을 인출하고 사이클을 끝냈습니다. 새 사이클은 시작되지 않았고 전략은 일시중지 상태입니다.'
    : '투자금을 인출하고 사이클을 끝냈습니다. 전략을 일시중지했으며, 재개하면 새 사이클이 시작됩니다.'
}
