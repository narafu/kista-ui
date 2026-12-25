function ChartUnavailable() {
  return <p role="alert" className="py-10 text-center text-sm text-muted-foreground">차트를 불러오지 못했습니다. 화면을 새로고침해주세요.</p>
}

/**
 * `dynamic()`에 넘기는 자산 추이 차트 로더 — recharts를 화면의 첫 코드에서 뺀다.
 * 받기에 실패하면(배포로 옛 파일이 사라짐·연결 끊김) 화면 전체가 오류로 바뀌지 않게 차트 자리에만 알린다.
 */
export const loadEquityLineChart = () => import('./EquityLineChart').then((m) => m.EquityLineChart, () => ChartUnavailable)
