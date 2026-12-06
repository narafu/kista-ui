import { PRESET_RANGE_CODE, type RangePreset } from '@shared/lib/date-range'
import type { AdminPrivacyBasesQueryParams } from './types'

// 화면 기간 프리셋 → 서버 기간 파라미터(셋 중 하나만). 'ytd'는 1월 1일이 아니라 종목별 최근 연초 재설정 이후다.
// 'all'은 서버 ALL과 같은 뜻이라 조건 없이 보낸다
export function privacyRangeParams(preset: RangePreset, from?: string, to?: string): Omit<AdminPrivacyBasesQueryParams, 'size'> {
  if (preset === 'ytd') return { sinceYearlyReset: true }
  if (preset === 'all') return {}
  if (preset === 'custom') return { from: from || undefined, to: to || undefined }
  return { range: PRESET_RANGE_CODE[preset] }
}
