import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { FCM_SDK_STORAGE } from './index'

// 우리 코드는 Firebase SDK의 IndexedDB 이름을 직접 연다(index.ts). SDK가 이름을 바꾸면 오류 없이 null만 돌아와
// 로그아웃 뒤에도 푸시가 오거나 옛 토큰이 남는다 — dependabot 묶음으로 SDK가 올라갈 때 여기서 먼저 깨지게 한다
// 실제 SDK는 firebase가 의존하는 @firebase/messaging이다(우리 직접 의존성이 아니다) — firebase 기준으로 찾는다
const fromFirebase = createRequire(createRequire(import.meta.url).resolve('firebase/package.json'))
const SDK_PACKAGE = '@firebase/messaging'
const bundle = readFileSync(fromFirebase.resolve(SDK_PACKAGE), 'utf8')

describe('Firebase SDK 저장소 이름', () => {
  it.each(Object.entries(FCM_SDK_STORAGE))('설치된 @firebase/messaging이 %s 이름 %s를 쓴다', (_, name) => {
    expect(bundle).toMatch(new RegExp(`['"\`]${name}['"\`]`))
  })
})
