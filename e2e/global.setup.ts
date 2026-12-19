import { mkdirSync, writeFileSync } from 'fs'
import { test as setup, expect } from '@playwright/test'

// dev 토큰(kista-api local 프로파일 전용)으로 kista-token 쿠키만 담긴 storageState를 만든다. proxy가 첫 요청에서 /me로 검증한다.
// 푸시 안내 토스트(FcmAutoRegister)는 닫아 둔 상태로 시작한다 — headless는 알림이 차단이라 계속 떠서 오른쪽 위 버튼을 가린다.
function storageState(accessToken: string, origin: string) {
  return {
    cookies: [
      {
        name: 'kista-token',
        value: accessToken,
        domain: 'localhost',
        path: '/',
        expires: -1,
        httpOnly: true,
        secure: false,
        sameSite: 'Lax' as const,
      },
    ],
    origins: [{ origin, localStorage: [{ name: 'kista-push-prompt-snoozed-at', value: String(Date.now()) }] }],
  }
}

setup('dev 토큰으로 격리된 E2E storageState 생성', async ({ request, baseURL }) => {
  mkdirSync('e2e/.auth', { recursive: true })
  // 정적 import하면 같은 워커에서 seed.mjs가 browser.mjs를 ESM으로 다시 읽을 때 export를 못 찾는다(playwright의 .mjs 변환 캐시)
  const { API_BASE, devToken } = await import('../scripts/shared/browser.mjs')

  const tokens: Record<string, string> = {}
  for (const [role, file] of [
    ['user', 'user.json'],
    ['e2e', 'account-cache.json'], // dev 시드가 없는 빈 사용자(...0003)
  ] as const) {
    tokens[role] = await devToken(role)
    writeFileSync(`e2e/.auth/${file}`, JSON.stringify(storageState(tokens[role], baseURL!)))
  }

  // 계좌 GET으로 매매 경로까지 확인한다
  const accounts = await request.get(`${API_BASE}/api/accounts`, {
    headers: { Authorization: `Bearer ${tokens.e2e}` },
  }).catch(() => null)
  expect(
    accounts?.ok(),
    `매매 경로 확인 실패(${accounts?.status() ?? '응답 없음'}) — 로컬 kista-api(KISTA_ROLE=all)가 ${API_BASE}에 떠 있는지 확인`,
  ).toBe(true)
})
