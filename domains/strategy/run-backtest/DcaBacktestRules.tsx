'use client'

import { Label } from '@/components/ui/label'
import type { DcaCashFlowMode } from '@domains/strategy/backtest/model/types'
import { ChoiceButton } from '@domains/strategy/ui/VrFieldControls'
import { DcaRuleList } from '@domains/strategy/ui/DcaRuleList'
import type { useDcaRuleEditor } from '@domains/strategy/ui/useDcaRuleEditor'
import type { UseBacktestFormResult } from './model/useBacktestForm'

const FIELD_LABEL_CLASS = 'mb-2 block text-sm font-bold'

interface Props {
  form: UseBacktestFormResult
  editing: ReturnType<typeof useDcaRuleEditor>
}

// DCA 백테스트 입력 — 현금 흐름 방식과 규칙 목록. 규칙 모양·검증은 운영 DCA 등록과 같다
export function DcaBacktestRules({ form, editing }: Props) {
  const modes = form.meta.dcaCashFlowModes ?? []
  return (
    <>
      {modes.length > 0 && (
        <div>
          <Label id="backtestDcaCashFlowLabel" className={FIELD_LABEL_CLASS}>현금 흐름</Label>
          <div role="group" aria-labelledby="backtestDcaCashFlowLabel" className="grid grid-cols-2 gap-2">
            {modes.map((m) => (
              <ChoiceButton
                key={m.code}
                selected={form.dcaCashFlowMode === m.code}
                disabled={form.isLoading}
                onClick={() => form.setDcaCashFlowMode(m.code as DcaCashFlowMode)}
              >
                {m.label}
              </ChoiceButton>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {form.dcaCashFlowMode === 'DEPOSIT_PER_ROUND'
              ? '매수하는 날마다 금액 규칙의 합계를 새로 넣습니다. 예수금은 비워도 됩니다.'
              : '예수금 안에서만 매수하고, 바닥나면 그 회차를 건너뜁니다.'}
          </p>
        </div>
      )}
      <fieldset ref={editing.listRef} disabled={form.isLoading} className="min-w-0">
        <DcaRuleList
          rules={form.dcaRules}
          onSelect={(i) => editing.open(i, form.dcaRules[i].direction)}
          onAdd={(direction) => editing.open(null, direction)}
          registerRowRef={editing.registerRowRef}
        />
      </fieldset>
      {form.dcaFearGreedUnavailable && (
        <p className="text-sm text-status-error">공포탐욕 지수 이력이 없어 공포탐욕 조건은 쓸 수 없습니다.</p>
      )}
    </>
  )
}
