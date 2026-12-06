'use client'

import { BROKER_CREDENTIAL, brokerErrorMessage } from '@domains/account/model/brokerCredentials'
import { isEstimatedExpiry } from '@domains/account/model/apiKeyExpiry'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { apiInlineMsg } from '@shared/api/errors'
import { Button } from '@/components/ui/button'
import { Spinner } from '@shared/ui/Spinner'
import { isKeyOnlyBroker, isMockBroker } from '@shared/lib/api-schema'
import type { BrokerCode } from '@domains/account/model/types'
import type { CredentialBroker } from '@domains/account/model/brokerCredentials'
import type { StepForm } from '../CreateAccountStepper'

interface Props {
  form: StepForm
  // 등록 요청의 실패(없으면 null)
  error: unknown
  onBack: () => void
}

// 요청 바디는 CreateAccountStepper의 toPayload가 만든다. 여기는 요약과 제출 버튼, 실패 문구만 그린다
export function ConfirmStep({ form, error, onBack }: Props) {
  const { labelOf, findBroker } = useMeta()
  const data = form.getValues()
  const isPending = form.isPending

  const broker = data.broker as BrokerCode
  const isMock = isMockBroker(broker)
  const hasAccountNo = !isMock && !isKeyOnlyBroker(broker)
  const expiresOn = !isMock && isEstimatedExpiry(findBroker(broker)?.apiKeyExpirySource) ? data.apiKeyExpiresOn : ''

  // 자격증명 오류만 증권사별 입력 항목을 짚어주고, 나머지(중복 계좌·호출 한도 등)는 서버 detail을 그대로 노출한다
  const errorMessage = isMock
    ? apiInlineMsg(error, '계좌 연결에 실패했습니다')
    : brokerErrorMessage(error, BROKER_CREDENTIAL[broker as CredentialBroker].invalidMessage, '계좌 연결에 실패했습니다')

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-bold mb-1">입력 확인</h2>
        <p className="text-sm text-muted-foreground">
          아래 정보로 계좌를 연결합니다. 등록 후 전략을 추가할 수 있습니다.
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card divide-y divide-border">
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-sm text-muted-foreground">증권사</span>
          <span className="text-sm font-semibold">{labelOf('brokers', broker)}</span>
        </div>
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-sm text-muted-foreground">별칭</span>
          <span className="text-sm font-semibold">{data.nickname.trim()}</span>
        </div>
        {!isMock && (
          <>
            {hasAccountNo && (
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-sm text-muted-foreground">계좌번호</span>
                <span className="text-sm font-semibold font-mono">{data.accountNo}</span>
              </div>
            )}
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm text-muted-foreground">API Key</span>
              <span className="text-sm font-semibold">
                {data.apiKey ? `${data.apiKey.slice(0, 6)}…` : '-'}
              </span>
            </div>
            {expiresOn && (
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-sm text-muted-foreground">API 키 만료일</span>
                <span className="text-sm font-semibold">{expiresOn}</span>
              </div>
            )}
          </>
        )}
      </div>

      {!!error && (
        <p className="text-sm text-status-error">{errorMessage}</p>
      )}

      <div className="flex gap-3">
        <Button type="button" variant="outline" size="form" className="flex-1" onClick={onBack} disabled={isPending}>
          이전
        </Button>
        <Button type="button" size="form" className="flex-1" onClick={form.submit} disabled={isPending}>
          {isPending ? (
            <>
              <Spinner size={16} />
              연결 중…
            </>
          ) : '계좌 연결'}
        </Button>
      </div>
    </div>
  )
}
