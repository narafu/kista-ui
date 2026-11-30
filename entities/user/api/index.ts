import { clientFetch } from '@shared/lib/api-client'

// /api/auth/reapply-done은 프록시가 아니라 Next Route Handler(app/api/auth/reapply-done)가 받고 OpenAPI 스펙에 없다 — $api로 못 부른다
export async function reapply(): Promise<void> {
  await clientFetch<void>('/api/auth/reapply-done', { method: 'POST' })
}
