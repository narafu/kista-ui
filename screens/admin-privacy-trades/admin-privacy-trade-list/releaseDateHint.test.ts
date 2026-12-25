import { describe, expect, it } from 'vitest'
import { releaseDateHint } from './releaseDateHint'

describe('releaseDateHint', () => {
  it.each([
    ['2026-07-31', '2026. 8. 1. 한국 거래일에 적용됩니다. 발행일이 미국 휴장일이면 적용되지 않습니다.'],
    ['2026-08-01', '주말 발행일은 적용되는 거래일이 없습니다.'],
    ['2026-08-02', '주말 발행일은 적용되는 거래일이 없습니다.'],
    // Chrome 날짜 칸은 연도를 6자리까지 받는다 — 입력 도중 값에 던지면 폼이 통째로 사라진다
    ['20260-08-01', undefined],
    ['', undefined],
  ])('%s → %s', (date, hint) => {
    expect(releaseDateHint(date)).toBe(hint)
  })
})
