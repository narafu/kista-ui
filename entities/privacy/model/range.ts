import type { RangePreset } from '@shared/lib/date-range'
import type { AdminPrivacyBasesQueryParams } from './queryKeys'

// 화면 기간 프리셋 → 서버 기간 파라미터(셋 중 하나만). 'ytd'는 1월 1일이 아니라 종목별 최근 연초 재설정 이후다.
// 서버 LAST_N_DAYS는 오늘 포함 N일이다(ui resolveRange의 "오늘−N"보다 하루 짧다)
const PRESET_RANGE = {
  '7d': 'LAST_7_DAYS',
  '30d': 'LAST_30_DAYS',
  '90d': 'LAST_90_DAYS',
  '180d': 'LAST_180_DAYS',
} as const satisfies Partial<Record<RangePreset, AdminPrivacyBasesQueryParams['range']>>

export function privacyRangeParams(preset: RangePreset, from?: string, to?: string): Omit<AdminPrivacyBasesQueryParams, 'size'> {
  if (preset === 'ytd') return { sinceYearlyReset: true }
  if (preset === 'all') return {}
  if (preset === 'custom') return { from: from || undefined, to: to || undefined }
  return { range: PRESET_RANGE[preset] }
}
