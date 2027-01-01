// KST(Asia/Seoul) 기준 날짜 범위 계산 + searchParams 파서.
// 서버(UTC)·브라우저 어디서 실행돼도 같은 결과를 내도록 todayKst()를 기준으로 한다.
import type { paths } from '@shared/lib/api-types'
import { todayKst } from '@shared/lib/format/date'

export type RangePreset = 'ytd' | '7d' | '30d' | '90d' | '180d' | 'all' | 'custom'

/** 서버 `range` 쿼리 코드 — 생성 타입에서 뽑는다(대상 GET 전부 같은 enum) */
export type DateRangeCode = NonNullable<NonNullable<paths['/api/admin/users']['get']['parameters']['query']>['range']>

/** URL 짧은 코드 → 서버 range 코드. 서버 코드 변환은 이 표 하나에서만 한다 */
export const PRESET_RANGE_CODE = {
  ytd: 'YEAR_TO_DATE',
  '7d': 'LAST_7_DAYS',
  '30d': 'LAST_30_DAYS',
  '90d': 'LAST_90_DAYS',
  '180d': 'LAST_180_DAYS',
  all: 'ALL',
} as const satisfies Record<Exclude<RangePreset, 'custom'>, DateRangeCode>

/** 기간 필터 쿼리 — 프리셋이면 range만, custom이면 from/to만 담는다(서버는 둘을 함께 받으면 400) */
export type PeriodQuery = { range?: DateRangeCode; from?: string; to?: string }

/** UrlRangeFilterBar·RangeFilterControls가 기본으로 노출하는 프리셋 버튼 목록 */
export const DEFAULT_RANGE_PRESETS: readonly RangePreset[] = ['7d', '30d', 'all', 'custom']

function kstTodayAsUtcDate(): Date {
  const [y, m, d] = todayKst().split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

/** KST 오늘로부터 days일 전 날짜 (YYYY-MM-DD) */
export function kstDateMinusDays(days: number): string {
  const dt = kstTodayAsUtcDate()
  dt.setUTCDate(dt.getUTCDate() - days)
  return dt.toISOString().slice(0, 10)
}

// 미국 일봉 확정 시각(뉴욕 16:16) — kista-api DailyBarSettlement와 같은 규칙. 정규 마감 16:00 + 통합 시세 지연 15분
const US_BAR_SETTLED_MINUTES = 16 * 60 + 16

/** 지금 확정 일봉이 있을 수 있는 마지막 뉴욕 날짜(YYYY-MM-DD) — 뉴욕 16:16 뒤면 뉴욕 오늘, 전이면 어제(휴장일이면 그날 봉은 없다) */
export function usLastSettledDate(now: Date = new Date()): string {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map((p) => [p.type, p.value]))
  const nyToday = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)))
  if (Number(parts.hour) * 60 + Number(parts.minute) < US_BAR_SETTLED_MINUTES) nyToday.setUTCDate(nyToday.getUTCDate() - 1)
  return nyToday.toISOString().slice(0, 10)
}

/** KST 오늘이 속한 주의 시작일(일요일, YYYY-MM-DD) */
export function kstWeekStartDate(): string {
  const dt = kstTodayAsUtcDate()
  dt.setUTCDate(dt.getUTCDate() - dt.getUTCDay())
  return dt.toISOString().slice(0, 10)
}

/**
 * 프리셋 → 기간 쿼리. 프리셋은 서버 range 코드만(옛 from/to는 무시), custom은 입력 그대로 통과
 * (서버 페이지는 미완성 custom을 전체 조회로 처리).
 */
export function resolveRange(preset: RangePreset, from?: string, to?: string): PeriodQuery {
  if (preset === 'custom') return { from, to }
  return { range: PRESET_RANGE_CODE[preset] }
}

/** custom인데 from/to가 미완성이면 null — 클라이언트 테이블의 조회 보류용 */
export function resolveRangeStrict(preset: RangePreset, from?: string, to?: string): PeriodQuery | null {
  if (preset === 'custom' && (!from || !to)) return null
  return resolveRange(preset, from, to)
}

/** 목록 한 번에 받는 건수 — 더 보기로 이어 받는다. 사용자가 고르는 값이 아니다. */
export const PAGE_SIZE = 10

/**
 * allowed(= 화면에 노출한 프리셋 버튼)에 없는 값은 fallback으로 돌린다 — 버튼에 없는 ?range=90d가
 * 필터만 적용되고 활성 버튼 표시가 사라지는 걸 막는다. 기본은 UrlRangeFilterBar 기본 버튼 목록.
 */
export function parseRangePreset(
  raw: string | undefined,
  fallback: RangePreset,
  allowed: readonly RangePreset[] = DEFAULT_RANGE_PRESETS,
): RangePreset {
  return raw !== undefined && (Object.hasOwn(PRESET_RANGE_CODE, raw) || raw === 'custom') && allowed.includes(raw as RangePreset)
    ? (raw as RangePreset)
    : fallback
}
