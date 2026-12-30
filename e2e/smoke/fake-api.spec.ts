import { test, expect } from '@playwright/test'
import { FAKE_TOTAL_USERS } from './fakeApi'
import { signInAs } from './fakeToken'

// 대역 api(fakeApi.ts)로 도는 스모크 — 가짜 AT 클레임으로 proxy 역할·상태 분기를 보고, 서버가 api를 부르는 화면의 골격(제목·표 머리)을 본다.
// 대역은 화면이 그려지는 데 필요한 최소 데이터만 주므로 금액·목록 내용은 단언하지 않는다 — 관리자 개요 통계만 대역 값이 화면에 닿는지 본다.
// 실데이터 흐름은 로컬 kista-api를 쓰는 e2e(playwright.config.ts)가 본다

test.describe('proxy 인증 가드 (가짜 AT)', () => {
  test('USER role의 /admin 접근은 /dashboard로 보낸다', async ({ context, page, baseURL }) => {
    await signInAs(context, baseURL!, { sub: 'e2e-user', role: 'USER', status: 'ACTIVE' })
    await page.goto('/admin')
    await expect(page).toHaveURL('/dashboard')
  })

  test('승인 대기 사용자는 보호 경로에서 /pending으로 간다', async ({ context, page, baseURL }) => {
    const dashboardRequests: string[] = []
    page.on('request', (req) => { if (new URL(req.url()).pathname === '/dashboard') dashboardRequests.push(req.url()) })
    await signInAs(context, baseURL!, { sub: 'e2e-pending', status: 'PENDING' })
    await page.goto('/accounts')
    await expect(page).toHaveURL('/pending')
    await expect(page.getByRole('heading', { name: '승인 대기 중입니다' })).toBeVisible()
    // 화면도 승인 대기로 알고 머문다 — 대시보드로 가려다 proxy에 되돌려지지 않는다
    await page.waitForLoadState('networkidle')
    expect(dashboardRequests).toEqual([])
  })
})

test.describe('대시보드', () => {
  test('인증된 사용자는 대시보드가 렌더링된다', async ({ context, page, baseURL }) => {
    await signInAs(context, baseURL!, { sub: 'e2e-user', role: 'USER', status: 'ACTIVE' })
    await page.goto('/dashboard')
    await expect(page).toHaveURL('/dashboard')
    await expect(page.getByRole('heading', { name: '개요' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '오늘의 주문' })).toBeVisible()
  })

  test('비회원은 대시보드에서 서비스 소개와 로그인 길을 본다', async ({ page }) => {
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
  })
})

test.describe('관리자 (ADMIN)', () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await signInAs(context, baseURL!, { sub: 'e2e-admin', role: 'ADMIN', status: 'ACTIVE' })
  })

  test('ADMIN은 /admin 개요에서 사용자 현황 통계를 본다', async ({ page }) => {
    await page.goto('/admin')
    await expect(page).toHaveURL('/admin')
    await expect(page.getByRole('heading', { name: '개요' })).toBeVisible()
    // "전체" 카드(AdminOverviewContent StatCard)에 대역 통계 값이 보인다 — 통계 조회가 깨지면 '-'나 오류 안내가 남는다
    await expect(page.getByText(String(FAKE_TOTAL_USERS), { exact: true })).toBeVisible()
  })

  test('사용자 목록 테이블이 렌더링된다', async ({ page }) => {
    await page.goto('/admin/users')
    await expect(page.getByRole('table')).toBeVisible()
    await expect(page.getByRole('columnheader', { name: '닉네임' })).toBeVisible()
  })

  // 카드 안의 sr-only 문구(본인 행의 비활성 사유)는 absolute라, 스크롤 상자가 기준 상자가 아니면 페이지 폭을 넓힌다
  test('모바일에서 사용자 목록이 카드로 보이고 페이지는 가로로 밀리지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/admin/users')
    await expect(page.getByRole('list', { name: '사용자 목록' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })
})
