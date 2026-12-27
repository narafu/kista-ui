import { describe, expect, it } from 'vitest'
import { needsReason, type SplitApplication } from './splitApplication'

const app = { computed: { holdings: 234, avgPrice: 50.01, closingPrice: 55, fraction: 0 } } as SplitApplication
const same = { holdings: 234, avgPrice: 50.01, closingPrice: 55 }

describe('needsReason', () => {
  it.each([
    ['계산값 그대로', app, same, false],
    ['수량만 다름', app, { ...same, holdings: 233 }, true],
    ['평단가만 다름', app, { ...same, avgPrice: 50 }, true],
    ['종가를 비움', app, { ...same, closingPrice: null }, true],
    ['계산값 없음', { ...app, computed: null }, same, true],
    ['서버가 요구함', { ...app, reasonRequiredMessage: '사유 필요' }, same, true],
    // 응답에서 생략된 값(undefined)과 빈 칸(null)은 같다
    ['보유 0', { computed: { holdings: 0, fraction: 0 } } as SplitApplication, { holdings: 0, avgPrice: null, closingPrice: null }, false],
  ])('%s', (_name, target, values, expected) => {
    expect(needsReason(target, values)).toBe(expected)
  })
})
