// kista-api base URL 결정 SSOT — 서버 런타임 변수 API_BASE_URL 하나다.
// 대체 주소를 두지 않는다: 설정이 빠졌을 때 빌드에 박힌 다른 환경으로 조용히 붙지 않고 바로 실패해야 한다.
export function getApiBaseUrl(): string {
  const url = process.env.API_BASE_URL
  if (!url) throw new Error('API_BASE_URL is not configured')
  return url
}

// proxy.ts처럼 미설정 시 throw 대신 null로 처리해 호출부가 실패를 허용하는 경로용
export function getApiBaseUrlOrNull(): string | null {
  return process.env.API_BASE_URL || null
}

// Firebase 웹 설정 SSOT — shared/lib/firebase.ts(SDK)와 firebase-messaging-sw.js route가 함께 쓴다(SW route는 SDK를 import하지 않으므로 여기 둔다)
export const FIREBASE_CONFIG = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? '',
}

// 카카오 로그인 REST API 키 — 테스트가 값을 바꾸므로 호출 시점에 읽는다(NEXT_PUBLIC_* 리터럴 접근이라 빌드 때 인라인된다)
export function getKakaoClientId(): string | undefined {
  return process.env.NEXT_PUBLIC_KAKAO_CLIENT_ID
}

// FCM 웹 푸시 인증서 키
export const FIREBASE_VAPID_KEY = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY ?? ''
