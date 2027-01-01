'use client'

import { Surface } from '@shared/ui/Surface'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { SelectionCard } from '@shared/ui/selection-card/SelectionCard'
import { AmountInput } from '@shared/ui/AmountInput'
import { FormActions } from '@shared/ui/FormActions'
import { FormField } from '@shared/ui/form/FormField'
import { amountFieldProps } from '@shared/ui/form/amountFieldProps'
import { useFieldRef } from '@shared/ui/form/useFieldRef'
import { fmtDate } from '@shared/lib/format/date'
import { useFieldArray } from 'react-hook-form'
import type { BacktestType } from '@domains/strategy/backtest/model/types'
import { CycleSeedSection } from '@domains/strategy/ui/CycleSeedSection'
import { ReadOnlyBox } from '@domains/strategy/ui/ReadOnlyBox'
import { StrategyFieldLabel } from '@domains/strategy/ui/StrategyFieldLabel'
import { StrategyTypeCards } from '@domains/strategy/ui/StrategyTypeCards'
import type { UseBacktestFormResult } from './model/useBacktestForm'
import { useDcaRuleEditor } from '@domains/strategy/ui/useDcaRuleEditor'
import { DcaBacktestRules } from './DcaBacktestRules'
import { VrBacktestSettings } from './VrBacktestSettings'

interface Props {
  backtest: UseBacktestFormResult
}

const TO_HINT_ID = 'backtestTo-hint'
const HOLDINGS_HINT_ID = 'backtestHoldings-hint'

function joinIds(...ids: (string | undefined)[]) {
  return ids.filter(Boolean).join(' ')
}

