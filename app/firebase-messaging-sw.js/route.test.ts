import { afterEach, describe, expect, it, vi } from 'vitest'
import firebasePackage from 'firebase/package.json'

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

  it('compat 스크립트를 설치된 firebase 패키지와 같은 버전으로 불러온다', async () => {
    const { GET } = await import('./route')
    const body = await (await GET()).text()
    const versions = [...body.matchAll(/firebasejs\/([^/]+)\//g)].map((m) => m[1])

    expect(versions).toHaveLength(2)
    expect(new Set(versions)).toEqual(new Set([firebasePackage.version]))
  })
})
