'use client'

import { useMutation } from '@tanstack/react-query'
import { api } from '@shared/api/client'
import type { paths } from '@shared/lib/api-types'
import type { BacktestParams, BacktestResult } from '../model/types'

type BacktestQuery = paths['/api/backtest']['get']['parameters']['query']

// GET이지만 사용자가 실행을 눌러 계산하는 요청이라 mutation으로 쓴다(mutationKey를 주지 않아 전역 무효화·토스트 대상이 아니다).
// 의도적으로 onError toast 없음: useBacktestForm의 errorMessage가 폼 안에 고정 텍스트로
// 에러를 노출한다(docs/agents/ui.md의 "현재 상태 경고는 고정 텍스트" 규칙) — 여기서 toast까지
// 띄우면 같은 실패를 두 번 보고하게 된다.
// 서버 상태를 바꾸지 않는 계산 요청이라 무효화할 캐시가 없음
export function useBacktestMutation() {
  return useMutation<BacktestResult, unknown, BacktestParams>({
    mutationFn: async (params) => (await api.GET('/api/backtest', { params: { query: params as BacktestQuery } })).data!,
  })
}
