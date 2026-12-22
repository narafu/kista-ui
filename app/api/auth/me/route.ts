import { NextResponse, type NextRequest } from 'next/server'
import { getAuthToken } from '@shared/lib/auth/token'
import { getApiBaseUrl } from '@shared/lib/env'
import { clearSession } from '@shared/lib/auth/session'
import { fetchUpstream, noContent, noStore, relayUpstreamError, unauthorizedJson } from '@shared/lib/proxy/routeHelpers'
import { rejectCrossSiteWrite } from '@shared/lib/proxy/originGuard'

export async function GET() {
  return noStore(await getMe())
}

async function getMe() {
  const token = await getAuthToken()
  if (!token) return unauthorizedJson()

  const res = await fetchUpstream(`${getApiBaseUrl()}/api/auth/me`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  }, 'auth/me GET')

  if (!res.ok) return relayUpstreamError(res, 'auth/me GET', 'GET')
  return NextResponse.json(await res.json())
}

export async function DELETE(request: NextRequest) {
  return rejectCrossSiteWrite(request) ?? noStore(await deleteMe())
}

async function deleteMe() {
  const token = await getAuthToken()
  if (!token) return unauthorizedJson()

  const res = await fetchUpstream(`${getApiBaseUrl()}/api/auth/me`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  }, 'auth/me DELETE')

  if (!res.ok) return relayUpstreamError(res, 'auth/me DELETE', 'DELETE')

  // 탈퇴 성공 — 세션 쿠키 전부(RT 포함 — 지운 사용자의 RT를 남기지 않는다)
  const response = noContent()
  clearSession(response)
  return response
}
