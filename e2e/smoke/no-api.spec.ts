import { test, expect, type Page } from '@playwright/test'

// 스모크(playwright.smoke.config.ts) 중 서버 쪽 api 호출이 없는 경로 — 대역 api 응답에 기대지 않는다.
// 빌드·proxy 인증 가드·로그인 화면이 깨지면 여기서 잡는다. 서버가 api를 부르는 화면의 골격은 fake-api.spec.ts가 본다

// CSP가 막은 리소스를 모은다(ENFORCED_CSP와 nonce 정책 둘 다 막는 정책이다)
async function watchCspViolations(page: Page) {
  const found: string[] = []
  // 화면이 이동해도 모은 값이 남게 테스트 쪽 배열에 쌓는다
  await page.exposeFunction('__reportCsp', (violation: string) => { found.push(violation) })
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      ;(window as unknown as { __reportCsp: (violation: string) => void }).__reportCsp(`${e.effectiveDirective} ${e.blockedURI}`)
    })
  })
  return found
}

test.describe('api 없는 스모크', () => {
  test('"/"는 /dashboard로 보낸다', async ({ request }) => {
    const res = await request.get('/', { maxRedirects: 0 })
    expect(res.status()).toBe(307)
    expect(new URL(res.headers().location, 'http://x').pathname).toBe('/dashboard')
  })

  test('비로그인 사용자의 /accounts는 next를 담아 로그인 화면으로 보낸다', async ({ page }) => {
    await page.goto('/accounts')
    await expect(page).toHaveURL((url) => url.pathname === '/login' && url.searchParams.get('next') === '/accounts')
    await expect(page.getByRole('button', { name: '카카오로 시작하기' })).toBeVisible()
  })

  test('비로그인 사용자의 /admin은 로그인 화면으로 보낸다', async ({ page }) => {
    await page.goto('/admin')
    await expect(page).toHaveURL((url) => url.pathname === '/login' && url.searchParams.get('next') === '/admin')
  })

  test('로그인 화면은 CSP 위반 없이 그려진다', async ({ page }) => {
    const violations = await watchCspViolations(page)
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: 'KISTA' })).toBeVisible()
    await expect(page.getByRole('link', { name: '로그인 없이 둘러보기' })).toHaveAttribute('href', '/dashboard')
    await page.waitForLoadState('networkidle')
    expect(violations).toEqual([])
  })

  test('화면 응답은 요청마다 바뀌는 nonce 정책으로 막는다', async ({ request }) => {
    const headersOf = async (path: string) => (await request.get(path)).headers()
    const [first, second, worker] = [await headersOf('/login'), await headersOf('/login'), await headersOf('/firebase-messaging-sw.js')]
    const nonceOf = (policy: string | undefined) => policy?.match(/'nonce-([^']+)'/)?.[1]
    expect(first['content-security-policy']).toContain("default-src 'self'")
    expect(first['content-security-policy']).toMatch(/script-src 'self' 'nonce-[^']+'/)
    expect(first['content-security-policy-report-only']).toBeUndefined()
    expect(nonceOf(second['content-security-policy'])).not.toBe(nonceOf(first['content-security-policy']))
    // 서비스 워커는 자기 응답의 정책을 따른다 — Firebase 스크립트를 받지 못하면 푸시 알림이 끊긴다
    expect(worker['content-security-policy']).toContain('https://www.gstatic.com')
  })

  test('점이 든 주소의 404 화면도 nonce 정책을 받고 CSP 위반 없이 그려진다', async ({ page }) => {
    const violations = await watchCspViolations(page)
    const res = await page.goto('/no.such')
    expect(res?.status()).toBe(404)
    expect(res?.headers()['content-security-policy']).toMatch(/'nonce-[^']+'/)
    await expect(page.getByText('/no.such', { exact: true })).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(violations).toEqual([])
  })

  // 이 화면은 zod를 싣는다 — zod의 eval 시험이 꺼져 있는지(instrumentation-client.ts)도 함께 본다
  test('승인 대기 화면은 CSP 위반 없이 그려진다', async ({ page }) => {
    const violations = await watchCspViolations(page)
    // 토큰이 없어 서버는 내 정보를 부르지 않는다. 브라우저 조회를 승인 대기로 고정하지 않으면 401 로그아웃이 화면을 대시보드로 옮긴다
    await page.route('**/api/auth/me', (route) => route.fulfill({ json: { id: 'e2e-pending', status: 'PENDING', role: 'USER' } }))
    await page.goto('/pending')
    await expect(page.getByRole('heading', { name: '승인 대기 중입니다' })).toBeVisible()
    await page.waitForLoadState('networkidle')
    await expect(page).toHaveURL('/pending')
    expect(violations).toEqual([])
  })

  test('없는 경로는 404다', async ({ request }) => {
    const res = await request.get('/no-such-page')
    expect(res.status()).toBe(404)
  })

  // 서버의 404 렌더는 주소를 모른다 — 주소를 첫 렌더에 그리면 hydration이 깨진다(React #418)
  test('404 화면은 hydration 오류 없이 요청한 주소를 보여준다', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => { errors.push(e.message) })
    await page.goto('/no-such-page')
    await expect(page.getByText('/no-such-page', { exact: true })).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(errors).toEqual([])
  })
})
