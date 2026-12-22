import { AlertTriangle } from 'lucide-react'
import { DeleteAccountButton } from '@domains/user/delete-user-account/DeleteAccountButton'
import { Surface } from '@shared/ui/Surface'

export function DangerSection() {
  return (
    <Surface as="section" id="danger" className="border-status-error-border bg-status-error-bg">
      <div className="flex items-center gap-2.5 mb-3"><AlertTriangle className="size-4 text-status-error" /><h2 className="text-sm font-semibold text-status-error">위험 구역</h2></div>
      <p className="text-sm text-muted-foreground mb-4">되돌릴 수 없는 작업입니다.</p>
      <DeleteAccountButton />
    </Surface>
  )
}
