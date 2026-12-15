'use client'

import { useMutation } from '@tanstack/react-query'
import { api } from '@shared/api/client'
import type { paths } from '@shared/lib/api-types'
import type { BacktestResult, BacktestRunParams } from '../model/types'

type BacktestQuery = paths['/api/backtest']['get']['parameters']['query']

// 사용자가 실행을 눌러 계산하는 요청이라 mutation으로 쓴다(mutationKey를 주지 않아 전역 무효화·토스트 대상이 아니다).
// DCA는 규칙 목록을 본문으로 보내는 POST /api/backtest/dca, 나머지는 GET /api/backtest — 응답 모양은 같다.
// 의도적으로 onError toast 없음: useBacktestForm의 errorMessage가 폼 안에 고정 텍스트로
// 에러를 노출한다(docs/agents/ui.md의 "현재 상태 경고는 고정 텍스트" 규칙) — 여기서 toast까지
// 띄우면 같은 실패를 두 번 보고하게 된다.
// 서버 상태를 바꾸지 않는 계산 요청이라 무효화할 캐시가 없음
export function useBacktestMutation() {
  return useMutation<BacktestResult, unknown, BacktestRunParams>({
    mutationFn: async (params) => {
      if (params.type === 'DCA') {
        // type은 화면 전용 표지라 본문에서 뺀다
        const { type: _type, ...body } = params
        return (await api.POST('/api/backtest/dca', { body })).data!
      }
      return (await api.GET('/api/backtest', { params: { query: params as BacktestQuery } })).data!
    },
  })
}
