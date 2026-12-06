'use client'

import { useFormContext, useFormState } from 'react-hook-form'
import { Input } from '@/components/ui/input'
import { todayKst } from '@shared/lib/format'
import { FormField } from '@shared/ui/form/FormField'
import type { StrategyFormValues } from '../model/strategyFormSchema'

interface Props {
  loading: boolean
  // 가드·서버 검증 사유 — RHF 칸 오류(스키마·제출 400)가 있으면 그것이 먼저다(FormField가 그린다)
  error?: string
}

const REASON_ID = 'scheduledStartDate-reason'

// 시작예정일 — 네 전략 공통, 등록 전용, 필수(기본값 오늘). 시작예정일 밤 미국장(그날 22:00 개장 배치)부터 매매가 시작된다
export function ScheduledStartSection({ loading, error: reason }: Props) {
  const { control, trigger } = useFormContext<StrategyFormValues>()
  const { errors } = useFormState({ control, name: 'scheduledStartDate' })
  const shownReason = errors.scheduledStartDate ? undefined : reason
  return (
    <FormField control={control} name="scheduledStartDate" label="시작예정일" required className="space-y-2 py-[18px] border-b border-border">
      {({ value, onChange, 'aria-invalid': invalid, 'aria-describedby': describedBy, ...field }) => (
        <>
          <Input
            {...field}
            type="date"
            value={value ?? ''}
            min={todayKst()}
            required
            disabled={loading}
            onChange={(e) => {
              onChange(e.target.value || todayKst())
              void trigger('scheduledStartDate')
            }}
            aria-invalid={invalid || !!shownReason}
            aria-describedby={[describedBy, shownReason ? REASON_ID : undefined].filter(Boolean).join(' ') || undefined}
            className="h-11 w-auto rounded-sm px-3"
          />
          {shownReason && <p id={REASON_ID} role="alert" className="text-sm text-status-error">{shownReason}</p>}
        </>
      )}
    </FormField>
  )
}
