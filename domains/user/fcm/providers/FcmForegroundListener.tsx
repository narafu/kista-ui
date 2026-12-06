'use client'

import { useEffect } from 'react'
import { onMessage } from 'firebase/messaging'
import { getFirebaseMessaging } from '@shared/lib/firebase'
import { hasPushPermission } from '../api'

export function FcmForegroundListener() {
  useEffect(() => {
    const messaging = getFirebaseMessaging()
    if (!messaging) return

    return onMessage(messaging, (payload) => {
      if (!hasPushPermission()) return

      const title = payload.notification?.title
      if (!title) return

      const options: NotificationOptions & { image?: string } = {
        icon: '/icon-192.png',
      }
      if (payload.notification?.body) options.body = payload.notification.body
      if (payload.notification?.image) options.image = payload.notification.image

      if (!('serviceWorker' in navigator)) return
      void navigator.serviceWorker.ready
        .then((registration) => registration.showNotification(title, options))
        .catch(() => {})
    })
  }, [])

  return null
}
