import { test, expect } from '@playwright/test'

// 실제 kista-api 응답 → 정규화 → 렌더 경로 스모크. dev 시드 데이터에 의존하므로 특정 전략·금액은 단언하지 않는다.
// 원장 부족 배지 같은 분기는 컴포넌트 단위 테스트가 맡는다
test.describe('전략 (USER)', () => {
  test.use({ storageState: 'e2e/.auth/user.json' })

  test('계좌 상세에 전략 카드가 표시된다', async ({ page }) => {
    // 전 계좌 전략 목록(/strategies)은 /accounts로 병합됐다 — 계좌 카드는 계좌 상세 링크 하나이고 전략 카드는 상세에 있다
    await page.goto('/strategies')
    await expect(page).toHaveURL('/accounts')
    await expect(page.getByRole('heading', { name: '계좌 목록' })).toBeVisible()
    await page.locator('a[href^="/accounts/"]:not([href="/accounts/new"])').filter({ visible: true }).first().click()
    // 카드는 모바일·PC 레이아웃을 둘 다 마운트하고 하나를 숨긴다 — 보이는 쪽만 본다
    await expect(page.locator('a[href*="/strategies/"]').filter({ visible: true }).first()).toBeVisible()
  })

  test('전략 등록 폼은 예수금을 직접 입력받는다', async ({ page }) => {
    await page.goto('/accounts')
    const href = await page.locator('a[href^="/accounts/"]:not([href="/accounts/new"])').first().getAttribute('href')
    const accountId = href?.split('/')[2]
    expect(accountId).toBeTruthy()

    await page.goto(`/accounts/${accountId}/strategies/new`)
    await expect(page.getByRole('heading', { name: '전략 등록' })).toBeVisible()
    await expect(page.getByLabel('예수금 (USD)')).toBeEditable()
  })

  test('설정 화면에 잔고검증 항목이 없다', async ({ page }) => {
    await page.goto('/settings')
    await expect(page.getByRole('heading', { name: '계정 설정' })).toBeVisible()
    await expect(page.getByText(/잔고 ?검증/)).toHaveCount(0)
  })

  test('투자금 추가 폼은 칸 아래에 오류를 보이고 확인 다이얼로그에서 취소할 수 있다', async ({ page }) => {
    // 실제 데이터가 있는 로컬 DB라 최종 "추가 확정"은 절대 누르지 않는다
    const { seed, hasSeed } = await import('../scripts/shared/seed.mjs')
    test.skip(!hasSeed('capital'), 'MOCK 계좌에 진행 중 사이클이 있는 무한매수·DCA 전략 없음 — 투자금 버튼은 사이클 진행 중에만 보인다')
    await page.goto(`/accounts/${seed.capital.accountId}/strategies/${seed.capital.strategyId}`)
    await page.getByRole('button', { name: '투자금 추가' }).click()
    await expect(page.getByRole('dialog', { name: '투자금 추가' })).toBeVisible()

    await page.getByRole('button', { name: '추가', exact: true }).click()
    await expect(page.getByText('추가할 예수금이나 주식 수를 입력하세요.')).toBeVisible()
    // 모든 전략이 예수금과 주식을 함께 받는다
    await expect(page.getByLabel('추가 주식 수')).toBeVisible()

    await page.getByLabel('추가 예수금').fill('0.01')
    await page.getByRole('button', { name: '추가', exact: true }).click()
    await expect(page.getByText('투자금을 추가하시겠습니까?')).toBeVisible()
    await page.getByRole('button', { name: '취소' }).click()
    await expect(page.getByText('투자금을 추가하시겠습니까?')).toHaveCount(0)
  })

  test('투자금 인출 폼은 칸 아래에 오류를 보이고 확인 다이얼로그에서 취소할 수 있다', async ({ page }) => {
    // 실제 데이터가 있는 로컬 DB라 최종 "인출 확정"은 절대 누르지 않는다
    const { seed, hasSeed } = await import('../scripts/shared/seed.mjs')
    test.skip(!hasSeed('capital'), 'MOCK 계좌에 진행 중 사이클이 있는 무한매수·DCA 전략 없음 — 투자금 버튼은 사이클 진행 중에만 보인다')
    await page.goto(`/accounts/${seed.capital.accountId}/strategies/${seed.capital.strategyId}`)
    // 인출은 더보기 메뉴 안에 있다
    await page.getByRole('button', { name: '더보기' }).click()
    await page.getByRole('menuitem', { name: '투자금 인출' }).click()
    await expect(page.getByRole('dialog', { name: '투자금 인출' })).toBeVisible()

    await page.getByRole('button', { name: '인출', exact: true }).click()
    await expect(page.getByText('인출할 예수금이나 주식 수를 입력하세요.')).toBeVisible()

    await page.getByLabel('인출 예수금').fill('0.01')
    await page.getByRole('button', { name: '인출', exact: true }).click()
    await expect(page.getByText('투자금을 인출하시겠습니까?')).toBeVisible()
    await page.getByRole('button', { name: '취소' }).click()
    await expect(page.getByText('투자금을 인출하시겠습니까?')).toHaveCount(0)
  })

  test('VR 투자금 추가 다이얼로그는 주식 칸과 현재 사이클 반영 안내를 보이고 확인 단계에서 취소할 수 있다', async ({ page }) => {
    // 실제 데이터가 있는 로컬 DB라 최종 "추가 확정"은 절대 누르지 않는다
    const { seed, hasSeed } = await import('../scripts/shared/seed.mjs')
    test.skip(!hasSeed('vrCapital'), 'MOCK 계좌에 INJECT_CAPITAL을 쓸 수 있는 VR 전략 없음 — kista-api scripts/dev-seed/seed.sh 확인')
    await page.goto(`/accounts/${seed.vrCapital.accountId}/strategies/${seed.vrCapital.strategyId}`)
    await page.getByRole('button', { name: '투자금 추가' }).click()
    const dialog = page.getByRole('dialog', { name: '투자금 추가' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByLabel('추가 주식 수')).toBeVisible()
    await expect(dialog.getByText(/현재 사이클 안에서 바로 반영됩니다/)).toBeVisible()

    await dialog.getByLabel('추가 예수금').fill('1')
    await dialog.getByRole('button', { name: '추가', exact: true }).click()
    await expect(page.getByText('투자금을 추가하시겠습니까?')).toBeVisible()
    await page.getByRole('button', { name: '취소' }).click()
    await expect(page.getByText('투자금을 추가하시겠습니까?')).toHaveCount(0)
  })
})
