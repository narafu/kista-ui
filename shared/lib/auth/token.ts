import { notFound } from 'next/navigation'
import { KISTA_TOKEN_COOKIE } from './cookies'
import { isAdminToken } from './jwt'

// 서버 컴포넌트 / Route Handler 전용 (next/headers)
export async function getAuthToken(): Promise<string | undefined> {
  const { cookies } = await import('next/headers')
  const cookieStore = await cookies()
  return cookieStore.get(KISTA_TOKEN_COOKIE)?.value
}

// dynamic route params(`{ id }` 등)와 인증 토큰을 함께 기다린 뒤 토큰 없으면 notFound()로
// 중단한다 — 여러 Server Component page.tsx가 반복하던 `Promise.all([params, getAuthToken()])`
// + `if (!token) return notFound()` 가드를 통합한다.
export async function requirePageToken<T>(params: Promise<T>): Promise<{ params: T; token: string }> {
  const [resolvedParams, token] = await Promise.all([params, getAuthToken()])
  if (!token) return notFound()
  return { params: resolvedParams, token }
}

// 관리자 레이아웃·페이지 공용 — ADMIN 토큰이 아니면 notFound()로 중단하고, 맞으면 토큰을 돌려준다.
// 역할 분기는 proxy.ts가 먼저 하지만 미들웨어가 빠지는 경로가 생겨도 관리자 화면이 열리지 않게 한 번 더 막는다(데이터는 api가 403으로 막는다)
export async function requireAdminToken(): Promise<string> {
  const token = await getAuthToken()
  if (!token || !isAdminToken(token)) return notFound()
  return token
}
