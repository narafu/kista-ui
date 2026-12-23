export function normalizeSymbol(value: string) {
  return value.trim().toUpperCase()
}

export function normalizeText(value: string) {
  return value.trim()
}

function parseNumber(value: string) {
  const trimmed = value.trim()
  if (trimmed === '') return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

// 서버는 허용값이 모두 양수여야 받는다(AdminSettingsRequest.requirePositive)
export function normalizePositiveNumber(value: string) {
  const parsed = parseNumber(value)
  return parsed !== null && parsed > 0 ? parsed : null
}

// 분할 수·주기는 서버 타입이 Integer다 — 소수는 서버가 400으로 거절한다
export function normalizePositiveInteger(value: string) {
  const parsed = normalizePositiveNumber(value)
  return parsed !== null && Number.isInteger(parsed) ? parsed : null
}
