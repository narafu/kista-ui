'use client'

import { useId } from 'react'
import { Controller, type UseFormReturn } from 'react-hook-form'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { SelectionCard } from '@shared/ui/selection-card/SelectionCard'
import { AmountInput } from '@shared/ui/AmountInput'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { STOCK_WEEKDAYS, WEEKDAY_LABEL } from '@domains/strategy/model/dcaFormat'
import { type DcaWeekday } from '@domains/strategy/model/types'
import { StrategyFieldLabel } from './StrategyFieldLabel'
import { DAY_OPTIONS, LAST_DAY, type DcaRuleFormValues } from '../model/dcaRuleSchema'

interface Props {
  form: UseFormReturn<DcaRuleFormValues>
  orderTypes: string[]
  frequencies: string[]
}

const LATE_DAYS = new Set(['29', '30', '31'])

function Caption({ children }: { children: React.ReactNode }) {
  return <p className="mt-2 text-sm text-muted-foreground">{children}</p>
}

// 규칙 편집 화면의 실행 시점·주기 — 방향은 편집 화면 제목이 보여 주고 바꿀 수 없다(규칙 정체성)
export function DcaSettingsSection({ form, orderTypes, frequencies }: Props) {
  const { meta, labelOf } = useMeta()
  // 화면 전역의 주문 유형은 코드형 짧은 이름이라, 고르는 이 폼에서만 서버 라벨의 괄호 설명("종가시장가")을 덧붙인다
  const orderTypeHint = (code: string) => meta.orderTypes.find((t) => t.code === code)?.label?.match(/\((.*)\)$/)?.[1]
  // 미국 거래일 기준이라 평일만
  const weekdays = STOCK_WEEKDAYS
  const scheduleErrorId = useId()
  const { watch, setValue, formState: { errors } } = form
  const orderType = watch('orderType')
  const frequency = watch('frequency')
  const dayOfMonth = watch('dayOfMonth')

  return (
    <>
      <div className="py-[18px] border-b border-border">
        <StrategyFieldLabel>주문 방식</StrategyFieldLabel>
        <div className="flex gap-2">
          {orderTypes.map((code) => (
            <SelectionCard key={code} selected={orderType === code} onClick={() => setValue('orderType', code as DcaRuleFormValues['orderType'])}
              className="flex-1 px-3 py-2 text-center">
              <div className="text-sm font-extrabold">{labelOf('orderTypes', code)}</div>
              {orderTypeHint(code) && <div className="text-xs text-muted-foreground">{orderTypeHint(code)}</div>}
            </SelectionCard>
          ))}
        </div>
      </div>

      <div className="py-[18px] border-b border-border">
        <StrategyFieldLabel>주기</StrategyFieldLabel>
        <div className="flex gap-2">
          {frequencies.map((code) => (
            <SelectionCard key={code} selected={frequency === code} onClick={() => setValue('frequency', code as DcaRuleFormValues['frequency'])}
              className="flex-1 px-3 py-2 text-center text-sm font-extrabold">
              {labelOf('dcaFrequencies', code)}
            </SelectionCard>
          ))}
        </div>

        {frequency === 'WEEKLY' && (
          <Controller control={form.control} name="dayOfWeek" render={({ field }) => (
            <Select items={weekdays.map((d) => ({ value: d, label: WEEKDAY_LABEL[d] }))}
              value={field.value ?? ''} onValueChange={(v) => field.onChange(v as DcaWeekday)}>
              <SelectTrigger aria-label="실행 요일" aria-invalid={!!errors.dayOfWeek} aria-describedby={errors.dayOfWeek ? scheduleErrorId : undefined} className="mt-3 w-full"><SelectValue placeholder="요일 선택" /></SelectTrigger>
              <SelectContent>
                {weekdays.map((d) => (
                  <SelectItem key={d} value={d}>{WEEKDAY_LABEL[d]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )} />
        )}

        {frequency === 'MONTHLY' && (
          <Controller control={form.control} name="dayOfMonth" render={({ field }) => (
            <Select items={DAY_OPTIONS.map((d) => ({ value: d, label: d === LAST_DAY ? '말일' : `${d}일` }))}
              value={field.value ?? ''} onValueChange={field.onChange}>
              <SelectTrigger aria-label="실행 날짜" aria-invalid={!!errors.dayOfMonth} aria-describedby={errors.dayOfMonth ? scheduleErrorId : undefined} className="mt-3 w-full"><SelectValue placeholder="날짜 선택" /></SelectTrigger>
              <SelectContent>
                {DAY_OPTIONS.map((d) => (
                  <SelectItem key={d} value={d}>{d === LAST_DAY ? '말일' : `${d}일`}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )} />
        )}

        {(errors.dayOfWeek || errors.dayOfMonth) && (
          <p id={scheduleErrorId} className="mt-1 text-sm text-status-error">{errors.dayOfWeek?.message ?? errors.dayOfMonth?.message}</p>
        )}
        {frequency === 'MONTHLY' && dayOfMonth && LATE_DAYS.has(dayOfMonth) && <Caption>해당 날짜가 없는 달은 말일에 실행</Caption>}
        {/* 서버는 같은 주·달 안에 뒤따르는 개장일이 없으면 목표일 이전의 마지막 개장일에 실행한다(DcaSchedule) */}
        {(frequency === 'WEEKLY' || frequency === 'MONTHLY') && (
          <Caption>
            {frequency === 'WEEKLY' ? '요일은' : '날짜는'} 미국 거래일 기준입니다. 휴장일이면 같은 {frequency === 'WEEKLY' ? '주' : '달'} 안의 다음 거래일에, 남은 거래일이 없으면 직전 거래일에 실행합니다.
          </Caption>
        )}
      </div>
    </>
  )
}

// 부족 시 정책 카드 문구 — 방향별로 뜻이 달라 메타 라벨 대신 UI 상수로 둔다(spec §4.6 빌더 재량)
const SHORTFALL_CARD: Record<DcaRuleFormValues['direction'], Record<DcaRuleFormValues['shortfall'], string>> = {
  BUY: { PARTIAL: '남은 금액만큼 매수', REJECT: '주문 안 함' },
  SELL: { PARTIAL: '잔량 전부 매도', REJECT: '주문 안 함' },
}
const SHORTFALLS = ['PARTIAL', 'REJECT'] as const

// 규칙 편집 화면의 규모·부족 시 정책 — 보유 비율은 매도 규칙만 쓴다.
// 전략 원장 기준 안내는 실전략에만 보인다(백테스트는 모의 예수금·보유로 판정).
// 지정가 안내는 둘 다 보인다 — 매수는 시장가 유형도 기준가의 1.05배 지정가로 나가고, 예수금이 모자라면
// 기준가까지 낮춰 계획 수량을 지킨다. 기준가로도 모자랄 때만 부족 시 정책을 쓴다(kista-api DcaCycleOrderStrategy)
export function DcaSizingSection({ form, backtest = false }: Pick<Props, 'form'> & { backtest?: boolean }) {
  const amountId = useId()
  const percentId = useId()
  const { watch, setValue, formState: { errors } } = form
  const direction = watch('direction')
  const sizingType = watch('sizingType')
  const shortfall = watch('shortfall')
  const shortfallLabel = direction === 'SELL' ? '보유가 부족할 때' : '달러가 부족할 때'

  return (
    <>
      <div className="py-[18px] border-b border-border">
        {direction === 'SELL' && (
          <div className="mb-3 flex gap-2">
            <SelectionCard selected={sizingType === 'AMOUNT'} onClick={() => setValue('sizingType', 'AMOUNT')}
              className="flex-1 px-3 py-2 text-center text-sm font-extrabold">
              금액
            </SelectionCard>
            <SelectionCard selected={sizingType === 'HOLDING_PERCENT'} onClick={() => setValue('sizingType', 'HOLDING_PERCENT')}
              className="flex-1 px-3 py-2 text-center text-sm font-extrabold">
              보유 비율 %
            </SelectionCard>
          </div>
        )}
        {sizingType === 'HOLDING_PERCENT' ? (
          <>
            <StrategyFieldLabel htmlFor={percentId}>보유 비율</StrategyFieldLabel>
            <Controller control={form.control} name="percent" render={({ field }) => (
              <AmountInput id={percentId} value={field.value} ref={field.ref} onBlur={field.onBlur} onChange={field.onChange} unit="%" maxDecimals={2} disabled={false}
                errorId={errors.percent ? `${percentId}-error` : undefined} />
            )} />
            {errors.percent && <p id={`${percentId}-error`} className="mt-1 text-sm text-status-error">{errors.percent.message}</p>}
            <Caption>100% = 보유 전량</Caption>
          </>
        ) : (
          <>
            <StrategyFieldLabel htmlFor={amountId}>회차당 금액</StrategyFieldLabel>
            <Controller control={form.control} name="amount" render={({ field }) => (
              <AmountInput id={amountId} value={field.value} ref={field.ref} onBlur={field.onBlur} onChange={field.onChange} unit="USD" currency="USD" disabled={false}
                errorId={errors.amount ? `${amountId}-error` : undefined} />
            )} />
            {errors.amount && <p id={`${amountId}-error`} className="mt-1 text-sm text-status-error">{errors.amount.message}</p>}
          </>
        )}
      </div>

      <div className="py-[18px] border-b border-border">
        <StrategyFieldLabel>{shortfallLabel}</StrategyFieldLabel>
        <div className="flex gap-2">
          {SHORTFALLS.map((code) => (
            <SelectionCard key={code} selected={shortfall === code} onClick={() => setValue('shortfall', code)}
              className="flex-1 px-3 py-2 text-center text-sm font-extrabold">
              {SHORTFALL_CARD[direction][code]}
            </SelectionCard>
          ))}
        </div>
        {direction === 'BUY' && <Caption>{!backtest && '이 전략의 남은 예수금 기준입니다. '}기준가의 105% 지정가로 접수하고, 예수금이 모자라면 지정가를 기준가까지 낮춰 수량을 맞춥니다. 그래도 모자라면 위 설정을 따릅니다. 지정가보다 비싸지면 체결되지 않습니다.</Caption>}
        {!backtest && direction === 'SELL' && <Caption>이 전략의 보유 수량에서 이미 낸 매도 주문을 뺀 수량 기준입니다.</Caption>}
      </div>
    </>
  )
}
