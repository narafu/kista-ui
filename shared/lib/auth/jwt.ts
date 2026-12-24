// JWT 클레임 디코드 (서명 검증 없음) — 화면 분기에만 쓴다. 데이터 접근은 api가 막는다
interface JwtClaims { sub?: string; exp?: number; role?: string; status?: string }

export function readJwtClaims(token: string): JwtClaims | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
    const payload: unknown = JSON.parse(atob(padded))
    return payload && typeof payload === 'object' ? (payload as JwtClaims) : null
  } catch {
    return null
  }
}

// exp 클레임만 확인 — bufferSecs 이내 만료도 갱신 대상
export function isJwtExpired(token: string, bufferSecs = 30): boolean {
  const exp = readJwtClaims(token)?.exp
  return typeof exp !== 'number' || exp < Math.floor(Date.now() / 1000) + bufferSecs
}

// 토큰이 있고 아직 만료되지 않았는지 — token이 없을 수 있는 지점(비회원 허용 페이지)에서 공통 사용
export function hasValidToken(token: string | undefined | null): boolean {
  return !!token && !isJwtExpired(token)
}

// 역할은 AT의 role 클레임이 정본이다(kista-api JwtIssuerService). 역할이 바뀌면 api가 옛 AT를 TOKEN_STALE_ROLE로 거절해 갱신시킨다
export function isAdminToken(token: string | undefined | null): boolean {
  return !!token && readJwtClaims(token)?.role === 'ADMIN'
}

// 로그인한 사용자 id — kista-api는 AT subject에 userId를 싣는다(JwtIssuerService). 본인 행 판정처럼 화면 분기에만 쓴다
export function tokenUserId(token: string | undefined | null): string | null {
  const sub = token ? readJwtClaims(token)?.sub : undefined
  return typeof sub === 'string' && sub ? sub : null
}
