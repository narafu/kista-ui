// next/headers 전역 대역의 요청 상태 — vitest.setup.ts가 cookies()·headers()를 이 값으로 돌려준다.
// 테스트는 setRequestCookies·setRequestHeaders로 요청을 꾸민다. 매 테스트 뒤 비운다(파일별 vi.mock('next/headers')가 있으면 그쪽이 이긴다).
const cookieJar = new Map<string, string>()
let requestHeaders = new Headers()

/** 서버 컴포넌트·라우트가 cookies()로 읽을 요청 쿠키. 앞서 넣은 값은 지운다 */
export function setRequestCookies(values: Record<string, string | undefined>) {
  cookieJar.clear()
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined) cookieJar.set(name, value)
  }
}

/** headers()로 읽을 요청 헤더. 앞서 넣은 값은 지운다 */
export function setRequestHeaders(values: Record<string, string | undefined>) {
  requestHeaders = new Headers()
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined) requestHeaders.set(name, value)
  }
}

export function resetRequest() {
  cookieJar.clear()
  requestHeaders = new Headers()
}

// next/headers 대역 본체 — 읽기만 흉내 낸다(쓰기는 라우트가 NextResponse 쿠키로 한다)
export const nextHeadersStub = {
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name)! } : undefined),
    has: (name: string) => cookieJar.has(name),
    getAll: () => [...cookieJar].map(([name, value]) => ({ name, value })),
  }),
  headers: async () => requestHeaders,
}
