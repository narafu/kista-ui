'use client'

import { useMemo, useState } from 'react'
import { useWatch } from 'react-hook-form'
import { apiFieldErrors, apiInlineMsg } from '@shared/api/errors'
import { useAppForm, type MutationLike } from '@shared/ui/form/useAppForm'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { useBacktestMutation } from '@domains/strategy/backtest/hooks/useBacktestMutation'
import type { BacktestRunParams, BacktestType } from '@domains/strategy/backtest/model/types'
import { STRATEGY_SPECIFIC_DEFAULTS, backtestDefaultValues, backtestFormSchema, type BacktestFormValues } from './backtestFormSchema'
import { resolveBacktestOptions } from './backtestOptions'
import { buildBacktestParams } from './buildBacktestParams'
import { useDcaFearGreedCoverage } from './useDcaFearGreedCoverage'
import { usLastSettledDate } from '@shared/lib/date-range'

// 백테스트 폼 조립 — 입력·검증·제출은 useAppForm, 선택값 기본값은 backtestOptions, 요청 모양은 buildBacktestParams가 맡는다.
// 실행 결과(mutation)는 폼이 바뀌어도 남기고, 결과를 만든 입력과 비교해 낡음만 표시한다
export function useBacktestForm() {
  const { meta } = useMeta()
  const mutation = useBacktestMutation()
  // 기본 기간은 처음 그린 시각 기준으로 고정한다 — 다시 그릴 때마다 바뀌면 초기화·낡음 비교가 흔들린다
  const [defaults] = useState(() => backtestDefaultValues())

  const runMutation: MutationLike<BacktestRunParams> = {
    isPending: mutation.isPending,
    mutate: (params, options) => mutation.mutate(params, options),
  }
  const form = useAppForm({
    schema: backtestFormSchema,
    mutation: runMutation,
    defaultValues: defaults,
    toPayload: (v: BacktestFormValues) => buildBacktestParams(v, resolveBacktestOptions(meta, v)),
  })

  const values = useWatch({ control: form.control }) as BacktestFormValues
  const options = useMemo(() => resolveBacktestOptions(meta, values), [meta, values])
  const coverage = useDcaFearGreedCoverage(values.type === 'DCA', values.dcaRules)

  // 전략을 바꾸면 전략 전용 입력을 새 전략의 meta 기본값으로 되돌린다
  function setType(next: BacktestType) {
    form.reset({ ...form.getValues(), ...STRATEGY_SPECIFIC_DEFAULTS, type: next }, { keepDefaultValues: true })
  }

  function reset() {
    form.reset(defaults)
    mutation.reset()
  }

  // 결과를 만든 입력과 현재 폼 입력이 다르면 결과가 낡았음을 표시한다 — 값이 바뀔 때마다 결과를 지우지 않고 비교만 한다
  const isResultStale = mutation.variables != null
    && JSON.stringify(mutation.variables) !== JSON.stringify(buildBacktestParams(values, options))

  // 칸에 붙는 서버 오류(fieldErrors)는 useAppForm이 그 칸에 그린다 — 칸 오류가 없는 실패(업무 규칙 400·네트워크)만 폼 아래 문장으로
  const errorMessage = mutation.error && apiFieldErrors(mutation.error).length === 0
    ? apiInlineMsg(mutation.error, '백테스트 실행에 실패했습니다. 잠시 후 다시 시도해주세요.')
    : null

  return {
    meta,
    form,
    values,
    options,
    setType,
    reset,
    /** 종료일로 고를 수 있는 마지막 날 — 확정 일봉이 있는 마지막 뉴욕 날짜 */
    maxTo: usLastSettledDate(),
    /** 공포탐욕 조건이 있을 때 고를 수 있는 가장 이른 시작일 — 없으면 제한 없음 */
    dcaMinFrom: coverage.minFrom,
    /** 공포탐욕 조건을 넣었는데 저장된 지수 이력이 없다 — 폼이 안내를 보인다 */
    dcaFearGreedUnavailable: coverage.unavailable,
    result: mutation.data,
    /** 결과를 만든 입력 — 폼이 바뀌어도 결과 해석은 이 값 기준이다 */
    resultParams: mutation.variables,
    isResultStale,
    isLoading: mutation.isPending,
    errorMessage,
  }
}

export type UseBacktestFormResult = ReturnType<typeof useBacktestForm>
