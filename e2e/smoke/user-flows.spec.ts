import { test, expect, type Page } from '@playwright/test'
import { signInAs } from './fakeToken'

// 실제 브라우저에서만 드러나는 사용자 흐름 — 이력·인증 리다이렉트·폼과 서버 검증의 연결. 브라우저가 부르는 응답은 page.route로 고정한다.
// 문구·분기의 세부는 컴포넌트 테스트가 본다

test.beforeEach(async ({ context, baseURL }) => {
  await signInAs(context, baseURL!, { sub: 'e2e-user', role: 'USER', status: 'ACTIVE' })
})

const NEW_STRATEGY = '/accounts/a1/strategies/new'

// 경고는 서버처럼 입력 예수금이 가용 예수금을 넘을 때만 준다
async function fakeStrategyValidation(page: Page) {
  await page.route('**/api/accounts/*/trading-cycle-validations', (route) =>
    route.fulfill({ json: {
      fieldErrors: [],
      warnings: (route.request().postDataJSON()?.initialDeposit ?? 0) > 5000
        ? [{ code: 'AVAILABLE_CASH_EXCEEDED', detail: '입력 예수금이 가용 예수금 $5,000.00보다 큽니다.' }]
        : [],
      derived: { basePrice: 80, minSeed: 3000, skipReason: null, availableCash: 5000 },
    } }))
}

test('시드가 가용 예수금을 넘어도 경고만 띄우고 등록 요청은 보낸다', async ({ page }) => {
  await fakeStrategyValidation(page)
  let createBody: Record<string, unknown> | null = null
  await page.route('**/api/accounts/*/trading-cycles', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    createBody = route.request().postDataJSON()
    await route.fulfill({ status: 500, json: { detail: '등록 요청 차단' } })
  })

  await page.goto(NEW_STRATEGY)
  const hint = page.getByText('가용 예수금 $5,000.00', { exact: true })
  await expect(hint).toBeVisible()

  const seed = page.getByLabel('예수금 (USD)')
  await seed.fill('8000')
  // 경고는 예수금 칸에 붙고, 머리 힌트(가용 예수금)는 그대로 둔다
  await expect(seed).toHaveAccessibleDescription(/입력 예수금이 가용 예수금 \$5,000\.00보다 큽니다\./)
  await expect(hint).toBeVisible()

  await page.getByRole('button', { name: '등록', exact: true }).click()
  await expect.poll(() => createBody?.initialDeposit).toBe(8000)
})

test('규칙을 고치다 뒤로 가면 버릴지 묻고, 버리면 화면을 떠나지 않고 규칙 목록으로 돌아온다', async ({ page }) => {
  await fakeStrategyValidation(page)
  await page.goto(NEW_STRATEGY)
  await page.getByRole('button', { name: /적립식/ }).click()

  const addRule = page.getByRole('button', { name: '매수 규칙 추가' })
  await addRule.click()
  await page.getByLabel('회차당 금액').fill('300')
  await page.goBack()
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText('고친 내용을 버리시겠습니까?')
  await confirm.getByRole('button', { name: '취소' }).click()
  await expect(page.getByLabel('회차당 금액')).toHaveValue('300')

  // 취소한 뒤에도 뒤로 가기는 다시 한 번만 묻는다
  await page.goBack()
  await confirm.getByRole('button', { name: '버리기' }).click()
  await expect(addRule).toBeVisible()
  await expect(page).toHaveURL(NEW_STRATEGY)
})

test('일괄 등록 응답을 받지 못한 줄은 포함을 끄고 저장 확인이 필요하다고 알린다', async ({ page }) => {
  const path = [{ id: 'c1', name: '월급', sortOrder: 0 }]
  const item = { id: 't1', categoryId: 'c1', categoryName: '월급', categoryPath: path, memo: '본봉', amount: 1000 }
  const empty = { asset: [], income: [], expense: [], saving: [] }
  await page.route('**/api/finance/monthly-closings', (route) => route.fulfill({ json: { items: [] } }))
  await page.route('**/api/finance/groups', (route) => route.fulfill({ json: { items: [] } }))
  // 첫 요청한 달(소스월)에만 기록이 있다 — 대상월에 기록이 있으면 확정 전에 한 번 더 묻는다
  let sourceMonth: string | null = null
  await page.route('**/api/finance/bulk-register/preview*', (route) => {
    const month = new URL(route.request().url()).searchParams.get('sourceMonth')
    sourceMonth ??= month
    return route.fulfill({ json: month === sourceMonth ? { ...empty, income: [{ id: 'c1', name: '월급', sortOrder: 0, items: [item], children: [] }] } : empty })
  })
  await page.route('**/api/finance/bulk-register', (route) => route.fulfill({ status: 502, body: '' }))

  await page.goto('/finance/bulk-register')
  const include = page.getByRole('switch', { name: /본봉.*포함/ })
  await expect(include).toBeChecked()
  const submit = page.getByRole('button', { name: '일괄 등록하기' })
  await submit.click()

  await expect(page.getByText('저장 확인 필요', { exact: true })).toBeVisible()
  await expect(include).not.toBeChecked()
  await expect(submit).toBeDisabled()
})

