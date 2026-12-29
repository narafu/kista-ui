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
  },
  // 경로 alias는 tsconfig.json paths 한 곳에 둔다 — Vite 8 내장 해석(resolve.tsconfigPaths)이 그대로 읽는다
  resolve: { tsconfigPaths: true },
})
