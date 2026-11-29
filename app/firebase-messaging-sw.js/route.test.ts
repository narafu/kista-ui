import { afterEach, describe, expect, it, vi } from 'vitest'

describe('GET /firebase-messaging-sw.js', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('Firebase 설정 6키를 빈 값도 ""로 포함해 initializeApp에 싣는다', async () => {
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', 'k')
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'p')
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN', '')
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET', '')
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID', 's')
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_APP_ID', 'a')
    const { GET } = await import('./route')
    const body = await (await GET()).text()
    expect(body).toContain(
      'firebase.initializeApp({"apiKey":"k","authDomain":"","projectId":"p","storageBucket":"","messagingSenderId":"s","appId":"a"});',
    )
  })
})
