'use client'

import { SectionTitle } from '@shared/ui/SectionTitle'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { $api } from '@shared/api/client'
import { z } from 'zod'
import { AlertTriangle } from 'lucide-react'
import { blockTriggerWhile } from '@shared/ui/blockTriggerWhile'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { buttonVariants } from '@/components/ui/button-variants'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@shared/lib/utils'
import { fmtDate } from '@shared/lib/format/date'
import { Surface } from '@shared/ui/Surface'
import { isMockBroker } from '@shared/lib/api-schema'
import { FormActions } from '@shared/ui/FormActions'
import { FormField } from '@shared/ui/form/FormField'
import { useAppForm } from '@shared/ui/form/useAppForm'
import { isEstimatedExpiry, kstTomorrow } from '@domains/account/model/apiKeyExpiry'
import { useUpdateAccountMutation, useDeleteAccountMutation } from '@domains/account/hooks/useAccountMutations'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { CredentialsCard } from './CredentialsCard'

interface Props {
  accountId: string
  // 페이지가 서버에서 막 받은 별칭 — 브라우저 캐시에 옛 값이 남아 있으면 첫 렌더가 그 값이라, 그대로 저장하면 다른 기기에서 바꾼 별칭을 되돌린다
  nickname: string
}

const schema = z.object({
  nickname: z.string().trim().min(1, '계좌 별칭을 입력하세요.'),
  apiKeyExpiresOn: z.string(),
})

export function EditAccountForm({ accountId, nickname }: Props) {
  // 페이지가 서버에서 채운 단건 캐시를 읽는다 — 키를 재등록하면 만료일 안내가 새 값으로 바뀐다
  const { data: account } = $api.useSuspenseQuery('get', '/api/accounts/{id}', { params: { path: { id: accountId } } })
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  // 삭제 성공 뒤 목록으로 이동하기 전까지 다이얼로그가 열려 있어 확인이 다시 눌리지 않게 잠근다. 실패하면 켜지지 않는다
  const [leaving, setLeaving] = useState(false)
  const showExpiry = isEstimatedExpiry(useMeta().findBroker(account.broker)?.apiKeyExpirySource)
  const router = useRouter()

  const updateMutation = useUpdateAccountMutation()
  const deleteMutation = useDeleteAccountMutation()
  const form = useAppForm({
    schema,
    // 저장된 추정 만료일은 미리 채우지 않는다 — 과거 날짜가 그대로 전송돼 별칭 수정까지 실패하는 걸 막는다
    defaultValues: { nickname, apiKeyExpiresOn: '' },
    mutation: updateMutation,
    toPayload: ({ nickname, apiKeyExpiresOn }) => ({
      params: { path: { id: account.id } },
      body: { nickname, ...(showExpiry && apiKeyExpiresOn ? { apiKeyExpiresOn } : {}) },
    }),
    successMessage: '계좌를 수정했습니다',
    onDone: () => router.push(`/accounts/${account.id}`),
  })

  const deleteBlocked = deleteMutation.isPending || leaving
  // 칸은 비워 두므로(위 defaultValues) 지금 저장된 만료일을 안내에 보여 빈칸이 "만료일 없음"으로 읽히지 않게 한다
  const savedExpiry = account.apiKeyExpiry?.expiresOn
  const expiryHint = `${savedExpiry ? `지금 만료일은 ${fmtDate(savedExpiry)}입니다. ` : ''}증권사에서 확인한 실제 만료일로 바꿀 때만 입력하세요.`

  function handleDelete() {
    deleteMutation.mutate({ params: { path: { id: account.id } } }, {
      onSuccess: () => {
        setLeaving(true)
        toast.success('계좌를 삭제했습니다')
        router.push('/accounts')
      },
    })
  }

  return (
    <div className="space-y-4">
      <Surface>
        <form onSubmit={form.submit} className="space-y-4">
          <SectionTitle>계좌 정보 수정</SectionTitle>

          <FormField control={form.control} name="nickname" label="계좌 별칭" required>
            {(f) => <Input {...f} disabled={form.isPending} maxLength={100} />}
          </FormField>

          {account.accountNoMasked != null && (
            <div className="space-y-2">
              <Label htmlFor="accountNo">계좌번호</Label>
              <Input
                id="accountNo"
                defaultValue={account.accountNoMasked}
                disabled
              />
              <p className="text-sm text-muted-foreground">계좌번호는 변경할 수 없습니다.</p>
            </div>
          )}

          {showExpiry && (
            <FormField control={form.control} name="apiKeyExpiresOn" id="edit-expires-on" label="API 키 만료일" hint={expiryHint}>
              {(f) => <Input {...f} type="date" min={kstTomorrow()} disabled={form.isPending} />}
            </FormField>
          )}

          <p className="text-sm text-muted-foreground">
            전략은 계좌 상세 화면에서 등록·수정할 수 있습니다.
          </p>

          <FormActions sticky="card" cancelHref={`/accounts/${account.id}`} form={form} label="저장" className="pt-2" />
        </form>
      </Surface>

      {!isMockBroker(account.broker) && <CredentialsCard account={account} />}

      <Surface className="border-status-error-border bg-status-error-bg">
        <div className="flex items-center gap-2.5 mb-3">
          <AlertTriangle className="size-4 text-status-error" />
          <h2 className="text-sm font-semibold text-status-error">위험 구역</h2>
        </div>
        <p className="text-sm text-muted-foreground mb-4">
          계좌를 삭제하면 {isMockBroker(account.broker) ? '' : '증권사에 접수된 '}미체결 주문을 먼저 취소하고, 이 계좌의 전략과 거래 기록을 더 이상 볼 수 없습니다.
        </p>

        <ConfirmDialog
          trigger={
            <button
              type="button"
              aria-disabled={deleteBlocked}
              onClick={blockTriggerWhile(deleteBlocked)}
              className={cn(buttonVariants({ variant: 'destructive' }), 'w-full')}
            >
              계좌 삭제
            </button>
          }
          open={isDeleteOpen}
          onOpenChange={setIsDeleteOpen}
          size="default"
          title="계좌 삭제 확인"
          description={
            <>
              이 작업은 되돌릴 수 없습니다. 계속하려면 계좌 별칭{' '}
              <strong className="text-foreground">{account.nickname}</strong>을(를) 정확히 입력하세요.
            </>
          }
          typeToConfirm={account.nickname}
          confirmLabel="영구 삭제"
          pendingLabel="삭제 중…"
          onConfirm={handleDelete}
          pending={deleteBlocked}
        />
      </Surface>
    </div>
  )
}
