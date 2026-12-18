// recharts 기본 tick 색(#666)은 다크 카드 위에서 4.5:1 대비를 못 맞춘다 — 축 tick은 이 상수를 쓴다.
export const AXIS_TICK = { fontSize: 11, fill: 'var(--muted-foreground)' }
// recharts 기본 툴팁 박스 스타일 — 카드 토큰을 따라 다크 모드에서도 배경·테두리·글자가 맞는다.
// 항목 글자색·계열 색 점은 app/globals.css의 .recharts-tooltip-item 규칙이 처리한다.
export const TOOLTIP_CONTENT_STYLE = {
  fontSize: 12,
  backgroundColor: 'var(--card)',
  // 다크에서 툴팁 배경이 카드와 같아 테두리(7% 알파)만으로는 경계가 안 보인다 — 진한 테두리와 그림자로 띄운다
  border: '1px solid var(--border-strong)',
  boxShadow: 'var(--sh-card)',
  color: 'var(--foreground)',
  borderRadius: 6,
}
// 툴팁 세로 커서선 — recharts 기본(#ccc)은 테마를 따르지 않는다
export const TOOLTIP_CURSOR = { stroke: 'var(--border-strong)', strokeWidth: 1 }
// ResponsiveContainer는 측정 전 첫 렌더에 initialDimension(기본 -1×-1)을 쓰고, 너비·높이가 둘 다 0 이하면
// "width(-1) and height(-1) of chart should be greater than 0" 경고를 찍는다(recharts 3.8 SizeDetectorContainer의 warn은 `w > 0 || h > 0`).
// 높이만 양수로 두면 경고 조건은 통과하고, 차트는 둘 다 양수일 때만 그리므로 첫 렌더는 지금처럼 비어 있다(1px 차트를 그리지 않는다).
// 측정한 실제 크기가 0(숨긴 패널·jsdom)이면 그다음 렌더에서는 여전히 경고한다.
export const CHART_INITIAL_DIMENSION = { width: -1, height: 1 }
