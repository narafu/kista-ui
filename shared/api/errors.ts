import type { ErrorCode } from '@shared/lib/api-schema'

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: unknown,
    message?: string
  ) {
    super(message ?? `API error ${status}`)
    this.name = 'ApiError'
  }
}

// 단건 GET의 "없음" — 404, 남의 리소스(403), 형식이 틀린 id(400). 페이지가 not-found로 보낸다.
// 403을 오류 화면으로 보이면 그 id의 리소스가 있다는 것도 드러난다. 그 밖의 실패는 던진다(전송 실패를 없는 리소스로 위장하지 않는다)
export function nullIfMissing(e: unknown): null {
  if (e instanceof ApiError && (e.status === 400 || e.status === 403 || e.status === 404)) return null
  throw e
}

export const SERVER_RESTART_MESSAGE = '서버를 재시작 중이거나 일시적으로 연결할 수 없습니다. 잠시 후 다시 시도해주세요.'

// 조회 실패 안내 전용. 502·503을 재시작으로 본다. 서버 문구(detail)가 온 502·503은 증권사 장애(503 BROKER_UNAVAILABLE)·
// 증권사 조회 실패(502 BROKER_CALL_FAILED)처럼 다른 뜻이라 빼고,
// 엔진 재시작(ENGINE_RESTARTING, Caddy가 싣는다)만 재시작으로 본다 — 이때 화면은 서버 detail을 보인다.
// mutation에는 쓰지 않는다 — 연결이 끊긴 쓰기는 커밋됐을 수 있어 재시도를 권하면 중복 실행된다.
export function isServerRestarting(err: unknown): boolean {
  if (!(err instanceof ApiError) || (err.status !== 502 && err.status !== 503)) return false
  if (apiErrorCode(err) === 'ENGINE_RESTARTING') return true
  return !(err.body as { detail?: unknown } | null)?.detail
}

// 서버 에러 응답의 detail/message 필드를 추출, 없으면 fallback 문구 사용
export function apiMsg(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    const b = err.body as Record<string, unknown> | null
    const msg = b?.detail ?? b?.message
    if (typeof msg === 'string' && msg) return msg
  }
  return fallback
}

// kista-api ProblemDetail 확장 속성 fieldErrors(api T7). OpenAPI에 오류 응답 스키마가 없어 수기로 둔다.
// 필드 거절 400(Bean Validation·FieldRejectedException)은 detail이 요약 문장("입력값을 확인해 주세요.")이고 필드 문장은 여기에만 있다.
// field는 Spring 경로 표기(`dca.rules[0].amount`), 클래스 수준 제약은 null
export interface ApiFieldError { field: string | null; detail: string }

export function apiFieldErrors(err: unknown): ApiFieldError[] {
  if (!(err instanceof ApiError)) return []
  const list = (err.body as { fieldErrors?: unknown } | null)?.fieldErrors
  if (!Array.isArray(list)) return []
  return list.flatMap((e: { field?: unknown; detail?: unknown }) =>
    typeof e?.detail === 'string' ? [{ field: typeof e.field === 'string' ? e.field : null, detail: e.detail }] : [])
}

// 필드 문장을 한 줄로 — fieldErrors가 없으면 null. useAppForm 밖 폼이 제출 실패를 폼 안에 보일 때 쓴다
export function apiFieldMsg(err: unknown): string | null {
  const fieldErrors = apiFieldErrors(err)
  return fieldErrors.length > 0 ? fieldErrors.map((e) => e.detail).join(' ') : null
}

// 폼 안 인라인 오류 문구 — 필드 문장이 있으면 그것을, 없으면 detail. 토스트에는 쓰지 않는다(토스트는 detail 요약 그대로)
export function apiInlineMsg(err: unknown, fallback: string): string {
  return apiFieldMsg(err) ?? apiMsg(err, fallback)
}

// kista-api ProblemDetail의 기계 판독 에러 코드(카탈로그 대상 예외에만 존재). 화면별 문구 분기는 status 대신 이 값을 쓴다
export function apiErrorCode(err: unknown): ErrorCode | undefined {
  if (!(err instanceof ApiError)) return undefined
  const code = (err.body as { code?: unknown } | null)?.code
  return typeof code === 'string' ? (code as ErrorCode) : undefined
}
