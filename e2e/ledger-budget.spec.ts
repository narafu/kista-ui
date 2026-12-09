import { test, expect } from '@playwright/test'

// 전략 원장 예산 분기 — 로컬 실데이터로는 만들 수 없는 값만 브라우저 요청을 page.route로 덮는다.
// 쓰기 요청도 브라우저 안에서 가로채 서버에 닿지 않는다(로컬 DB 실데이터 보호)

test.describe('시드 폼 가용 예수금 (USER)', () => {
  test.use({ storageState: 'e2e/.auth/user.json' })

  test('시드가 가용 예수금을 넘어도 경고만 띄우고 등록 요청은 보낸다', async ({ page }) => {
    // 주식 계좌(MOCK·TOSS)를 고른다
    const { items: accounts }: { items: { id: string; broker: string }[] } = await (await page.request.get('/api/accounts')).json()
    const accountId = accounts.find((a) => a.broker === 'MOCK' || a.broker === 'TOSS')?.id
    expect(accountId, 'dev 시드에 MOCK·TOSS 계좌가 있어야 한다').toBeTruthy()

    // 로컬 등록 검증은 availableCash가 항상 null이고 TOSS 시드 계좌는 가짜 자격증명이라 503일 수 있다 — 응답 전체를 고정한다
    // 경고는 서버처럼 입력 예수금이 가용 예수금을 넘을 때만 준다
    await page.route('**/api/accounts/*/trading-cycle-validations', (route) =>
      route.fulfill({ json: {
        fieldErrors: [],
        warnings: (route.request().postDataJSON()?.initialDeposit ?? 0) > 5000
          ? [{ code: 'AVAILABLE_CASH_EXCEEDED', detail: '입력 예수금이 가용 예수금 $5,000.00보다 큽니다.' }]
          : [],
        derived: { basePrice: 80, minSeed: 3000, skipReason: null, availableCash: 5000 },
      } }))
    let createBody: Record<string, unknown> | null = null
    await page.route('**/api/accounts/*/trading-cycles', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      createBody = route.request().postDataJSON()
      await route.fulfill({ status: 500, json: { detail: 'e2e: 등록 요청 차단' } })
    })

    await page.goto(`/accounts/${accountId}/strategies/new`)
    const hint = page.getByText('가용 예수금 $5,000.00', { exact: true })
    await expect(hint).toBeVisible()

    const seed = page.getByLabel('예수금 (USD)')
    await seed.fill('8000')
    // 경고는 예수금 칸에 붙고(같은 금액이 든 문장) 머리 힌트는 빠진다
    await expect(seed).toHaveAccessibleDescription(/입력 예수금이 가용 예수금 \$5,000\.00보다 큽니다\./)
    await expect(hint).toBeHidden()

    const submit = page.getByRole('button', { name: '등록', exact: true })
    await expect(submit).toBeEnabled()
    await submit.click()
    await expect.poll(() => createBody?.initialDeposit).toBe(8000)
  })
})
