export type { UserStatus, UserRole, NotificationChannel } from '@shared/lib/api-schema'
import type { Schema } from '@shared/lib/api-schema'

export type User = Schema<'UserResponse'>

// kista-api UserSettings.DEFAULT_STRATEGY_SUGGESTIONS와 동일한 값 — 쿼리 로딩 전 폴백으로 쓴다.
export const DEFAULT_STRATEGY_SUGGESTIONS = ['VR', 'INFINITE', 'PRIVACY', 'DCA']
