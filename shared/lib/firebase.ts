import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app'
import { getMessaging, type Messaging } from 'firebase/messaging'
import { FIREBASE_CONFIG } from './env'

function getFirebaseApp(): FirebaseApp {
  return getApps().length === 0 ? initializeApp(FIREBASE_CONFIG) : getApp()
}

export function getFirebaseMessaging(): Messaging | null {
  if (typeof window === 'undefined') return null
  try {
    return getMessaging(getFirebaseApp())
  } catch {
    return null
  }
}
