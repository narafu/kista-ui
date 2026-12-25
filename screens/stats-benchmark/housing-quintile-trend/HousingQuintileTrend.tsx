'use client'

import { $api } from '@shared/api/client'
import type { HousingBenchmarkRegion } from '@domains/stats/model/types'
import { DEFAULT_HOUSING_REGION_CODE, DEFAULT_HOUSING_REGION_NAME } from '@domains/stats/lib/housingRegionDefaults'
import { useUrlState } from '@shared/lib/hooks/use-url-state'
import type { PeriodQuery } from '@shared/lib/date-range'
import { HousingBenchmarkQuintileTrendChart, type QuintileRegion } from './HousingBenchmarkQuintileTrendChart'
import { HousingBenchmarkRegionQuintileInfo } from './HousingBenchmarkRegionQuintileInfo'

// KB Land 지역 목록을 받기 전이거나 조회가 실패했을 때만 쓰는 최소 선택지
const SEOUL: QuintileRegion = { code: DEFAULT_HOUSING_REGION_CODE, name: DEFAULT_HOUSING_REGION_NAME }

// 5분위 지역은 서울/수도권/전국 3개로만 제한 — KB Land가 내려주는 전체 지역 목록 중 일부만 노출
const ALLOWED_REGION_NAMES = ['서울', '수도권', '전국']

function toQuintileRegions(fetched: HousingBenchmarkRegion[]): QuintileRegion[] {
  const allowed = ALLOWED_REGION_NAMES.flatMap((name) => {
    const code = fetched.find((region) => region.name === name)?.code
    return code ? [{ code, name }] : []
  })
  return allowed.length > 0 ? allowed : [SEOUL]
}

// 5분위 원본 시세 차트와 지역 안내가 같은 지역을 보도록 지역 선택을 여기서 한 번만 든다
export function HousingQuintileTrend({ period }: { period: PeriodQuery }) {
  const [regionCode, setRegionParam] = useUrlState('aptQuintile', (raw) => raw ?? DEFAULT_HOUSING_REGION_CODE)
  const { data } = $api.useQuery('get', '/api/stats/housing-benchmark/regions')
  const regions = toQuintileRegions(data?.regions ?? [])
  const region = regions.find((item) => item.code === regionCode) ?? regions[0]

  return (
    <div className="flex flex-col gap-4">
      <HousingBenchmarkQuintileTrendChart period={period} regions={regions} region={region} onRegionChange={(code) => setRegionParam(code === DEFAULT_HOUSING_REGION_CODE ? null : code)} />
      <HousingBenchmarkRegionQuintileInfo regionName={region.name} />
    </div>
  )
}
