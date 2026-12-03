import type { UserStatus } from './types'

/**
 * 상태별 시맨틱 톤 — Badge 컴포넌트의 tone prop과 함께 사용.
 */
export const USER_STATUS_TONE: Record<UserStatus, 'ok' | 'warn' | 'error'> = {
  ACTIVE: 'ok',
  PENDING: 'warn',
  REJECTED: 'error',
}

const USER_STATUS_COLOR_VAR: Record<UserStatus, string> = {
  ACTIVE: 'var(--status-ok)',
  PENDING: 'var(--warn)',
  REJECTED: 'var(--status-error)',
}

/**
 * 상태 톤을 CSS 변수로 변환.
 * 사용자 본인 화면에서 인라인 color 스타일링에 사용.
 */
export function userStatusColorVar(status: UserStatus): string {
  return USER_STATUS_COLOR_VAR[status]
}
