'use client'

import { useId, type ReactNode, type Ref } from 'react'
import { Label } from '@/components/ui/label'
import { ratioToPercent, percentToRatio } from '@shared/lib/format'
import { SelectionCard } from '@shared/ui/selection-card/SelectionCard'
import { AmountInput } from '@shared/ui/AmountInput'
import { applyGStepWeeksChange, applyPStepWeeksChange } from '../model/poolLimitRamp'
import { type VrRampDefaults, type VrRampValues, type VrRecurringMode } from '../model/vrRamp'
import type { Schema } from '@shared/lib/api-schema'

// VR 설정 입력 컨트롤 — 전략 등록 폼(domains/strategy/create-strategy)과 백테스트 폼(domains/strategy/run-backtest)이 공유한다

// 관리자 설정의 RuntimeFieldSettings와 구조 호환 — strategy는 admin을 import할 수 없어(도메인 순서) 필요한 필드만 구조 타입으로 받는다
interface ChoiceSetting<T> {
  customizable: boolean
  allowedValues: T[]
}

// <Label>(leading-none)과 그룹 제목 <span>에 함께 쓰여 leading-5로 줄 높이를 고정한다
export const VR_FIELD_LABEL_CLASS = 'block mb-2.5 text-sm leading-5 font-bold text-muted-foreground'

export function ChoiceButton({
  children,
  selected,
  disabled,
  onClick,
}: {
  children: ReactNode
  selected: boolean
  disabled: boolean
  onClick: () => void
}) {
  return (
    <SelectionCard
      selected={selected}
      disabled={disabled}
      onClick={onClick}
      className={selected ? 'h-11 px-3 text-center text-sm font-extrabold' : 'h-11 px-3 text-center text-sm font-extrabold text-muted-foreground'}
    >
      {children}
    </SelectionCard>
  )
}

function isRecurringModeLocked(setting: ChoiceSetting<string> | undefined, mode: VrRecurringMode) {
  return setting?.customizable === false || !setting?.allowedValues.includes(mode)
}

function toPercentOrNull(ratio: number | null) {
  return ratio !== null ? ratioToPercent(ratio) : null
}

function toRatioOrNull(percent: number | null) {
  return percent !== null ? percentToRatio(percent) : null
}

const RECURRING_MODES: { mode: VrRecurringMode; prefix: string }[] = [
  { mode: 'DEPOSIT', prefix: '+ ' },
  { mode: 'HOLD', prefix: '' },
  { mode: 'WITHDRAW', prefix: '- ' },
]

// amount는 부호 없는 크기로 다룬다 — 부호는 mode가 결정
export function RecurringModeField({
  mode, setMode, modeLabel, amount, setAmount, disabled, setting, errorId, inputRef,
}: {
  mode: VrRecurringMode
  modeLabel: (mode: VrRecurringMode) => string
  setMode: (mode: VrRecurringMode) => void
  amount: number | null
  setAmount: (value: number | null) => void
  disabled: boolean
  setting?: ChoiceSetting<string>
  // 바깥에 렌더한 금액 오류 문구 id
  errorId?: string
  // 금액 입력 ref — 폼이 서버 오류 칸으로 포커스를 옮길 때 쓴다
  inputRef?: Ref<HTMLInputElement>
}) {
  function handleModeChange(next: VrRecurringMode) {
    setMode(next)
    if (next === 'HOLD') setAmount(0)
  }

  return (
    <div>
      <span className={VR_FIELD_LABEL_CLASS}>적립금(+)/인출금(-)</span>
      <div className="grid grid-cols-3 gap-2">
        {RECURRING_MODES.map(({ mode: m, prefix }) => (
          <ChoiceButton
            key={m}
            selected={mode === m}
            disabled={disabled || isRecurringModeLocked(setting, m)}
            onClick={() => handleModeChange(m)}
          >
            {`${prefix}${modeLabel(m)}`}
          </ChoiceButton>
        ))}
      </div>
      <AmountInput
        value={amount !== null ? Math.abs(amount) : null}
        onChange={setAmount}
        unit="USD"
        // 서버 필드가 정수다(전략 등록·재설정·백테스트 공통)
        maxDecimals={0}
        disabled={disabled || mode === 'HOLD'}
        ariaLabel="적립금(+)/인출금(-)"
        placeholder="0"
        wrapperClassName="mt-2.5"
        unitClassName="ml-2"
        errorId={errorId}
        ref={inputRef}
      />
    </div>
  )
}

