// 금액 표기 — USD·KRW·계좌 통화, 축약·부호·입력 칸
import { CURRENCY_SCALE, type Currency } from '@shared/lib/api-schema'
import { signOf } from './number'

export function fmtUsd(n: number, digits = 2): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** 부호 포함 금액. symbol을 주면 부호와 숫자 사이에 통화 기호를 삽입한다(예: "+$1,234.50"). */
export function fmtSignedUsd(n: number, digits = 2, symbol = ''): string {
  return `${signOf(n, digits)}${symbol}${fmtUsd(Math.abs(n), digits)}`
}

const compactUsdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 })
const narrowCompactUsdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumSignificantDigits: 2 })

/** 달러 축약 표기, 소수 최대 1자리(예: "$7.6B", "$12.3B") */
export function fmtCompactUsd(n: number): string {
  return compactUsdFormat.format(n)
}

const narrowCompactKrwFormat = new Intl.NumberFormat('ko-KR', { notation: 'compact', maximumSignificantDigits: 2 })

/** 계좌 통화 축약 표기, 유효숫자 2자리(예: "$12K", "12만원"; 좁은 칸용) */
export function fmtCompactMoneyNarrow(n: number, currency: Currency): string {
  if (currency === 'KRW') return `${narrowCompactKrwFormat.format(n)}원`
  return narrowCompactUsdFormat.format(n)
}

/** 만원 단위 입력값을 억원 단위 문자열로 변환 (예: 344468.13 → "34.4억") */
export function fmtKrwEok(manwon: number, digits = 1): string {
  return `${(manwon / 10000).toFixed(digits)}억`
}

const krwNumberFormat = new Intl.NumberFormat('ko-KR')

/** 원화 정수 금액 포맷 (예: 1000000 → "1,000,000원") */
export function fmtKrw(n: number): string {
  return `${krwNumberFormat.format(n)}원`
}

/** 계좌 통화 금액 — USD는 "$1,234.50", KRW는 "1,234원" */
export function fmtMoney(n: number, currency: Currency): string {
  // 서버가 KRW 합계를 소수 2자리로 줄 수 있다 — 원 단위로 반올림한다(-0은 0으로)
  if (currency === 'KRW') return fmtKrw(Math.round(n) || 0)
  return `$${fmtUsd(n)}`
}

/** 값이 없으면 '-', 있으면 계좌 통화 금액 */
export function fmtMoneyOrDash(n: number | null | undefined, currency: Currency): string {
  return n == null ? '-' : fmtMoney(n, currency)
}

/** 입력 칸 뒤에 붙이는 통화 단위 — KRW는 "원", 그 외는 통화 코드(USD) */
export function currencyUnit(currency: Currency): string {
  return currency === 'KRW' ? '원' : currency
}

/** 부호 포함 계좌 통화 금액 — 예: "+$1.50", "-1,000원" */
export function fmtSignedMoney(n: number, currency: Currency): string {
  const r = roundMoney(n, currency)
  return `${signOf(r, CURRENCY_SCALE[currency])}${fmtMoney(Math.abs(r), currency)}`
}

/** 계좌 통화 표시 단위로 반올림 — 소수 수량 × 가격의 단위 미만을 버린다 */
export function roundMoney(n: number, currency: Currency): number {
  const f = 10 ** CURRENCY_SCALE[currency]
  return Math.round(n * f) / f
}

/** 금액 표시 문자열의 숫자만 ●로 가린다 (예: "1,234,567원" → "●,●●●,●●●원") — 금액 감추기 설정용 */
export function maskAmount(display: string): string {
  return display.replace(/\d/g, '●')
}

/** 금액 입력 필드의 raw value에서 숫자만 남긴다 (AssetForm/TransactionFormDialog/BudgetForm 공용) */
export function digitsOnly(value: string): string {
  return value.replace(/[^0-9]/g, '')
}

/** digitsOnly 결과를 표시용 천단위 콤마 문자열로 변환 */
export function formatAmountDisplay(digits: string): string {
  return digits ? Number(digits).toLocaleString('ko-KR') : ''
}