export function BacktestForm({ backtest }: Props) {
  const { form, values, options, meta } = backtest
  const disabled = form.isPending
  // FormField 밖에서 그리는 칸 — 막힌 제출·서버 400의 포커스를 받는다
  const reinvestPercentRef = useFieldRef(form.control, 'cycleReinvestPercent')
  // 규칙 목록은 필드 배열 — 추가·수정·삭제 뒤 제출한 폼이면 다시 검증해 "규칙 0개" 오류가 따라간다
  const dcaRules = useFieldArray({ control: form.control, name: 'dcaRules' })
  const dcaEditing = useDcaRuleEditor({
    ruleAt: (i) => form.getValues(`dcaRules.${i}`),
    count: dcaRules.fields.length,
    add: dcaRules.append,
    update: dcaRules.update,
    remove: dcaRules.remove,
    backtest: true,
  })

  // DCA 규칙 편집 중이면 폼 자리를 규칙 편집 화면으로 바꾼다(전략 등록과 같은 흐름)
  if (dcaEditing.editor) {
    return (
      <Surface size="flush" className="overflow-clip px-4 pt-6 text-sm">
        {dcaEditing.editor}
      </Surface>
    )
  }

  return (
    // overflow-clip — hidden과 달리 스크롤 상자를 만들지 않아 아래 실행 버튼 줄이 화면 아래에 붙는다
    <Surface size="flush" className="flex flex-col gap-4 overflow-clip pt-4 text-sm sm:pt-6">
      <form ref={backtest.formRef} onSubmit={form.submit} noValidate className="flex flex-col gap-5 px-4">
        <div>
          <StrategyFieldLabel>매매 전략</StrategyFieldLabel>
          <StrategyTypeCards types={meta.strategyTypes} value={values.type} onSelect={(code) => backtest.setType(code as BacktestType)} disabled={disabled} />
        </div>

        <div>
          <Label className="mb-2">종목</Label>
          {options.availableTickers.length <= 1 ? (
            <ReadOnlyBox className="text-sm">{options.ticker || '-'}</ReadOnlyBox>
          ) : (
            <Select
              items={options.availableTickers.map((code) => ({ value: code, label: code }))}
              value={options.ticker}
              onValueChange={(value) => { if (value) form.setValue('ticker', value) }}
            >
              <SelectTrigger aria-label="종목" className="w-full" disabled={disabled}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.availableTickers.map((code) => (
                  <SelectItem key={code} value={code}>{code}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        {/* 모바일은 날짜 입력 두 개를 한 줄에 두면 iOS 달력 값이 겹친다(벤치마크 화면과 같은 이유) — sm부터 나란히.
            확정일 안내는 두 칸 아래에 걸쳐 둔다 — 한 칸 폭에서는 줄이 바뀌어 두 칸 높이가 어긋난다 */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField control={form.control} name="from" id="backtestFrom" label="시작일" required>
            {/* 공포탐욕 조건이 있으면 지수 이력 시작일보다 앞을 고를 수 없다 — 직접 입력한 이른 날짜는 서버 400이 거부한다 */}
            {(f) => <Input {...f} type="date" min={backtest.dcaMinFrom ?? undefined} max={backtest.maxTo} disabled={disabled} />}
          </FormField>
          <FormField control={form.control} name="to" id="backtestTo" label="종료일" required>
            {(f) => (
              <Input {...f} aria-describedby={joinIds(TO_HINT_ID, f['aria-describedby'])}
                type="date" max={backtest.maxTo} disabled={disabled} />
            )}
          </FormField>
          {/* 미국장 일봉은 뉴욕 16:16(한국 아침 6시대)에 확정된다 — 그 전 날짜까지만 고를 수 있다 */}
          <p id={TO_HINT_ID} className="-mt-1 text-xs text-muted-foreground sm:col-span-2">확정된 일봉은 {fmtDate(backtest.maxTo)}까지입니다.</p>
        </div>

        <FormField control={form.control} name="seed" id="backtestSeed" label="예수금">
          {(f) => (
            <AmountInput {...amountFieldProps(f)}
              unit="USD" currency="USD" disabled={disabled} />
          )}
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField control={form.control} name="initialAvgPrice" id="backtestAvgPrice" label="평단가">
            {(f) => (
              <AmountInput {...amountFieldProps(f)}
                describedBy={joinIds(f['aria-describedby'], HOLDINGS_HINT_ID)}
                onChange={(v) => {
                  f.onChange(v)
                  // 수량 칸 오류는 평단가와의 짝으로 정해진다 — 평단가를 지우면 함께 사라지게 다시 본다
                  if (form.getFieldState('initialHoldings').error) void form.trigger('initialHoldings')
                }}
                unit="USD" currency="USD" disabled={disabled} />
            )}
          </FormField>
          <FormField control={form.control} name="initialHoldings" id="backtestQuantity" label="수량">
            {(f) => (
              <AmountInput {...amountFieldProps(f)} describedBy={joinIds(f['aria-describedby'], HOLDINGS_HINT_ID)}
                onChange={(v) => f.onChange(v !== null ? Math.round(v) : null)}
                unit="주" disabled={disabled} />
            )}
          </FormField>
          <p id={HOLDINGS_HINT_ID} className="col-span-2 -mt-1 text-xs text-muted-foreground">이미 보유한 상태로 시작할 때만 입력하세요.{values.type === 'DCA' && ' 보유 주식은 시작일 종가로 평가해 원금에 넣습니다.'}</p>
        </div>

        {values.type === 'INFINITE' && options.divisionCountOptions.length > 0 && (
          <div>
            <StrategyFieldLabel id="backtestDivisionLabel">분할 수</StrategyFieldLabel>
            <div role="group" aria-labelledby="backtestDivisionLabel" className="flex gap-2">
              {options.divisionCountOptions.map((n) => (
                <SelectionCard
                  key={n}
                  selected={options.divisionCount === n}
                  onClick={() => form.setValue('divisionCount', n)}
                  disabled={disabled}
                  className="flex-1 py-2.5 text-center text-sm font-bold"
                >
                  {n}분할
                </SelectionCard>
              ))}
            </div>
          </div>
        )}

        {values.type === 'DCA' && <DcaBacktestRules backtest={backtest} editing={dcaEditing} />}

        {(values.type === 'INFINITE' || values.type === 'PRIVACY') && (
          <CycleSeedSection
            cycleAutoStart={values.cycleAutoStart}
            setCycleAutoStart={(v) => form.setValue('cycleAutoStart', v)}
            cycleReinvestPercent={values.cycleReinvestPercent}
            setCycleReinvestPercent={(v) => form.setValue('cycleReinvestPercent', v, { shouldValidate: form.formState.isSubmitted })}
            cycleReinvestPercentError={form.formState.errors.cycleReinvestPercent?.message}
            cycleReinvestPercentRef={reinvestPercentRef}
            loading={disabled}
            hidePercentWhenOff
          />
        )}

        {values.type === 'VR' && <VrBacktestSettings backtest={backtest} />}

        {backtest.errorMessage && (
          <p role="alert" className="text-sm font-semibold text-status-error">{backtest.errorMessage}</p>
        )}

        {/* 입력이 길어져도(VR 고급 설정) 스크롤 없이 누를 수 있게 화면 아래에 붙인다. 제출은 진행 중일 때만 막고, 입력 오류는 zod가 칸에 붙인다 */}
        <FormActions form={form} onCancel={backtest.reset} cancelLabel="초기화" label="실행" sticky="card" className="-mx-4 px-4" />
      </form>
    </Surface>
  )
}
