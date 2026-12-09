'use client'

import { useWatch, type Control } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@shared/ui/form/FormField'
import { isMockBroker } from '@shared/lib/api-schema'
import type { StepData, StepField } from '../CreateAccountStepper'

interface Props {
  control: Control<StepData>
  onNext: (fields: StepField[]) => void
  onBack: () => void
}

// Toss: 131-01-001931 (XXX-XX-XXXXXX)
export const ACCOUNT_CONFIG = {
  TOSS: {
    label: '계좌번호',
    maxLen: 13,
    placeholder: '131-01-001931',
    pattern: /^\d{3}-\d{2}-\d{6}$/,
    hint: '토스증권 계좌번호 (예: 131-01-001931)',
    // 숫자 11자리 입력 시 3번째·5번째 뒤에 하이픈 자동 삽입
    format: (raw: string) => {
      const digits = raw.replace(/\D/g, '').slice(0, 11)
      if (digits.length <= 3) return digits
      if (digits.length <= 5) return `${digits.slice(0, 3)}-${digits.slice(3)}`
      return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`
    },
  },
} as const

export function AccountInfoStep({ control, onNext, onBack }: Props) {
  const broker = useWatch({ control, name: 'broker' })
  const isMock = isMockBroker(broker)
  // 계좌번호 설정이 없는 broker(MOCK, MERITZ)는 별칭만 받는다
  const config = ACCOUNT_CONFIG[broker as keyof typeof ACCOUNT_CONFIG] ?? null

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-bold mb-1">{config ? '계좌 정보' : '계좌 별칭'}</h2>
        <p className="text-sm text-muted-foreground">
          {config ? '계좌 별칭과 계좌번호를 입력하세요.' : isMock ? '모의계좌의 별칭을 입력하세요.' : '계좌 별칭을 입력하세요.'}
        </p>
      </div>
      {isMock && (
        <p className="whitespace-pre-line rounded-sm border border-border bg-muted px-4 py-3 text-sm text-muted-foreground">
          {'모의계좌\n실제 자금 없이 매매를 체험합니다.'}
        </p>
      )}
      <div className="flex flex-col gap-4">
        <FormField control={control} name="nickname" id="account-nickname" label="계좌 별칭" required hint="등록한 뒤에도 수정할 수 있습니다.">
          {(f) => <Input {...f} placeholder={isMock ? '예: 모의 계좌' : '예: 메인 계좌'} maxLength={100} className="h-11" />}
        </FormField>
        {config && (
          <FormField control={control} name="accountNo" id="account-no" label={config.label} required hint={config.hint}>
            {(f) => <Input {...f} onChange={(e) => f.onChange(config.format(e.target.value))} placeholder={config.placeholder} maxLength={config.maxLen} className="h-11 font-mono" />}
          </FormField>
        )}
      </div>
      <div className="flex gap-3">
        <Button type="button" variant="outline" size="form" className="flex-1" onClick={onBack}>
          이전
        </Button>
        <Button type="button" size="form" className="flex-1" onClick={() => onNext(config ? ['nickname', 'accountNo'] : ['nickname'])}>
          다음
        </Button>
      </div>
    </div>
  )
}
