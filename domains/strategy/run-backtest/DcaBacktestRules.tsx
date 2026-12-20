'use client'

import { Label } from '@/components/ui/label'
import { ChoiceButton } from '@domains/strategy/ui/VrFieldControls'
import { DcaRuleList } from '@domains/strategy/ui/DcaRuleList'
import type { useDcaRuleEditor } from '@domains/strategy/ui/useDcaRuleEditor'
import type { UseBacktestFormResult } from './model/useBacktestForm'

const FIELD_LABEL_CLASS = 'mb-2 block text-sm font-bold'

interface Props {
  backtest: UseBacktestFormResult
  editing: ReturnType<typeof useDcaRuleEditor>
}

// DCA 백테스트 입력 — 현금 흐름 방식과 규칙 목록(편집은 전략 등록과 같은 규칙 편집 화면)
export function DcaBacktestRules({ backtest, editing }: Props) {
  const { form, meta, options } = backtest
  const modes = meta.dcaCashFlowModes ?? []
  const selected = modes.find((m) => m.code === options.dcaCashFlowMode)
  // 필드 배열 동작(추가·삭제) 뒤 재검증은 배열 전체 오류를 root에 둔다 — 제출 때 오류는 배열 자리에 붙는다
  const rulesError = form.formState.errors.dcaRules?.message ?? form.formState.errors.dcaRules?.root?.message
  return (
    <>
      {modes.length > 0 && (
        <div>
          <Label id="backtestDcaCashFlowLabel" className={FIELD_LABEL_CLASS}>현금 흐름</Label>
          <div role="group" aria-labelledby="backtestDcaCashFlowLabel" className="grid grid-cols-2 gap-2">
            {modes.map((m) => (
              <ChoiceButton
                key={m.code}
                selected={options.dcaCashFlowMode === m.code}
                disabled={form.isPending}
                onClick={() => form.setValue('dcaCashFlowMode', m.code as typeof options.dcaCashFlowMode)}
              >
                {m.label}
              </ChoiceButton>
            ))}
          </div>
          {/* 방식 설명은 서버 meta가 정본 — 부족분 충전 같은 규칙이 바뀌어도 화면 문구가 따라간다 */}
          {selected?.description && <p className="mt-2 text-sm text-muted-foreground">{selected.description}</p>}
        </div>
      )}
      <fieldset ref={editing.listRef} disabled={form.isPending} className="min-w-0">
        <DcaRuleList
          rules={backtest.values.dcaRules}
          onSelect={(i) => editing.open(i, backtest.values.dcaRules[i].direction)}
          onAdd={(direction) => editing.open(null, direction)}
          registerRowRef={editing.registerRowRef}
          error={rulesError}
        />
      </fieldset>
      {backtest.dcaFearGreedUnavailable && (
        <p className="text-sm text-status-error">공포탐욕 지수 이력이 없어 공포탐욕 조건은 쓸 수 없습니다.</p>
      )}
    </>
  )
}
