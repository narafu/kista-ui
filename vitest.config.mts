import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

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
  resolve: {
    alias: {
      '@domains': path.resolve(import.meta.dirname, './domains'),
      '@screens': path.resolve(import.meta.dirname, './screens'),
      '@shared': path.resolve(import.meta.dirname, './shared'),
      '@testing': path.resolve(import.meta.dirname, './testing'),
      '@/lib': path.resolve(import.meta.dirname, './lib'),
      '@/components': path.resolve(import.meta.dirname, './components'),
    },
  },
})
