'use client'

import { HousingBenchmarkComparison } from '@screens/stats-benchmark/benchmark-comparison/HousingBenchmarkComparison'
import { HousingQuintileTrend } from '@screens/stats-benchmark/housing-quintile-trend/HousingQuintileTrend'

interface Props {
  enabled: boolean
  defaultTo: string
}

// 두 위젯(비교 축·5분위 원본 축)을 실제로 아는 유일한 곳 — widget끼리는 서로 모른다.
// Server Component인 page.tsx가 함수를 prop으로 넘길 수 없어 이 client 컴포넌트가 필요하다.
export function BenchmarkPageContent({ enabled, defaultTo }: Props) {
  return (
    <HousingBenchmarkComparison
      enabled={enabled}
      defaultTo={defaultTo}
      renderHousingExtras={(period) => (
        <HousingQuintileTrend enabled={enabled} period={period} />
      )}
    />
  )
}
