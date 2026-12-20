'use client'

import { Zap, Activity } from 'lucide-react'
import { Surface } from '@shared/ui/Surface'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { SelectionCard } from '@shared/ui/selection-card/SelectionCard'
import { AmountInput } from '@shared/ui/AmountInput'
import { FormActions } from '@shared/ui/FormActions'
import { FormField } from '@shared/ui/form/FormField'
import type { BacktestType } from '@domains/strategy/backtest/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { VrRampValues } from '@domains/strategy/model/vrRamp'
import { ChoiceButton, OptionChoiceGroup, RecurringModeField, VrRampFields, VR_FIELD_LABEL_CLASS } from '@domains/strategy/ui/VrFieldControls'
import type { UseBacktestFormResult } from './model/useBacktestForm'
import { useDcaRuleEditor } from '@domains/strategy/ui/useDcaRuleEditor'
import { DcaBacktestRules } from './DcaBacktestRules'

interface Props {
  backtest: UseBacktestFormResult
}

const FIELD_LABEL_CLASS = 'mb-2 block text-sm font-bold'

export function BacktestForm({ backtest }: Props) {
  const { labelOf } = useMeta()
  const { form, values, options, meta } = backtest
  const disabled = form.isPending
  const errors = form.formState.errors
  const dcaEditing = useDcaRuleEditor({
    ruleAt: (i) => form.getValues('dcaRules')[i],
    count: values.dcaRules.length,
    add: (rule) => form.setValue('dcaRules', [...form.getValues('dcaRules'), rule], { shouldValidate: form.formState.isSubmitted }),
    update: (index, rule) => form.setValue('dcaRules', form.getValues('dcaRules').map((r, i) => (i === index ? rule : r))),
    remove: (index) => form.setValue('dcaRules', form.getValues('dcaRules').filter((_, i) => i !== index)),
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

  const rampErrors = Object.fromEntries(
    Object.entries(errors.vrRamp ?? {}).map(([field, e]) => [field, (e as { message?: string } | undefined)?.message]),
  ) as Partial<Record<keyof VrRampValues, string>>
  const recurringError = errors.vrRecurringAmountAbs?.message

  return (
    // overflow-clip — hidden과 달리 스크롤 상자를 만들지 않아 아래 실행 버튼 줄이 화면 아래에 붙는다
    <Surface size="flush" className="flex flex-col gap-4 overflow-clip pt-4 text-sm">
      <form onSubmit={form.submit} noValidate className="flex flex-col gap-5 px-4 pt-6">
        <div>
          <Label id="backtestTypeLabel" className={FIELD_LABEL_CLASS}>매매 전략</Label>
          <div role="group" aria-labelledby="backtestTypeLabel" className="grid grid-cols-2 gap-2.5">
            {meta.strategyTypes.map((t) => {
              const selected = values.type === t.code
              const singleTicker = (t.availableTickers?.length ?? 0) <= 1
              return (
                <SelectionCard
                  key={t.code}
                  selected={selected}
                  onClick={() => backtest.setType(t.code as BacktestType)}
                  disabled={disabled}
                  className="flex items-center gap-2 rounded-lg px-[14px] py-4"
                >
                  <span className={selected ? 'size-4 shrink-0 text-selection-fg' : 'size-4 shrink-0 text-muted-foreground'}>
                    {singleTicker ? <Activity size={16} /> : <Zap size={16} />}
                  </span>
                  <span className="text-sm font-[800]">{labelOf('strategyTypes', t.code)}</span>
                </SelectionCard>
              )
            })}
          </div>
        </div>

        <div>
          <Label className={FIELD_LABEL_CLASS}>종목</Label>
          <Select
            items={options.availableTickers.map((code) => ({ value: code, label: code }))}
            value={options.ticker}
            onValueChange={(value) => { if (value) form.setValue('ticker', value) }}
          >
            <SelectTrigger aria-label="종목" className="w-full" disabled={disabled || options.availableTickers.length <= 1}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.availableTickers.map((code) => (
                <SelectItem key={code} value={code}>{code}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* 모바일은 날짜 입력 두 개를 한 줄에 두면 iOS 달력 값이 겹친다(벤치마크 화면과 같은 이유) — sm부터 나란히 */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField control={form.control} name="from" id="backtestFrom" label="시작일" required>
            {/* 공포탐욕 조건이 있으면 지수 이력 시작일보다 앞을 고를 수 없다 — 직접 입력한 이른 날짜는 서버 400이 거부한다 */}
            {(f) => <Input {...f} type="date" min={backtest.dcaMinFrom ?? undefined} max={backtest.maxTo} disabled={disabled} />}
          </FormField>
          <FormField
            control={form.control}
            name="to"
            id="backtestTo"
            label="종료일"
            required
            // 미국장 일봉은 뉴욕 16:16(한국 아침 6시대)에 확정된다 — 그 전 날짜까지만 고를 수 있다
            hint={`확정된 일봉은 ${backtest.maxTo}까지입니다.`}
          >
            {(f) => <Input {...f} type="date" max={backtest.maxTo} disabled={disabled} />}
          </FormField>
        </div>

        <FormField control={form.control} name="seed" id="backtestSeed" label="예수금">
          {(f) => (
            <AmountInput id={f.id} ref={f.ref} onBlur={f.onBlur} value={f.value ?? null} onChange={f.onChange}
              errorId={f['aria-invalid'] ? `${f.id}-error` : undefined}
              unit="USD" unitClassName="ml-1.5" currency="USD" disabled={disabled} />
          )}
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField control={form.control} name="initialAvgPrice" id="backtestAvgPrice" label="평단가">
            {(f) => (
              <AmountInput id={f.id} ref={f.ref} onBlur={f.onBlur} value={f.value ?? null} onChange={f.onChange}
                errorId={f['aria-invalid'] ? `${f.id}-error` : undefined}
                unit="USD" unitClassName="ml-1.5" currency="USD" disabled={disabled} />
            )}
          </FormField>
          <FormField control={form.control} name="initialHoldings" id="backtestQuantity" label="수량">
            {(f) => (
              <AmountInput id={f.id} ref={f.ref} onBlur={f.onBlur} value={f.value ?? null}
                onChange={(v) => f.onChange(v !== null ? Math.round(v) : null)}
                errorId={f['aria-invalid'] ? `${f.id}-error` : undefined}
                unit="주" unitClassName="ml-1.5" disabled={disabled} />
            )}
          </FormField>
        </div>

        {values.type === 'INFINITE' && options.divisionCountOptions.length > 0 && (
          <div>
            <Label id="backtestDivisionLabel" className={FIELD_LABEL_CLASS}>분할 수</Label>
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
          <div>
            <Label id="backtestCycleSeedLabel" className={FIELD_LABEL_CLASS}>사이클 연속</Label>
            <div role="group" aria-labelledby="backtestCycleSeedLabel" className="grid grid-cols-2 gap-2">
              <ChoiceButton selected={values.cycleAutoStart} disabled={disabled} onClick={() => form.setValue('cycleAutoStart', true)}>
                다음 사이클 이어가기
              </ChoiceButton>
              <ChoiceButton selected={!values.cycleAutoStart} disabled={disabled} onClick={() => form.setValue('cycleAutoStart', false)}>
                연속 안 함
              </ChoiceButton>
            </div>
            {values.cycleAutoStart && (
              <FormField
                control={form.control}
                name="cycleReinvestPercent"
                id="backtestReinvestPercent"
                label="수익 재투자 비율"
                className="mt-3 space-y-2"
                // 비율 안내는 이어가기를 고른 때만 — 연속 안 함이면 다음 사이클이 없다
                hint="익절로 사이클이 끝난 뒤 다음 사이클에 넣을 수익 비율(0~100%) — 손실이면 비율과 무관하게 남은 금액으로 이어갑니다"
              >
                {(f) => (
                  <AmountInput id={f.id} ref={f.ref} onBlur={f.onBlur} value={f.value ?? null} onChange={f.onChange}
                    errorId={f['aria-invalid'] ? `${f.id}-error` : undefined}
                    unit="%" maxDecimals={0} placeholder="100" disabled={disabled} />
                )}
              </FormField>
            )}
          </div>
        )}

        {values.type === 'VR' && (
          <div className="py-[18px] border-t border-border">
            <Label className={FIELD_LABEL_CLASS}>밸류 리밸런싱 설정</Label>

            <div className="grid grid-cols-1 gap-y-5">
              <div>
                <RecurringModeField
                  mode={options.vrRecurringMode}
                  setMode={(m) => form.setValue('vrRecurringMode', m)}
                  modeLabel={(m) => labelOf('recurringModes', m)}
                  amount={values.vrRecurringAmountAbs}
                  setAmount={(v) => form.setValue('vrRecurringAmountAbs', v !== null ? Math.round(v) : null, { shouldValidate: form.formState.isSubmitted })}
                  disabled={disabled}
                  setting={options.settings?.recurringMode}
                  errorId={recurringError ? 'backtestVrRecurring-error' : undefined}
                />
                {recurringError && <p id="backtestVrRecurring-error" role="alert" className="mt-1 text-sm text-status-error">{recurringError}</p>}
              </div>
            </div>

            <details className="mt-4 group">
              <summary className="cursor-pointer select-none text-sm font-bold text-muted-foreground list-none flex items-center gap-1.5">
                <span className="transition-transform group-open:rotate-90">▸</span>
                고급 설정
              </summary>
              <div className="grid grid-cols-1 gap-y-5 mt-4">
                <FormField control={form.control} name="vrInitialValue" id="backtestVrInitialValue" label={<span className={VR_FIELD_LABEL_CLASS}>초기 V</span>}>
                  {(f) => (
                    <AmountInput id={f.id} ref={f.ref} onBlur={f.onBlur} value={f.value ?? null} onChange={f.onChange}
                      errorId={f['aria-invalid'] ? `${f.id}-error` : undefined}
                      unit="USD" currency="USD" disabled={disabled} />
                  )}
                </FormField>
                <OptionChoiceGroup
                  label="밴드 폭"
                  suffix="%"
                  value={options.vrBandWidth}
                  setting={options.settings?.bandWidth}
                  disabled={disabled}
                  onSelect={(v) => form.setValue('vrBandWidth', v)}
                />
                <OptionChoiceGroup
                  label="리밸런싱 주기"
                  suffix="주"
                  value={options.vrIntervalWeeks}
                  setting={options.settings?.intervalWeeks}
                  disabled={disabled}
                  onSelect={(v) => form.setValue('vrIntervalWeeks', v)}
                />
              </div>
              {options.rampDefaults && (
                <VrRampFields
                  fields={values.vrRamp as VrRampValues}
                  setField={(field, value) => form.setValue(`vrRamp.${field}`, value, { shouldValidate: form.formState.isSubmitted })}
                  disabled={disabled}
                  rampDefaults={options.rampDefaults}
                  errors={rampErrors}
                />
              )}
            </details>
          </div>
        )}

        {backtest.errorMessage && (
          <p role="alert" className="text-sm font-semibold text-status-error">{backtest.errorMessage}</p>
        )}

        {/* 입력이 길어져도(VR 고급 설정) 스크롤 없이 누를 수 있게 화면 아래에 붙인다. 제출은 진행 중일 때만 막고, 입력 오류는 zod가 칸에 붙인다 */}
        <FormActions form={form} onCancel={backtest.reset} cancelLabel="초기화" label="실행" sticky="card" className="-mx-4 px-4" />
      </form>
    </Surface>
  )
}
