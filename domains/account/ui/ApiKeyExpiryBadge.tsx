'use client'

import { Badge } from '@shared/ui/Badge'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { Account } from '../model/types'

// 서버가 만료·만료 임박으로 판정한 계좌에만 보인다
export function ApiKeyExpiryBadge({ expiry }: { expiry: Account['apiKeyExpiry'] | undefined }) {
  const { labelOf } = useMeta()
  if (expiry?.status !== 'EXPIRED' && expiry?.status !== 'EXPIRING') return null
  return (
    <Badge tone={expiry.status === 'EXPIRED' ? 'error' : 'warn'} size="sm">
      {labelOf('apiKeyExpiryStatuses', expiry.status)}
    </Badge>
  )
}
