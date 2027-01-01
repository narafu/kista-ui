import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    globals: true,
    env: { TZ: 'UTC' },
    // Node 25+ 내장 Web Storage(--localstorage-file 없으면 undefined)가 jsdom의 localStorage를 가린다 — 끄고 jsdom 것을 쓴다
    execArgv: ['--no-experimental-webstorage'],
    exclude: [...configDefaults.exclude, '**/.next/**', 'e2e/**', '**/.claude/**', '**/.worktrees/**'],
    // 커버리지 기준선 — 분모는 화면 코드 전체(테스트가 하나도 안 닿는 파일도 센다). 2027-01-01에 잰 값보다 조금 낮게 잡아
    // 지금보다 떨어지면 CI(npm run test:coverage)가 막는다. 테스트를 더해 올라가면 기준선도 따라 올린다(내리지 않는다)
    coverage: {
      provider: 'v8',
      include: ['{app,screens,domains,shared,components}/**/*.{ts,tsx}', 'proxy.ts'],
      reporter: ['text-summary', 'html'],
      thresholds: { statements: 89, branches: 86, functions: 86.5, lines: 90 },
    },
  },
  // 경로 alias는 tsconfig.json paths 한 곳에 둔다 — Vite 8 내장 해석(resolve.tsconfigPaths)이 그대로 읽는다
  resolve: { tsconfigPaths: true },
})
