'use client'

import { BROKER_CREDENTIAL, brokerErrorMessage } from '@domains/account/model/brokerCredentials'
import { isEstimatedExpiry } from '@domains/account/model/apiKeyExpiry'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { apiInlineMsg } from '@shared/api/errors'
import { Button } from '@/components/ui/button'
import { Spinner } from '@shared/ui/Spinner'
import { cn } from '@shared/lib/utils'
import { isKeyOnlyBroker, isMockBroker } from '@shared/lib/api-schema'
import type { BrokerCode } from '@domains/account/model/types'
import type { CredentialBroker } from '@domains/account/model/brokerCredentials'
import type { EditTarget, StepForm } from '../createAccountForm'
import { StepHeading, type StepHeadingRef } from './StepHeading'
import { Surface } from '@shared/ui/Surface'

interface Props {
  headingRef?: StepHeadingRef
  form: StepForm
  // 등록 요청의 실패(없으면 null)
  error: unknown
  onBack: () => void
  onEdit: (target: EditTarget) => void
}

// 요청 바디는 createAccountForm의 toAccountRequest가 만든다. 여기는 요약과 제출 버튼, 실패 문구만 그린다
export function ConfirmStep({ headingRef, form, error, onBack, onEdit }: Props) {
  const { labelOf, findBroker } = useMeta()
  const data = form.getValues()
  const isPending = form.isPending

  const broker = data.broker as BrokerCode
  const isMock = isMockBroker(broker)
  const hasAccountNo = !isMock && !isKeyOnlyBroker(broker)
  const expiresOn = !isMock && isEstimatedExpiry(findBroker(broker)?.apiKeyExpirySource) ? data.apiKeyExpiresOn : ''

  // 자격증명 오류만 증권사별 입력 항목을 짚어주고, 나머지(중복 계좌·호출 한도 등)는 서버 detail을 그대로 노출한다
  const errorMessage = isMock
    ? apiInlineMsg(error, '계좌 등록에 실패했습니다.')
    : brokerErrorMessage(error, BROKER_CREDENTIAL[broker as CredentialBroker].invalidMessage, '계좌 등록에 실패했습니다.')

  return (
    <div className="flex flex-col gap-6">
      <StepHeading headingRef={headingRef} title="입력 확인">
        아래 정보로 계좌를 등록합니다. 고칠 항목은 오른쪽 수정을 누르세요. 이어서 전략을 등록할 수 있습니다.
      </StepHeading>

      <Surface size="flush" className="divide-y divide-border">
        <SummaryRow label="증권사">{labelOf('brokers', broker)}</SummaryRow>
        <SummaryRow label="계좌 별칭" onEdit={isPending ? undefined : () => onEdit('account')}>{data.nickname.trim()}</SummaryRow>
        {!isMock && (
          <>
            {hasAccountNo && (
              <SummaryRow label="계좌번호" mono onEdit={isPending ? undefined : () => onEdit('account')}>{data.accountNo}</SummaryRow>
            )}
            <SummaryRow label={BROKER_CREDENTIAL[broker as CredentialBroker].keyLabel} onEdit={isPending ? undefined : () => onEdit('api')}>
              {data.apiKey ? `${data.apiKey.trim().slice(0, 6)}…` : '-'}
            </SummaryRow>
            {expiresOn && (
              <SummaryRow label="API 키 만료일" onEdit={isPending ? undefined : () => onEdit('api')}>{expiresOn}</SummaryRow>
            )}
          </>
        )}
      </Surface>

      {!!error && (
        <p role="alert" className="text-sm text-status-error">{errorMessage}</p>
      )}

      <div className="flex gap-3">
        <Button type="button" variant="outline" size="form" className="flex-1" onClick={onBack} disabled={isPending}>
          이전
        </Button>
        <Button type="button" size="form" className="flex-1" onClick={form.submit} disabled={isPending}>
          {isPending ? (
            <>
              <Spinner size={16} />
              등록 중…
            </>
          ) : '계좌 등록'}
        </Button>
      </div>
    </div>
  )
}

// 요약 한 줄. onEdit이 있으면 그 값을 입력한 단계로 돌아가는 수정 버튼을 붙인다
function SummaryRow({ label, mono, onEdit, children }: { label: string; mono?: boolean; onEdit?: () => void; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <span className="shrink-0 text-sm text-muted-foreground">{label}</span>
      <span className="flex min-w-0 items-center gap-2">
        <span className={cn('min-w-0 text-right text-sm font-semibold', mono && 'font-mono')}>{children}</span>
        {onEdit && (
          <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={onEdit} aria-label={`${label} 수정`}>
            수정
          </Button>
        )}
      </span>
    </div>
  )
}
