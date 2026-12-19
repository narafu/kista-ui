import type { BrowserContext } from '@playwright/test'
import { KISTA_TOKEN_COOKIE } from '@shared/lib/auth/cookies'

// 서명 없는 가짜 AT — proxy·관리자 레이아웃은 클레임만 읽어 분기하고(shared/lib/auth/jwt.ts) 데이터는 대역 api가 준다.
// 실제 kista-api는 이 토큰을 받지 않는다
type Claims = { sub: string; role?: 'USER' | 'ADMIN'; status: 'PENDING' | 'ACTIVE' | 'REJECTED' }

const base64Url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

export function fakeAccessToken(claims: Claims): string {
  const exp = Math.floor(Date.now() / 1000) + 3600
  return `${base64Url({ alg: 'none', typ: 'JWT' })}.${base64Url({ ...claims, exp })}.e2e`
}

/** 브라우저 컨텍스트에 가짜 AT 쿠키를 넣는다 */
export async function signInAs(context: BrowserContext, baseURL: string, claims: Claims) {
  await context.addCookies([{ name: KISTA_TOKEN_COOKIE, value: fakeAccessToken(claims), url: baseURL, httpOnly: true, sameSite: 'Lax' }])
}
