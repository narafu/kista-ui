// 비율·수량·소수 표기 — 부호 %·%p, 주식 수량, 비율↔% 변환

// 부호는 표시할 자릿수로 반올림한 값으로 정한다 — 0으로 보이는 값에는 붙이지 않는다("+0.0%"·"-$0.00" 방지)
export function signOf(value: number, digits: number): '+' | '-' | '' {
  const shown = Number(value.toFixed(digits))
  return shown > 0 ? '+' : shown < 0 ? '-' : ''
}

/** 0~1 비율을 부호 포함 %로. null/undefined는 '-' */
export function fmtSignedPercent(ratio: number | null | undefined, digits = 1): string {
  if (ratio == null) return '-'
  const percent = ratio * 100
  return `${signOf(percent, digits)}${Math.abs(percent).toFixed(digits)}%`
}

/** 0~1 비율을 부호 포함 %p로. null/undefined는 '-' */
export function fmtSignedPercentPoint(ratio: number | null | undefined, digits = 1): string {
  return ratio == null ? '-' : `${fmtSignedPercent(ratio, digits)}p`
}

/** 수량 — 정수는 그대로, 소수는 최대 8자리에서 끝의 0을 지운다 */
export function fmtQuantity(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(8).replace(/\.?0+$/, '')
}

/** 주식 수량 표시 — 앱 전역 수량 표기("12주")의 SSOT */
export function fmtShares(n: number): string {
  return `${fmtQuantity(n)}주`
}

/** 0~1 비율을 정수 % 값으로 변환 — 부동소수점 오차 제거(NUMERIC(6,2) 정밀도 기준) */
export function ratioToPercent(ratio: number): number {
  return Math.round(ratio * 10000) / 100
}

/** 정수 % 값을 0~1 비율로 변환 */
export function percentToRatio(percent: number): number {
  return percent / 100
}

// 고정 소수 자릿수 표기
export function fmtDecimal(n: number, digits: number): string {
  return n.toFixed(digits)
}

// 부호 없는 정수 % — 0~1 비율을 받는다
export function fmtPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`
}

// 부동소수 오차를 걷어 낸 숫자(표기가 아니라 계산용)
export function roundDecimal(n: number, digits: number): number {
  return Number(n.toFixed(digits))
}
