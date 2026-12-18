'use client'

import { useEffect } from 'react'
import { onMessage } from 'firebase/messaging'
import { getFirebaseMessaging } from '@shared/lib/firebase'
import { hasPushPermission } from '../api'

export function FcmForegroundListener() {
  useEffect(() => {
    let cancelled = false
    let unsubscribe: (() => void) | undefined
    void getFirebaseMessaging().then((messaging) => {
      if (!messaging || cancelled) return
      unsubscribe = onMessage(messaging, (payload) => {
        if (!hasPushPermission()) return

        const title = payload.notification?.title
        if (!title) return

        const options: NotificationOptions & { image?: string } = {
          icon: '/icon-192.png',
        }
        if (payload.notification?.body) options.body = payload.notification.body
        if (payload.notification?.image) options.image = payload.notification.image

        if (!('serviceWorker' in navigator)) return
        void navigator.serviceWorker.ready.then((registration) => registration.showNotification(title, options)).catch(() => {})
      })
    })
    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [])

  return null
}
