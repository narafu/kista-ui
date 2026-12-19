import { defineConfig } from '@playwright/test'

// kista-api 없는 스모크 — `npm run build` 결과(standalone)를 그대로 띄운다. `npm run test:smoke`가 정적 파일을 standalone에 먼저 복사한다.
// API_BASE_URL은 global-setup이 띄우는 대역 api(e2e/smoke/fakeApi.ts)다 — 화면 골격과 인증 분기만 보고, 실데이터 흐름은 `test:e2e`가 본다
const port = Number(process.env.SMOKE_PORT ?? 3200)
const fakeApiPort = Number(process.env.FAKE_API_PORT ?? 3299)

export default defineConfig({
  testDir: 'e2e/smoke',
  globalSetup: './e2e/smoke/global-setup.ts',
  fullyParallel: true,
  reporter: process.env.CI ? 'github' : 'list',
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    browserName: 'chromium',
  },
  webServer: {
    command: 'node .next/standalone/server.js',
    env: { PORT: String(port), HOSTNAME: '127.0.0.1', API_BASE_URL: `http://127.0.0.1:${fakeApiPort}` },
    url: `http://127.0.0.1:${port}/login`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
