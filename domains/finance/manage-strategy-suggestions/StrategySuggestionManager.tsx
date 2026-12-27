'use client'

import { toast } from 'sonner'
import { DEFAULT_STRATEGY_SUGGESTIONS } from '@domains/user/model/types'
import { $api } from '@shared/api/client'
import { SuggestionListEditor } from '@domains/finance/ui/SuggestionListEditor'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { SectionError } from '@shared/ui/SectionError'
import { STRATEGY_SUGGESTION_MAX_COUNT, STRATEGY_SUGGESTION_MAX_LENGTH } from '@domains/finance/model/inputLimits'

// 구 admin/settings 폼의 "자산 등록 폼 추천 목록" 섹션 — 2026-08 admin 전역 설정에서 유저별
// 설정(user_settings.strategy_suggestions)으로 이관됨에 따라 ADMIN 게이트 없이 모든 로그인
// 유저에게 노출한다. /finance 설정 탭(계좌관리 아래) 위치는 유지 — 자산 등록 폼 전용 값이라
// 일반 계정 설정(/settings)보다 finance 도메인에 두는 게 더 자연스럽다.
export function StrategySuggestionManager() {
  const { data: user, isError, error } = $api.useQuery('get', '/api/auth/me')
  const mutation = $api.useMutation('put', '/api/settings/strategy-suggestions', {
    meta: { invalidates: ['/api/auth/me'] },
    // 연속 편집·이탈 중에도 저장마다 한 번 — mutate별 콜백은 마지막 호출·마운트 중에만 돈다
    onSuccess: () => toast.success('운용전략 추천 목록을 저장했습니다'),
  })

  const strategySuggestions = user?.strategySuggestions ?? DEFAULT_STRATEGY_SUGGESTIONS

  function handleChange(next: string[]) {
    mutation.mutate({ body: { suggestions: next } })
  }

  return (
    <Surface as="section">
      <SectionTitle className="mb-0.5">운용전략 관리</SectionTitle>
      <div className="text-sm text-muted-foreground mb-4">자산 등록 폼의 운용전략 추천 목록을 관리합니다.</div>
      {/* 유저 정보를 못 받은 동안 섹션을 통째로 숨기면 설정 위치를 잃는다 — 제목은 두고 상태를 알린다 */}
      {user ? (
        <SuggestionListEditor
          id="asset-strategy"
          label="운용전략"
          values={strategySuggestions}
          onChange={handleChange}
          maxLength={STRATEGY_SUGGESTION_MAX_LENGTH}
          maxCount={STRATEGY_SUGGESTION_MAX_COUNT}
          disabled={mutation.isPending}
        />
      ) : isError ? (
        <SectionError frame="inset" message="운용전략 목록을 불러오지 못했습니다." error={error} />
      ) : (
        <LoadingRow />
      )}
    </Surface>
  )
}
