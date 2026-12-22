import { PRESET_RANGE_CODE, type RangePreset } from '@shared/lib/date-range'
import type { useMeta } from '../providers/MetaProvider'

/** 날짜를 직접 고르는 기간 버튼 이름 — 서버 메타에 없는 값이라 ui가 정한다. 모든 화면이 같은 말을 쓴다 */
export const CUSTOM_RANGE_LABEL = '직접 입력'

/** 기간 버튼 이름 — 프리셋은 서버 메타(dateRangePresets) */
export function rangePresetLabel(preset: RangePreset, labelOf: ReturnType<typeof useMeta>['labelOf']): string {
  return preset === 'custom' ? CUSTOM_RANGE_LABEL : labelOf('dateRangePresets', PRESET_RANGE_CODE[preset])
}
