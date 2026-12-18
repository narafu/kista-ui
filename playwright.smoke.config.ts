import { defineConfig } from '@playwright/test'

// api 없는 스모크 — `npm run build` 결과(standalone)를 그대로 띄운다. `npm run test:smoke`가 정적 파일을 standalone에 먼저 복사한다.
// API_BASE_URL은 닿지 않는 주소다 — 서버가 api를 부르는 화면(대시보드 등)은 이 스모크의 대상이 아니다(e2e/smoke 참고)
const port = Number(process.env.SMOKE_PORT ?? 3200)

export default defineConfig({
  testDir: 'e2e/smoke',
  fullyParallel: true,
  reporter: process.env.CI ? 'github' : 'list',
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    browserName: 'chromium',
  },
  webServer: {
    command: 'node .next/standalone/server.js',
    env: { PORT: String(port), HOSTNAME: '127.0.0.1', API_BASE_URL: 'http://127.0.0.1:9' },
    url: `http://127.0.0.1:${port}/login`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
