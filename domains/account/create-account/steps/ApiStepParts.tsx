'use client'

import { useState } from 'react'
import { Eye, EyeOff, CheckCircle2, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Spinner } from '@shared/ui/Spinner'
import { IconButton } from '@shared/ui/IconButton'
import { brokerErrorMessage } from '@domains/account/model/brokerCredentials'

// 보기/숨기기는 폼 값이 아닌 화면 토글이라 입력 안에 상태로 둔다
export function SecretInput(props: Omit<React.ComponentProps<typeof Input>, 'type'>) {
  const [showSecret, setShowSecret] = useState(false)
  return (
    <div className="relative">
      <Input {...props} type={showSecret ? 'text' : 'password'} maxLength={512} autoComplete="off" className="h-11 pr-11" />
      <IconButton
        onClick={() => setShowSecret((v) => !v)}
        aria-label={showSecret ? '숨기기' : '보기'}
        className="absolute right-0 top-1/2 -translate-y-1/2"
      >
        {showSecret ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </IconButton>
    </div>
  )
}

interface ConnectionTestProps {
  keyLabel: string
  secretLabel: string
  isPending: boolean
  isSuccess: boolean
  isError: boolean
  error: unknown
  // 테스트 없이 "다음"을 눌렀을 때의 안내
  requiredMessage?: string
  onTest: () => void
}

export function ConnectionTest({ keyLabel, secretLabel, isPending, isSuccess, isError, error, requiredMessage, onTest }: ConnectionTestProps) {
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        size="form"
        className="w-full"
        disabled={isPending}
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
      {isSuccess && (
        <div className="flex items-center gap-1.5 text-sm text-status-ok">
          <CheckCircle2 className="size-4" /> 연결 성공
        </div>
      )}
      {isError && (
        <div className="flex items-center gap-1.5 text-sm text-status-error">
          <XCircle className="size-4" />
          {brokerErrorMessage(error, `증권사 API 인증에 실패했습니다. ${keyLabel} 또는 ${secretLabel}을 확인하세요.`, '연결 테스트에 실패했습니다. 잠시 후 다시 시도해주세요.')}
        </div>
      )}
      {!isError && requiredMessage && (
        <p role="alert" className="text-sm text-destructive">{requiredMessage}</p>
      )}
    </div>
  )
}
