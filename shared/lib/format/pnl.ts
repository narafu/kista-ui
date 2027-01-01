/** 손익(profit/loss) 부호에 따른 텍스트 색 클래스를 반환한다. 0은 오르지도 내리지도 않았으므로 중립색이다. */
export function pnlTextClass(n: number): string {
  if (n > 0) return 'text-pos'
  if (n < 0) return 'text-neg'
  return 'text-muted-foreground'
}

/** 부호 포함 % 옆에 쓰는 손익 색 — fmtSignedPercent와 같은 자릿수로 반올림해, "0.0%"로 보이는 값은 중립색이다 */
export function pnlRatioTextClass(ratio: number | null | undefined, digits = 1): string {
  return pnlTextClass(ratio == null ? 0 : Number((ratio * 100).toFixed(digits)))
}
