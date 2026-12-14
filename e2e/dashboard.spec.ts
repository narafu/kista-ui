import { test, expect } from '@playwright/test'

test.describe('대시보드 (USER)', () => {
  test.use({ storageState: 'e2e/.auth/user.json' })

  test('인증된 사용자는 대시보드가 렌더링된다', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL('/dashboard')
    await expect(page.getByRole('heading', { name: '개요' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '오늘의 주문' })).toBeVisible()
  })
})

test.describe('대시보드 (비회원)', () => {
  test('비회원은 대시보드에서 서비스 소개와 로그인 길을 본다', async ({ browser }) => {
    const context = await browser.newContext() // storageState 없음
    const page = await context.newPage()
    await page.goto('/dashboard')
    await expect(page).toHaveURL('/dashboard')
    await expect(page.getByRole('heading', { name: '해외주식 분할매매를 증권사 API로 자동 실행합니다' })).toBeVisible()
    await expect(page.getByRole('link', { name: '로그인하고 시작하기' })).toHaveAttribute('href', '/login?next=/dashboard')
    await expect(page.getByRole('heading', { name: '오늘의 주문' })).toHaveCount(0)
    // 비회원 메뉴는 대시보드와 로그인뿐 — 뷰포트에 보이는 쪽(PC 사이드바 / 모바일 하단바)만 본다
    const nav = page.getByRole('navigation', { name: '주요 메뉴' }).filter({ visible: true })
    await expect(nav.getByRole('link', { name: '대시보드' })).toBeVisible()
    await expect(nav.getByRole('link', { name: /^(계좌|통계|가계부|설정)$/ })).toHaveCount(0)
    await expect(page.getByRole('link', { name: '로그인' }).filter({ visible: true }).first()).toBeVisible()
    await context.close()
  })
})
