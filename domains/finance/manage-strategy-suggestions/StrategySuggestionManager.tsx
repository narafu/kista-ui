'use client'

import { useEffect, useRef, useState } from 'react'
import { useIsMutating, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DEFAULT_STRATEGY_SUGGESTIONS } from '@domains/user/model/types'
import { $api } from '@shared/api/client'
import { SettingsSectionHeader } from '@domains/finance/ui/SettingsSectionHeader'
import { SuggestionListEditor } from '@domains/finance/ui/SuggestionListEditor'
import { Surface } from '@shared/ui/Surface'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { focusIfLost } from '@shared/ui/focusIfLost'
import { SectionError } from '@shared/ui/SectionError'
import { toastUndoableDelete } from '@shared/ui/undoableDelete'
import { STRATEGY_SUGGESTION_MAX_COUNT, STRATEGY_SUGGESTION_MAX_LENGTH } from '@domains/finance/model/inputLimits'

const ME_QUERY_KEY = $api.queryOptions('get', '/api/auth/me').queryKey
// $api.useMutation이 붙이는 키(메서드·경로)
const SAVE_MUTATION_KEY = ['put', '/api/settings/strategy-suggestions']

// 서버에는 목록 통째 저장(PUT)뿐이라 저장이 겹치면 나중 것이 앞의 변경을 덮는다(실행 취소 토스트는 저장 중에도 눌린다).
// 앞선 저장이 끝난 뒤의 목록에 변경을 적용하도록 한 줄로 세운다. 토스트는 화면을 나가도 남으므로 줄은 컴포넌트가 아니라 캐시마다 하나다
const saveQueues = new WeakMap<QueryClient, Promise<unknown>>()

function enqueueSave(queryClient: QueryClient, save: () => Promise<void>) {
  const run = (saveQueues.get(queryClient) ?? Promise.resolve()).then(save)
  saveQueues.set(queryClient, run.catch(() => {}))
  return run
}

// 구 admin/settings 폼의 "자산 등록 폼 추천 목록" 섹션 — 2026-08 admin 전역 설정에서 유저별
// 설정(user_settings.strategy_suggestions)으로 이관됨에 따라 ADMIN 게이트 없이 모든 로그인
// 유저에게 노출한다. /finance 설정 탭(계좌관리 아래) 위치는 유지 — 자산 등록 폼 전용 값이라
// 일반 계정 설정(/settings)보다 finance 도메인에 두는 게 더 자연스럽다.
export function StrategySuggestionManager() {
  const queryClient = useQueryClient()
  const { data: user, isError, error } = $api.useQuery('get', '/api/auth/me')
  const mutation = $api.useMutation('put', '/api/settings/strategy-suggestions', {
    meta: { invalidates: ['/api/auth/me'] },
  })
  // 줄을 함께 쓰므로 앞 화면의 실행 취소가 저장 중일 때도 잠근다 — mutation.isPending은 이 인스턴스의 저장만 안다
  const saving = useIsMutating({ mutationKey: SAVE_MUTATION_KEY }) > 0
  const [adding, setAdding] = useState(false)
  const addButtonRef = useRef<HTMLButtonElement>(null)

  // 칸이 사라지며 포커스를 잃었을 때만 여는 버튼으로 돌린다 — 저장하는 사이 다른 칸으로 옮긴 사용자의 포커스는 빼앗지 않는다
  const wasAdding = useRef(false)
  useEffect(() => {
    if (wasAdding.current && !adding) focusIfLost(addButtonRef.current)
    wasAdding.current = adding
  }, [adding])

  const strategySuggestions = user?.strategySuggestions ?? DEFAULT_STRATEGY_SUGGESTIONS

  function update(change: (current: string[]) => string[]) {
    return enqueueSave(queryClient, async () => {
      const next = change(queryClient.getQueryData<typeof user>(ME_QUERY_KEY)?.strategySuggestions ?? strategySuggestions)
      await mutation.mutateAsync({ body: { suggestions: next } })
      // 저장 뒤 재조회가 실패해도 다음 변경이 옛 목록에서 출발하지 않게 한다
      queryClient.setQueryData<typeof user>(ME_QUERY_KEY, (me) => me && { ...me, strategySuggestions: next })
    })
  }

  // 실패 토스트는 전역 MutationCache가 띄운다
  function handleAdd(value: string) {
    // 기다리는 동안 앞선 실행 취소가 같은 값을 되살렸을 수 있다
    update((current) => (current.includes(value) ? current : [...current, value])).then(() => {
      toast.success('운용전략을 추가했습니다')
      setAdding(false)
    }, () => {})
  }

  function handleDelete(value: string) {
    const index = strategySuggestions.indexOf(value)
    update((current) => current.filter((item) => item !== value)).then(() => {
      // 지운 뒤 바뀐 목록을 덮지 않도록 그때의 목록에 이 값만 도로 끼운다
      toastUndoableDelete('운용전략을 삭제했습니다', () =>
        update((current) => (current.includes(value) ? current : current.toSpliced(index, 0, value))))
    }, () => {})
  }

  return (
    <Surface as="section" className="space-y-4">
      <SettingsSectionHeader
        title="운용전략"
        description="자산 등록 폼의 운용전략 추천 목록을 관리합니다."
        action={user && (
          // 저장 중에는 열린 칸을 닫지 않는다(취소·Esc와 같다) — 거절됐을 때 고칠 값이 사라진다. 닫힌 칸은 열 수 있다
          <Button
            ref={addButtonRef}
            type="button"
            variant="brand-soft"
            size="sm"
            className="gap-1.5"
            aria-expanded={adding}
            disabled={saving && adding}
            focusableWhenDisabled
            onClick={() => setAdding((v) => !v)}
          >
            <Plus className="size-3.5" />
            운용전략 추가
          </Button>
        )}
      />
      {/* 유저 정보를 못 받은 동안 섹션을 통째로 숨기면 설정 위치를 잃는다 — 제목은 두고 상태를 알린다 */}
      {user ? (
        <SuggestionListEditor
          id="asset-strategy"
          label="운용전략"
          values={strategySuggestions}
          adding={adding}
          onAdd={handleAdd}
          onCancel={() => setAdding(false)}
          onDelete={handleDelete}
          maxLength={STRATEGY_SUGGESTION_MAX_LENGTH}
          maxCount={STRATEGY_SUGGESTION_MAX_COUNT}
          disabled={saving}
        />
      ) : isError ? (
        <SectionError frame="inset" message="운용전략 목록을 불러오지 못했습니다." error={error} />
      ) : (
        <LoadingRow />
      )}
    </Surface>
  )
}
