'use client'

import { Zap, Activity } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Surface } from '@shared/ui/Surface'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@shared/ui/Spinner'
import { SelectionCard } from '@shared/ui/selection-card/SelectionCard'
import { AmountInput } from '@shared/ui/AmountInput'
import type { BacktestType } from '@domains/strategy/backtest/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { ChoiceButton, OptionChoiceGroup, RecurringModeField, VrRampFields, VR_FIELD_LABEL_CLASS } from '@domains/strategy/ui/VrFieldControls'
import type { UseBacktestFormResult } from './model/useBacktestForm'
import { useDcaRuleEditor } from '@domains/strategy/ui/useDcaRuleEditor'
import { DcaBacktestRules } from './DcaBacktestRules'

interface Props {
  form: UseBacktestFormResult
}

const FIELD_LABEL_CLASS = 'mb-2 block text-sm font-bold'

export function BacktestForm({ form }: Props) {
  const { labelOf, findTicker } = useMeta()
  // "USD"는 통화가 아니라 종목이다 — 티커 옆에 종목 설명을 붙여 단위와 헷갈리지 않게 한다
  const tickerLabel = (code: string) => {
    const description = findTicker(code)?.description
    return description ? `${code} · ${description}` : code
  }
  const dcaEditing = useDcaRuleEditor({
    ruleAt: (i) => form.dcaRules[i],
    count: form.dcaRules.length,
    add: form.addDcaRule,
    update: form.updateDcaRule,
    remove: form.removeDcaRule,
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
    <Surface size="flush" className="flex flex-col gap-4 overflow-clip pt-4 text-sm">
      <div className="flex flex-col gap-5 px-4 pt-6">
        <div>
          <Label id="backtestTypeLabel" className={FIELD_LABEL_CLASS}>매매 전략</Label>
          <div role="group" aria-labelledby="backtestTypeLabel" className="grid grid-cols-2 gap-2.5">
            {form.meta.strategyTypes.map((t) => {
              const selected = form.type === t.code
              const singleTicker = (t.availableTickers?.length ?? 0) <= 1
              return (
                <SelectionCard
                  key={t.code}
                  selected={selected}
                  onClick={() => form.setType(t.code as BacktestType)}
                  disabled={form.isLoading}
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
          {/* 긴 선택값은 한 줄 말줄임으로 자른다 — 기본 SelectValue는 flex라 넘친 글자가 말줄임 없이 잘린다 */}
          <Select
            items={form.availableTickers.map((code) => ({ value: code, label: tickerLabel(code) }))}
            value={form.ticker}
            onValueChange={(value) => { if (value) form.setTicker(value) }}
          >
            <SelectTrigger aria-label="종목" className="w-full *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate" disabled={form.isLoading || form.availableTickers.length <= 1}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {form.availableTickers.map((code) => (
                <SelectItem key={code} value={code}>{tickerLabel(code)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* 모바일은 날짜 입력 두 개를 한 줄에 두면 iOS 달력 값이 겹친다(벤치마크 화면과 같은 이유) — sm부터 나란히 */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="backtestFrom" className={FIELD_LABEL_CLASS}>시작일</Label>
            {/* 공포탐욕 조건이 있으면 지수 이력 시작일보다 앞을 고를 수 없다 — 직접 입력한 이른 날짜는 서버 400이 거부한다 */}
            <Input id="backtestFrom" type="date" value={form.from} min={form.dcaMinFrom ?? undefined} onChange={(e) => form.setFrom(e.target.value)} disabled={form.isLoading} />
          </div>
          <div>
            <Label htmlFor="backtestTo" className={FIELD_LABEL_CLASS}>종료일</Label>
            <Input id="backtestTo" type="date" value={form.to} onChange={(e) => form.setTo(e.target.value)} disabled={form.isLoading} />
          </div>
        </div>

        <div>
          <Label htmlFor="backtestSeed" className={FIELD_LABEL_CLASS}>예수금</Label>
          <AmountInput
            id="backtestSeed"
            value={form.seed}
            onChange={form.setSeed}
            unit="USD"
            disabled={form.isLoading}
            unitClassName="ml-1.5"
            currency="USD"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="backtestAvgPrice" className={FIELD_LABEL_CLASS}>평단가</Label>
            <AmountInput
              id="backtestAvgPrice"
              value={form.avgPrice}
              onChange={form.setAvgPrice}
              unit="USD"
              disabled={form.isLoading}
              unitClassName="ml-1.5"
              currency="USD"
            />
          </div>
          <div>
            <Label htmlFor="backtestQuantity" className={FIELD_LABEL_CLASS}>수량</Label>
            <AmountInput
              id="backtestQuantity"
              value={form.quantity}
              onChange={(v) => form.setQuantity(v !== null ? Math.round(v) : null)}
              unit="주"
              disabled={form.isLoading}
              unitClassName="ml-1.5"
            />
          </div>
        </div>

        {form.type === 'INFINITE' && form.divisionCountOptions.length > 0 && (
          <div>
            <Label id="backtestDivisionLabel" className={FIELD_LABEL_CLASS}>분할 수</Label>
            <div role="group" aria-labelledby="backtestDivisionLabel" className="flex gap-2">
              {form.divisionCountOptions.map((n) => (
                <SelectionCard
                  key={n}
                  selected={form.divisionCount === n}
                  onClick={() => form.setDivisionCount(n)}
                  disabled={form.isLoading}
                  className="flex-1 py-2.5 text-center text-sm font-bold"
                >
                  {n}분할
                </SelectionCard>
              ))}
            </div>
          </div>
        )}

        {form.type === 'DCA' && <DcaBacktestRules form={form} editing={dcaEditing} />}

        {(form.type === 'INFINITE' || form.type === 'PRIVACY') && (
          <div>
            <Label id="backtestCycleSeedLabel" className={FIELD_LABEL_CLASS}>사이클 연속</Label>
            <div role="group" aria-labelledby="backtestCycleSeedLabel" className="grid grid-cols-2 gap-2">
              <ChoiceButton selected={form.cycleAutoStart} disabled={form.isLoading} onClick={() => form.setCycleAutoStart(true)}>
                다음 사이클 이어가기
              </ChoiceButton>
              <ChoiceButton selected={!form.cycleAutoStart} disabled={form.isLoading} onClick={() => form.setCycleAutoStart(false)}>
                연속 안 함
              </ChoiceButton>
            </div>
            {form.cycleAutoStart && (
              <div className="mt-3">
                <Label htmlFor="backtestReinvestPercent" className={FIELD_LABEL_CLASS}>수익 재투자 비율</Label>
                <AmountInput
                  id="backtestReinvestPercent"
                  value={form.cycleReinvestPercent}
                  onChange={form.setCycleReinvestPercent}
                  unit="%"
                  maxDecimals={0}
                  disabled={form.isLoading}
                  placeholder="100"
                />
                {/* 비율 안내는 이어가기를 고른 때만 — 연속 안 함이면 다음 사이클이 없다 */}
                <p className="mt-2 text-sm text-muted-foreground">익절로 사이클이 끝난 뒤 다음 사이클에 넣을 수익 비율(0~100%) — 손실이면 비율과 무관하게 남은 금액으로 이어갑니다</p>
              </div>
            )}
          </div>
        )}

        {form.type === 'VR' && (
          <div className="py-[18px] border-t border-border">
            <Label className={FIELD_LABEL_CLASS}>밸류 리밸런싱 설정</Label>

            <div className="grid grid-cols-1 gap-y-5">
              <RecurringModeField
                mode={form.vrRecurringMode}
                setMode={form.setVrRecurringMode}
                modeLabel={(m) => labelOf('recurringModes', m)}
                amount={form.vrRecurringAmountAbs}
                setAmount={(v) => form.setVrRecurringAmountAbs(v !== null ? Math.round(v) : null)}
                disabled={form.isLoading}
                setting={form.vrSettings?.recurringMode}
              />
            </div>

            <details className="mt-4 group">
              <summary className="cursor-pointer select-none text-sm font-bold text-muted-foreground list-none flex items-center gap-1.5">
                <span className="transition-transform group-open:rotate-90">▸</span>
                고급 설정
              </summary>
              <div className="grid grid-cols-1 gap-y-5 mt-4">
                <div>
                  <Label htmlFor="backtestVrInitialValue" className={VR_FIELD_LABEL_CLASS}>초기 V</Label>
                  <AmountInput
                    id="backtestVrInitialValue"
                    value={form.vrInitialValue}
                    onChange={form.setVrInitialValue}
                    unit="USD"
                    disabled={form.isLoading}
                    currency="USD"
                  />
                </div>
                <OptionChoiceGroup
                  label="밴드 폭"
                  suffix="%"
                  value={form.vrBandWidth}
                  setting={form.vrSettings?.bandWidth}
                  disabled={form.isLoading}
                  onSelect={form.setVrBandWidth}
                />
                <OptionChoiceGroup
                  label="리밸런싱 주기"
                  suffix="주"
                  value={form.vrIntervalWeeks}
                  setting={form.vrSettings?.intervalWeeks}
                  disabled={form.isLoading}
                  onSelect={form.setVrIntervalWeeks}
                />
              </div>
              {form.rampDefaults && (
                <VrRampFields
                  fields={form.vrRamp}
                  setField={form.setVrRampField}
                  disabled={form.isLoading}
                  rampDefaults={form.rampDefaults}
                />
              )}
            </details>
          </div>
        )}

        {form.submitDisabledReason && (
          // 아직 입력 전인 안내도 포함하므로 경고색 대신 보조 텍스트로 표시
          // 입력마다 바뀌어 live region이면 계속 읽히므로 실행 버튼 설명으로만 연결한다
          <p id="backtestSubmitReason" className="text-sm text-muted-foreground">{form.submitDisabledReason}</p>
        )}
        {form.errorMessage && (
          <p role="alert" className="text-sm font-semibold text-status-error">{form.errorMessage}</p>
        )}

        {/* 입력이 길어져도(VR 고급 설정) 스크롤 없이 누를 수 있게 화면 아래에 붙인다 — FormActions sticky와 같은 모양(테두리 없음)·같은 표식(data-sticky-actions: 포커스 가림 방지 여백) */}
        <div data-sticky-actions className="sticky bottom-0 z-10 -mx-4 flex gap-2.5 bg-card/95 px-4 py-3 backdrop-blur">
          <Button
            type="button"
            variant="outline"
            onClick={form.reset}
            disabled={form.isLoading}
            className="flex-1 h-11 text-sm font-bold"
          >
            초기화
          </Button>
          <Button
            type="button"
            onClick={form.run}
            disabled={form.isLoading || !!form.submitDisabledReason}
            aria-describedby={form.submitDisabledReason ? 'backtestSubmitReason' : undefined}
            className="flex-[1.5] h-11 gap-2 text-sm font-[800]"
          >
            {form.isLoading ? (
              <>
                <Spinner size={14} />
                실행 중…
              </>
            ) : '실행'}
          </Button>
        </div>
      </div>
    </Surface>
  )
}