// 본문 안 sr-only 문구는 absolute라, 본문 스크롤 상자(main)가 기준 상자가 아니면 문서 높이가 늘어난다.
// 그러면 목록으로 옮기는 scrollIntoView가 문서까지 스크롤해 하단 메뉴가 화면 위로 밀려 올라온다
test('모바일에서 예산 행을 눌러 짧은 내역으로 옮겨도 하단 메뉴는 화면 아래에 남는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const categories = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, type: 'EXPENSE', name: `분류${i}`, sortOrder: i, system: false, children: [] }))
  const amounts = { allocated: 1000, actual: 100, remaining: 900, usageRatio: 0.1 }
  await page.route('**/api/finance/**', (route) => {
    const { pathname, searchParams } = new URL(route.request().url())
    if (pathname.endsWith('/categories')) return route.fulfill({ json: { items: searchParams.get('type') === 'EXPENSE' ? categories : [] } })
    if (pathname.endsWith('/budget-progress')) {
      const nodes = categories.map(({ id, name }) => ({ categoryId: id, categoryName: name, depth: 0, isGroup: false, budgetId: id, ...amounts, children: [] }))
      return route.fulfill({ json: { nodes, unbudgeted: [], total: { ...amounts, unbudgeted: 0 } } })
    }
    if (/\/(transactions|groups|monthly-closings)$/.test(pathname)) return route.fulfill({ json: { items: [], hasMore: false } })
    return route.fulfill({ status: 404, json: {} })
  })

  await page.goto('/finance/expense')
  await page.getByRole('button', { name: /분류11.*내역 보기/ }).click()
  // 본문은 목록 쪽으로 실제로 움직였고, 문서는 움직이지 않았다
  await expect.poll(() => page.getByRole('main').evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
  const nav = page.getByRole('navigation', { name: '주요 메뉴' }).filter({ visible: true })
  expect(await nav.evaluate((el) => Math.round(el.getBoundingClientRect().bottom))).toBe(844)
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(844)
})

test('세션이 만료되면 대시보드로 보내고 로그아웃된 이유를 알린다', async ({ page }) => {
  // RT 쿠키가 없어 갱신(/api/auth/refresh)은 실제로 거절된다
  await page.route('**/api/finance/**', (route) => route.fulfill({ status: 401, json: { error: 'TOKEN_EXPIRED' } }))
  await page.goto('/finance/bulk-register')
  await expect(page.getByText('세션이 만료되어 로그아웃되었습니다. 다시 로그인해주세요.')).toBeVisible()
  await expect(page).toHaveURL('/dashboard')
  await expect(page.getByRole('link', { name: '로그인하고 시작하기' })).toBeVisible()
})

// 로딩 화면이 있는 라우트의 404는 서버가 로딩 화면을 보낸 뒤 정해져 React가 화면을 다시 그린다. 이때 푸시 사용자의 FcmBridge가
// 코드를 늦게 받아 붙으면 React가 복구 오류(#419)를 window로 던진다 — 정상 동작이라 오류 로그에 쌓지 않는다.
// 오류가 나는지는 코드를 받는 시점에 달려 있어 전제로 두지 않는다. 거르는 규칙은 GlobalErrorReporter.test.tsx가 고정한다
test('없는 기록의 주소는 404 화면을 보여주고 오류로 보고하지 않는다', async ({ page }) => {
  const reports: unknown[] = []
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { id: 'e2e-user', status: 'ACTIVE', role: 'USER', notificationChannel: 'FCM' } }))
  await page.route('**/api/client-errors', (route) => {
    reports.push(route.request().postDataJSON())
    return route.fulfill({ status: 204, body: '' })
  })
  await page.goto('/finance/no-such-record/edit')
  await expect(page.getByRole('heading', { name: /찾을 수 없/ })).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(reports).toEqual([])
})
