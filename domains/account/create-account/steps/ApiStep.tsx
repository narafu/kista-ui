'use client'

import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { isEstimatedExpiry, kstTomorrow } from '@domains/account/model/apiKeyExpiry'
import { BROKER_CREDENTIAL, type CredentialBroker } from '@domains/account/model/brokerCredentials'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { FormField } from '@shared/ui/form/FormField'
import type { StepField, StepForm } from '../createAccountForm'
import { SecretInput } from '@domains/account/ui/SecretInput'
import type { ConnectionTestMutation } from '@domains/account/hooks/useAccountMutations'
import { ConnectionTest } from './ConnectionTest'
import { StepHeading, type StepHeadingRef } from './StepHeading'

interface Props {
  headingRef?: StepHeadingRef
  form: StepForm
  // 결과를 스테퍼가 들고 있어 단계를 오가도 키가 그대로면 다시 테스트하지 않는다
  connectionTest: ConnectionTestMutation
  onNext: (fields: StepField[]) => void
  onBack: () => void
}

// 증권사별 키 발급 안내. 입력 항목 이름은 BROKER_CREDENTIAL이 정한다
const KEY_GUIDE = {
  TOSS: {
    title: '토스증권 API 키 입력',
    desc: '토스증권 Open API 자격증명을 입력하세요.',
    linkHref: 'https://www.tossinvest.com',
    linkLabel: '토스증권 API 키 발급',
    hint: '로그인 후 우측 하단 [설정 - Open API] 메뉴에서 API 키를 발급받을 수 있습니다.',
  },
  MERITZ: {
    title: '메리츠증권 API 키 입력',
    desc: '메리츠증권 Open API 자격증명을 입력하세요.',
    linkHref: 'https://openapi.imeritz.com',
    linkLabel: '메리츠증권 Open API 키 발급',
    hint: '메리츠증권 Open API 포털에 로그인한 뒤 API 키를 발급받을 수 있습니다.',
  },
} as const satisfies Record<CredentialBroker, unknown>

const KEY_FIELDS: StepField[] = ['apiKey', 'apiSecret']
const CONNECTION_REQUIRED = '연결 테스트를 먼저 통과하세요.'

export function ApiStep({ headingRef, form, connectionTest, onNext, onBack }: Props) {
  const { findBroker } = useMeta()

  // MOCK은 이 스텝을 렌더하지 않는다(CreateAccountStepper가 건너뜀)
  const broker = form.getValues('broker') as CredentialBroker
  const config = KEY_GUIDE[broker]
  const { keyLabel, secretLabel } = BROKER_CREDENTIAL[broker]
  const showExpiry = isEstimatedExpiry(findBroker(broker)?.apiKeyExpirySource)
  const connectionError = form.formState.errors.root?.connection?.message

  async function handleTest() {
    if (!(await form.trigger(KEY_FIELDS, { shouldFocus: true }))) return
    const { apiKey, apiSecret } = form.getValues()
    connectionTest.mutate({ body: { appKey: apiKey, appSecret: apiSecret, broker } }, { onSuccess: () => form.clearErrors('root.connection') })
  }

  // 모든 broker가 연결 테스트를 통과해야 다음으로 간다 — 버튼은 막지 않고 누르면 이유를 보인다
  async function handleNext() {
    const fields: StepField[] = showExpiry ? [...KEY_FIELDS, 'apiKeyExpiresOn'] : KEY_FIELDS
    if (!(await form.trigger(fields, { shouldFocus: true }))) return
    if (!connectionTest.isSuccess) {
      form.setError('root.connection', { type: 'manual', message: CONNECTION_REQUIRED })
      return
    }
    onNext(fields)
  }

  // 키를 고치면 앞선 연결 테스트 결과는 무효다
  const resetTest = () => connectionTest.reset()

  return (
    <div className="flex flex-col gap-6">
      <div>
        <StepHeading headingRef={headingRef} title={config.title}>{config.desc}</StepHeading>
        <a href={config.linkHref} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand-fg-soft underline-offset-4 hover:underline">
          {config.linkLabel} <ExternalLink className="size-3" />
        </a>
        <p className="text-sm text-muted-foreground mt-2">{config.hint}</p>
      </div>

      <div className="flex flex-col gap-4">
        <FormField control={form.control} name="apiKey" id="api-key" label={keyLabel} required>
          {(f) => <Input {...f} onChange={(e) => { f.onChange(e); resetTest() }} placeholder={`발급받은 ${keyLabel}`} maxLength={256} autoComplete="off" className="h-11" />}
        </FormField>
        <FormField control={form.control} name="apiSecret" id="api-secret" label={secretLabel} required>
          {(f) => <SecretInput {...f} onChange={(e) => { f.onChange(e); resetTest() }} placeholder={`발급받은 ${secretLabel}`} className="h-11" />}
        </FormField>
      </div>

      {showExpiry && (
        <FormField control={form.control} name="apiKeyExpiresOn" id="api-key-expires-on" label="API 키 만료일" hint="증권사에서 확인한 실제 만료일을 입력하세요. 비우면 오늘부터 1년으로 계산합니다.">
          {(f) => <Input {...f} type="date" min={kstTomorrow()} className="h-12" />}
        </FormField>
      )}

      {broker === 'MERITZ' && (
        <p className="rounded-sm border border-border bg-muted px-4 py-3 text-sm text-muted-foreground">
          메리츠증권은 계좌번호를 받지 않고 App Key에 연결된 계좌 하나로 매매합니다. 계좌를 여러 개 등록하려면 계좌마다 App Key를 따로 발급받으세요.
        </p>
      )}

      <ConnectionTest
        keyLabel={keyLabel}
        secretLabel={secretLabel}
        isPending={connectionTest.isPending}
        isSuccess={connectionTest.isSuccess}
        error={connectionTest.error}
        requiredMessage={connectionTest.isSuccess ? undefined : connectionError}
        onTest={handleTest}
      />

      <div className="flex gap-3">
        <Button type="button" variant="outline" size="form" className="flex-1" onClick={onBack}>
          이전
        </Button>
        <Button type="button" size="form" className="flex-1" onClick={handleNext}>
          다음
        </Button>
      </div>
    </div>
  )
}