export function OptionChoiceGroup({
  label, suffix, value, setting, disabled, onSelect,
}: {
  label: string
  suffix: string
  value: number | null
  setting?: ChoiceSetting<number>
  disabled: boolean
  onSelect: (option: number) => void
}) {
  return (
    <div>
      <span className={VR_FIELD_LABEL_CLASS}>{label}</span>
      <div className="grid grid-cols-3 gap-2">
        {(setting?.allowedValues ?? []).map((option) => (
          <ChoiceButton
            key={option}
            selected={value === option}
            disabled={disabled || setting?.customizable === false}
            onClick={() => onSelect(option)}
          >
            {option}{suffix}
          </ChoiceButton>
        ))}
      </div>
    </div>
  )
}

export function VrRampFields({
  fields, setField, disabled, rampDefaults, errors, inputRefs,
}: {
  fields: VrRampValues
  setField: (field: keyof VrRampValues, value: number | null) => void
  disabled: boolean
  // 램프 파라미터 미입력 시 실제 적용되는 값 — placeholder에 표시
  // null이면(메타에 램프표 없음) 4필드 placeholder는 숫자 없이 "자동"
  rampDefaults: (VrRampDefaults &
    // 단계주기·유예 placeholder — 생략 시 신규 생성 기본값(26/52)
    Partial<Pick<Schema<'VrRampParams'>, 'gGraceWeeks' | 'gStepWeeks' | 'pGraceWeeks' | 'pStepWeeks'>>) | null
  // 필드 아래에 표시할 오류 문구 — 재설정 폼처럼 필드 단위 검증 메시지가 있는 곳에서만 넘긴다
  errors?: Partial<Record<keyof VrRampValues, string>>
  // 칸별 입력 ref — 서버 오류 칸 포커스용(폼이 넘길 때만)
  inputRefs?: Partial<Record<keyof VrRampValues, Ref<HTMLInputElement>>>
}) {
  const id = useId()
  const errorId = (f: keyof VrRampValues) => (errors?.[f] ? `${id}-${f}-error` : undefined)
  const fieldError = (f: keyof VrRampValues) =>
    errors?.[f] ? <p id={errorId(f)} role="alert" className="mt-1 text-sm text-status-error">{errors[f]}</p> : null
  const gStepWeeksIsZero = fields.gStepWeeks === 0
  const pStepWeeksIsZero = fields.pStepWeeks === 0

  function handlePStepWeeksChange(value: number | null) {
    applyPStepWeeksChange(value, fields.pStepWeeks === 0, {
      setPStepWeeks: (v) => setField('pStepWeeks', v),
      setPoolLimitFloor: (v) => setField('poolLimitFloor', v),
      setPGraceWeeks: (v) => setField('pGraceWeeks', v),
    })
  }

  function handleGStepWeeksChange(value: number | null) {
    applyGStepWeeksChange(value, fields.gStepWeeks === 0, {
      setGStepWeeks: (v) => setField('gStepWeeks', v),
      setGMax: (v) => setField('gMax', v),
      setGGraceWeeks: (v) => setField('gGraceWeeks', v),
    })
  }

  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-5 mt-5">
      {/* 영문 변수명 대신 한글 라벨을 쓰고, 칸들이 함께 무엇을 하는지 한 번만 적는다 */}
      <p className="col-span-2 text-sm text-muted-foreground">
        G값은 V값이 커지는 속도를, Pool 한도는 매수에 쓸 수 있는 Pool 비율을 정합니다.
        유예 기간이 지나면 단계 주기마다 상한·하한 쪽으로 옮겨 가고, 단계 주기를 0으로 두면 처음 값을 그대로 씁니다. 비워 두면 기본값을 씁니다.
      </p>
      <div>
        <Label htmlFor={`${id}-initialGradient`} className={VR_FIELD_LABEL_CLASS}>초기 G값</Label>
        <AmountInput id={`${id}-initialGradient`} maxDecimals={0} value={fields.initialGradient} onChange={(v) => setField('initialGradient', v)} unit="" disabled={disabled} placeholder={rampDefaults ? String(rampDefaults.initialGradient) : '자동'} errorId={errorId('initialGradient')} ref={inputRefs?.initialGradient} />
        {fieldError('initialGradient')}
      </div>
      <div>
        <Label htmlFor={`${id}-gGraceWeeks`} className={VR_FIELD_LABEL_CLASS}>G값 유예</Label>
        <AmountInput id={`${id}-gGraceWeeks`} maxDecimals={0} value={fields.gGraceWeeks} onChange={(v) => setField('gGraceWeeks', v)} unit="주" disabled={disabled || gStepWeeksIsZero} placeholder={String(rampDefaults?.gGraceWeeks ?? 52)} errorId={errorId('gGraceWeeks')} ref={inputRefs?.gGraceWeeks} />
        {fieldError('gGraceWeeks')}
      </div>
      <div>
        <Label htmlFor={`${id}-gMax`} className={VR_FIELD_LABEL_CLASS}>G값 상한</Label>
        <AmountInput id={`${id}-gMax`} maxDecimals={0} value={fields.gMax} onChange={(v) => setField('gMax', v)} unit="" disabled={disabled || gStepWeeksIsZero} placeholder={rampDefaults ? String(rampDefaults.gMax) : '자동'} errorId={errorId('gMax')} ref={inputRefs?.gMax} />
        {fieldError('gMax')}
      </div>
      <div>
        <Label htmlFor={`${id}-gStepWeeks`} className={VR_FIELD_LABEL_CLASS}>G값 단계 주기</Label>
        <AmountInput id={`${id}-gStepWeeks`} maxDecimals={0} value={fields.gStepWeeks} onChange={handleGStepWeeksChange} unit="주" disabled={disabled} placeholder={String(rampDefaults?.gStepWeeks ?? 26)} errorId={errorId('gStepWeeks')} ref={inputRefs?.gStepWeeks} />
        {fieldError('gStepWeeks')}
      </div>
      <div>
        <Label htmlFor={`${id}-initialPoolLimitRate`} className={VR_FIELD_LABEL_CLASS}>초기 Pool 한도</Label>
        <AmountInput
          id={`${id}-initialPoolLimitRate`}
          value={toPercentOrNull(fields.initialPoolLimitRate)}
          onChange={(v) => setField('initialPoolLimitRate', toRatioOrNull(v))}
          unit="%"
          disabled={disabled}
          placeholder={rampDefaults ? String(ratioToPercent(rampDefaults.initialPoolLimitRate)) : '자동'}
          maxDecimals={0}
          errorId={errorId('initialPoolLimitRate')} ref={inputRefs?.initialPoolLimitRate}
        />
        {fieldError('initialPoolLimitRate')}
      </div>
      <div>
        <Label htmlFor={`${id}-pGraceWeeks`} className={VR_FIELD_LABEL_CLASS}>Pool 한도 유예</Label>
        <AmountInput id={`${id}-pGraceWeeks`} maxDecimals={0} value={fields.pGraceWeeks} onChange={(v) => setField('pGraceWeeks', v)} unit="주" disabled={disabled || pStepWeeksIsZero} placeholder={String(rampDefaults?.pGraceWeeks ?? 52)} errorId={errorId('pGraceWeeks')} ref={inputRefs?.pGraceWeeks} />
        {fieldError('pGraceWeeks')}
      </div>
      <div>
        <Label htmlFor={`${id}-poolLimitFloor`} className={VR_FIELD_LABEL_CLASS}>Pool 한도 하한</Label>
        <AmountInput
          id={`${id}-poolLimitFloor`}
          value={toPercentOrNull(fields.poolLimitFloor)}
          onChange={(v) => setField('poolLimitFloor', toRatioOrNull(v))}
          unit="%"
          disabled={disabled || pStepWeeksIsZero}
          placeholder={rampDefaults ? String(ratioToPercent(rampDefaults.poolLimitFloor)) : '자동'}
          maxDecimals={0}
          errorId={errorId('poolLimitFloor')} ref={inputRefs?.poolLimitFloor}
        />
        {fieldError('poolLimitFloor')}
      </div>
      <div>
        <Label htmlFor={`${id}-pStepWeeks`} className={VR_FIELD_LABEL_CLASS}>Pool 한도 단계 주기</Label>
        <AmountInput id={`${id}-pStepWeeks`} maxDecimals={0} value={fields.pStepWeeks} onChange={handlePStepWeeksChange} unit="주" disabled={disabled} placeholder={String(rampDefaults?.pStepWeeks ?? 26)} errorId={errorId('pStepWeeks')} ref={inputRefs?.pStepWeeks} />
        {fieldError('pStepWeeks')}
      </div>
    </div>
  )
}
