import { test, expect, type Page } from '@playwright/test'

// api 없이 도는 스모크(playwright.smoke.config.ts) — CI가 만든 standalone 빌드를 띄워, 서버 쪽 api 호출이 없는 경로만 본다.
// 빌드·proxy 인증 가드·로그인 화면이 깨지면 여기서 잡는다. 데이터가 필요한 화면은 로컬 kista-api를 쓰는 e2e(playwright.config.ts)가 본다

// CSP(운영은 Report-Only)가 막았을 리소스를 모은다 — 위반이 있으면 강제 전환 때 화면이 깨진다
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

  // 이 화면은 zod를 싣는다 — zod의 eval 시험이 꺼져 있는지(instrumentation-client.ts)도 함께 본다
  test('승인 대기 화면은 CSP 위반 없이 그려진다', async ({ page }) => {
    const violations = await watchCspViolations(page)
    await page.goto('/pending')
    await expect(page.getByRole('heading', { name: '승인 대기 중입니다' })).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(violations).toEqual([])
  })

  test('없는 경로는 404다', async ({ request }) => {
    const res = await request.get('/no-such-page')
    expect(res.status()).toBe(404)
  })

  // 404 HTML은 빌드 때 한 번 만들어져 주소를 모른다 — 주소를 첫 렌더에 그리면 hydration이 깨진다(React #418)
  test('404 화면은 hydration 오류 없이 요청한 주소를 보여준다', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => { errors.push(e.message) })
    await page.goto('/no-such-page')
    await expect(page.getByText('/no-such-page', { exact: true })).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(errors).toEqual([])
  })
})
