import type { FullConfig } from '@playwright/test'
import { startFakeApi } from './fakeApi'

// standalone 서버의 API_BASE_URL(playwright.smoke.config.ts webServer.env)이 가리키는 대역 api를 테스트 동안 띄운다
export default async function globalSetup(config: FullConfig) {
  const apiBase = config.webServer?.env?.API_BASE_URL
  if (!apiBase) throw new Error('webServer.env.API_BASE_URL이 없다 — playwright.smoke.config.ts 확인')
  return startFakeApi(Number(new URL(apiBase).port))
}
