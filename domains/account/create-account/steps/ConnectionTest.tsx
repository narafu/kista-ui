'use client'

import { CheckCircle2, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@shared/ui/Spinner'
import { brokerErrorMessage } from '@domains/account/model/brokerCredentials'

interface Props {
  keyLabel: string
  secretLabel: string
  isPending: boolean
  isSuccess: boolean
  // 연결 테스트 실패(없으면 null)
  error: unknown
  // 테스트 없이 "다음"을 눌렀을 때의 안내
  requiredMessage?: string
  onTest: () => void
}

export function ConnectionTest({ keyLabel, secretLabel, isPending, isSuccess, error, requiredMessage, onTest }: Props) {
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        size="form"
        className="w-full"
        // 확인하는 동안에도 포커스를 버튼에 남긴다
        disabled={isPending}
        focusableWhenDisabled
        onClick={onTest}
      >
        {isPending ? (
          <>
            <Spinner size={16} /> 연결 확인 중…
          </>
        ) : (
          '연결 테스트'
        )}
      </Button>
      {/* 자리를 먼저 그려 두어야 문구가 들어올 때 낭독기가 읽는다 */}
      <div role="status">
        {isSuccess && (
          <p className="flex items-center gap-1.5 text-sm text-status-ok">
            <CheckCircle2 className="size-4 shrink-0" /> 연결 성공
          </p>
        )}
      </div>
      {!!error && (
        <p role="alert" className="flex items-start gap-1.5 text-sm text-status-error">
          <XCircle className="mt-0.5 size-4 shrink-0" />
          {brokerErrorMessage(error, `증권사 API 인증에 실패했습니다. ${keyLabel} 또는 ${secretLabel}을 확인하세요.`, '연결 테스트에 실패했습니다. 잠시 후 다시 시도해주세요.')}
        </p>
      )}
      {!error && requiredMessage && (
        <p role="alert" className="text-sm text-status-error">{requiredMessage}</p>
      )}
    </div>
  )
}
