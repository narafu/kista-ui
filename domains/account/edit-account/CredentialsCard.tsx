'use client'

import { useState } from 'react'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { z } from 'zod'
import { FormActions } from '@shared/ui/FormActions'
import { FormField } from '@shared/ui/form/FormField'
import { useAppForm, type AppForm } from '@shared/ui/form/useAppForm'
import { Input } from '@/components/ui/input'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { Surface } from '@shared/ui/Surface'
import { apiFieldErrors } from '@shared/api/errors'
import { isEstimatedExpiry, kstTomorrow } from '@domains/account/model/apiKeyExpiry'
import { useUpdateCredentialsMutation } from '@domains/account/hooks/useAccountMutations'
import { BROKER_CREDENTIAL, brokerErrorMessage } from '@domains/account/model/brokerCredentials'
import { SecretInput } from '@domains/account/ui/SecretInput'
import type { Account } from '@domains/account/model/types'
import type { CredentialBroker } from '@domains/account/model/brokerCredentials'

interface Props {
  account: Account
}

const schema = z.object({
  appKey: z.string().trim().min(1, '값을 입력하세요.'),
  secretKey: z.string().trim().min(1, '값을 입력하세요.'),
  apiKeyExpiresOn: z.string(),
})

export function CredentialsCard({ account }: Props) {
  const showExpiry = isEstimatedExpiry(useMeta().findBroker(account.broker)?.apiKeyExpirySource)
  const mutation = useUpdateCredentialsMutation()
  // 재등록을 마치면 비밀 키 칸을 새로 만든다 — "보기"를 켜 둔 상태가 남으면 다음에 넣는 키가 그대로 보인다
  const [secretInputKey, setSecretInputKey] = useState(0)
  const { keyLabel, secretLabel, invalidMessage } = BROKER_CREDENTIAL[account.broker as CredentialBroker]
  const form: AppForm<z.infer<typeof schema>> = useAppForm({
    schema,
    defaultValues: { appKey: '', secretKey: '', apiKeyExpiresOn: '' },
    mutation,
    toPayload: ({ appKey, secretKey, apiKeyExpiresOn }) => ({
      params: { path: { id: account.id } },
      body: { appKey, secretKey, ...(showExpiry && apiKeyExpiresOn ? { apiKeyExpiresOn } : {}) },
    }),
    successMessage: 'API 키를 재등록했습니다',
    onDone: () => {
      form.reset()
      setSecretInputKey((k) => k + 1)
    },
  })

  return (
    <Surface>
      <form onSubmit={form.submit} className="space-y-4">
        <div>
          <SectionTitle className="mb-1">API 키 재등록</SectionTitle>
          <p className="text-sm text-muted-foreground">새 키로 연결 테스트를 통과하면 교체합니다.</p>
        </div>
        <FormField control={form.control} name="appKey" id="credential-key" label={keyLabel} required>
          {(f) => <Input {...f} className="h-12" onChange={(e) => { f.onChange(e); mutation.reset() }} disabled={form.isPending} maxLength={256} autoComplete="off" />}
        </FormField>
        <FormField control={form.control} name="secretKey" id="credential-secret" label={secretLabel} required>
          {(f) => <SecretInput key={secretInputKey} {...f} className="h-12" onChange={(e) => { f.onChange(e); mutation.reset() }} disabled={form.isPending} />}
        </FormField>
        {showExpiry && (
          <FormField control={form.control} name="apiKeyExpiresOn" id="credential-expires-on" label="새 키 만료일" hint="새로 받은 키의 실제 만료일을 아는 경우에만 입력하세요. 비우면 키를 바꾼 경우 오늘부터 1년으로 계산하고, 같은 키면 기존 만료일을 유지합니다.">
            {(f) => <Input {...f} type="date" min={kstTomorrow()} className="h-12" disabled={form.isPending} />}
          </FormField>
        )}
        {/* 필드 거절(fieldErrors)은 useAppForm이 입력칸·버튼 위에 붙이므로 여기서 다시 보이지 않는다 */}
        {mutation.isError && apiFieldErrors(mutation.error).length === 0 && (
          <p role="alert" className="text-sm text-status-error">{brokerErrorMessage(mutation.error, invalidMessage, 'API 키 재등록에 실패했습니다.')}</p>
        )}
        <FormActions form={form} label="API 키 재등록" pendingLabel="연결 확인 중…" />
      </form>
    </Surface>
  )
}
