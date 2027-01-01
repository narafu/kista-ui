import { fmtUsd } from '@shared/lib/format/money'
import type { ReconfigureVrRequest } from '@domains/strategy/model/types'

type ChangeKey = keyof ReconfigureVrRequest

// 확인 단계에서 "무엇이 바뀌는지" 보이는 순서·이름·단위 — 입력 화면 라벨과 같다(VrFieldControls·ReconfigureVrSections)
const percent = (ratio: number) => `${Math.round(ratio * 100)}%`
const weeks = (n: number) => `${n}주`
const CHANGE_FIELDS: readonly { key: ChangeKey; label: string; format: (v: number) => string }[] = [
  { key: 'bandWidth', label: '밴드 폭', format: (v) => `${v}%` },
  { key: 'intervalWeeks', label: '리밸런싱 주기', format: weeks },
  { key: 'recurringAmount', label: '적립금/인출금', format: (v) => (v < 0 ? `-$${fmtUsd(-v)}` : `$${fmtUsd(v)}`) },
  { key: 'initialGradient', label: '초기 G값', format: String },
  { key: 'gGraceWeeks', label: 'G값 유예', format: weeks },
  { key: 'gMax', label: 'G값 상한', format: String },
  { key: 'gStepWeeks', label: 'G값 단계 주기', format: weeks },
  { key: 'initialPoolLimitRate', label: '초기 Pool 한도', format: percent },
  { key: 'pGraceWeeks', label: 'Pool 한도 유예', format: weeks },
  { key: 'poolLimitFloor', label: 'Pool 한도 하한', format: percent },
  { key: 'pStepWeeks', label: 'Pool 한도 단계 주기', format: weeks },
]

/** 화면을 연 때와 달라진 칸만 남긴다. 비운 칸(undefined)은 보내지 않아 서버가 현재 값을 이어받는다 */
export function changedVrFields(current: ReconfigureVrRequest, next: ReconfigureVrRequest): ReconfigureVrRequest {
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => value != null && value !== current[key as ChangeKey]))
}

/** 지금 값과 보낼 값을 비교해 "밴드 폭 15% → 20%" 목록을 만든다. 비운 칸(undefined)은 서버가 현재 값을 이어받아 바뀌지 않는다 */
export function describeVrChanges(current: ReconfigureVrRequest, next: ReconfigureVrRequest): string[] {
  return CHANGE_FIELDS.flatMap(({ key, label, format }) => {
    const before = current[key]
    const after = next[key]
    if (after == null || before == null || before === after) return []
    return [`${label} ${format(before)} → ${format(after)}`]
  })
}
