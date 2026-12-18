import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app'
import { getMessaging, isSupported, type Messaging } from 'firebase/messaging'
import { FIREBASE_CONFIG } from './env'

function getFirebaseApp(): FirebaseApp {
  return getApps().length === 0 ? initializeApp(FIREBASE_CONFIG) : getApp()
}

// getMessaging은 미지원 브라우저(iOS Safari 비PWA 등)에서 내부 지원 확인 promise를 처리 없이 reject한다
// (messaging/unsupported-browser) — try/catch로 못 잡으므로 isSupported()를 먼저 확인한다
export async function getFirebaseMessaging(): Promise<Messaging | null> {
  if (typeof window === 'undefined') return null
  if (!(await isSupported().catch(() => false))) return null
  try {
    return getMessaging(getFirebaseApp())
  } catch {
    return null
  }
}
