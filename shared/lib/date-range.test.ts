import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  kstDateMinusDays,
  kstWeekStartDate,
  usLastSettledDate,
  parseRangePreset,
  resolveRange,
  resolveRangeStrict,
} from './date-range'

afterEach(() => {
  vi.useRealTimers()
})

// UTC 2026-07-08 20:00 = KST 2026-07-09 05:00 — UTC 날짜와 KST 날짜가 갈리는 시각
function freezeAtKstMorning() {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-07-08T20:00:00Z'))
}

describe('kstDateMinusDays', () => {
  it('KST 오늘 기준으로 N일 전 날짜를 반환한다 (UTC 날짜가 아님)', () => {
    freezeAtKstMorning()
    expect(kstDateMinusDays(0)).toBe('2026-07-09')
    expect(kstDateMinusDays(7)).toBe('2026-07-02')
  })

  it('KST 자정 직후에도 KST 기준 날짜에서 차감한다', () => {
    vi.useFakeTimers()
    // UTC 2026-07-30(목) 20:00 = KST 2026-07-31(금) 05:00
    vi.setSystemTime(new Date('2026-07-30T20:00:00Z'))
    expect(kstDateMinusDays(90)).toBe('2026-05-02')
  })
})

describe('kstWeekStartDate', () => {
  it('KST 일요일 새벽(UTC 토요일)에는 그 일요일을 반환한다', () => {
    vi.useFakeTimers()
    // UTC 2026-07-25(토) 16:00 = KST 2026-07-26(일) 01:00
    vi.setSystemTime(new Date('2026-07-25T16:00:00Z'))
    expect(kstWeekStartDate()).toBe('2026-07-26')
  })

  it('KST 토요일 밤에는 지난 일요일을 반환한다', () => {
    vi.useFakeTimers()
    // UTC 2026-07-25(토) 14:00 = KST 2026-07-25(토) 23:00
    vi.setSystemTime(new Date('2026-07-25T14:00:00Z'))
    expect(kstWeekStartDate()).toBe('2026-07-19')
  })
})

describe('resolveRange', () => {
  it('프리셋은 range 코드만 — 옛 from/to를 넘겨도 섞이지 않는다', () => {
    expect(resolveRange('7d')).toEqual({ range: 'LAST_7_DAYS' })
    expect(resolveRange('30d', '2026-01-01', '2026-01-31')).toEqual({ range: 'LAST_30_DAYS' })
    expect(resolveRange('90d')).toEqual({ range: 'LAST_90_DAYS' })
    expect(resolveRange('180d')).toEqual({ range: 'LAST_180_DAYS' })
    expect(resolveRange('ytd')).toEqual({ range: 'YEAR_TO_DATE' })
    expect(resolveRange('all')).toEqual({ range: 'ALL' })
  })
  it('custom은 입력을 그대로 통과시킨다 (미완성이어도)', () => {
    expect(resolveRange('custom', '2026-01-01', '2026-01-31')).toEqual({ from: '2026-01-01', to: '2026-01-31' })
    expect(resolveRange('custom')).toEqual({ from: undefined, to: undefined })
  })
})

describe('resolveRangeStrict', () => {
  it('custom인데 from/to가 미완성이면 null (조회 보류)', () => {
    expect(resolveRangeStrict('custom', '', '')).toBeNull()
    expect(resolveRangeStrict('custom', '2026-01-01', '')).toBeNull()
  })
  it('완성된 custom과 프리셋은 resolveRange와 동일', () => {
    expect(resolveRangeStrict('custom', '2026-01-01', '2026-01-31')).toEqual({ from: '2026-01-01', to: '2026-01-31' })
    expect(resolveRangeStrict('all', '', '')).toEqual({ range: 'ALL' })
  })
})

describe('parseRangePreset', () => {
  it('기본 버튼 목록(7d/30d/all/custom)에 있는 값만 그대로, 그 외는 fallback', () => {
    expect(parseRangePreset('30d', '7d')).toBe('30d')
    expect(parseRangePreset('custom', 'all')).toBe('custom')
    expect(parseRangePreset('90d', '7d')).toBe('7d')
    expect(parseRangePreset('180d', '7d')).toBe('7d')
    expect(parseRangePreset('bogus', '7d')).toBe('7d')
    expect(parseRangePreset('toString', '7d')).toBe('7d')
    expect(parseRangePreset(undefined, 'all')).toBe('all')
  })
  it('allowed를 주면 그 목록 기준', () => {
    const presets = ['30d', '90d', '180d', 'all', 'custom'] as const
    expect(parseRangePreset('90d', '30d', presets)).toBe('90d')
    expect(parseRangePreset('180d', '30d', presets)).toBe('180d')
    expect(parseRangePreset('7d', '30d', presets)).toBe('30d')
    expect(parseRangePreset('bogus', '30d', presets)).toBe('30d')
  })
})

describe('usLastSettledDate', () => {
  it('뉴욕 16:16 전이면 뉴욕 어제가 마지막 확정일이다', () => {
    // 2026-12-18 16:15 뉴욕(EST) = 21:15Z = KST 12-19 06:15
    expect(usLastSettledDate(new Date('2026-12-18T21:15:00Z'))).toBe('2026-12-17')
  })

  it('뉴욕 16:16부터는 뉴욕 오늘이다 — KST 오전·낮에는 전날 미국장 봉까지 고를 수 있다', () => {
    expect(usLastSettledDate(new Date('2026-12-18T21:16:00Z'))).toBe('2026-12-18')
    // KST 12-19 13:00 = 뉴욕 12-18 23:00
    expect(usLastSettledDate(new Date('2026-12-19T04:00:00Z'))).toBe('2026-12-18')
  })

  it('서머타임에도 뉴욕 현지 시각으로 판정한다', () => {
    // 2026-07-10 16:16 뉴욕(EDT) = 20:16Z
    expect(usLastSettledDate(new Date('2026-07-10T20:15:00Z'))).toBe('2026-07-09')
    expect(usLastSettledDate(new Date('2026-07-10T20:16:00Z'))).toBe('2026-07-10')
  })
})
