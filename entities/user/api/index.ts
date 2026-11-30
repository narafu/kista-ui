import { ApiError } from '@shared/api/errors'
import { fetchWithSession } from '@shared/lib/auth/browserSession'

// /api/auth/reapply-done은 프록시가 아니라 Next Route Handler(app/api/auth/reapply-done)가 받고 OpenAPI 스펙에 없다 — $api로 못 부른다
export async function reapply(): Promise<void> {
  const res = await fetchWithSession(() => globalThis.fetch('/api/auth/reapply-done', { method: 'POST' }))
  if (res.ok) return
  let body: unknown = null
  try { body = await res.json() } catch {}
  throw new ApiError(res.status, body)
}
