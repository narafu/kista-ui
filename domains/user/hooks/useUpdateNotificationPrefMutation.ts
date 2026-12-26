'use client'

import { useQueryClient } from '@tanstack/react-query'
import { $api } from '@shared/api/client'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import type { User } from '../model/types'

// 토글류(즉시 반영 피드백 필요)는 onMutate에서 me 캐시를 낙관적으로 갱신하고 실패 시 롤백한다 —
// 호출부가 서버 데이터를 useState로 복사해 직접 낙관적 UI를 흉내내지 않도록(SSOT 위반) 이 훅이
// 낙관적 업데이트까지 캡슐화한다.
// 롤백은 실패한 필드 하나만 이전 값으로 되돌리고 나머지는 "현재" 캐시를 그대로 둔다 — 같은 화면에
// 동시에 열린 다른 토글(NotificationTypeToggle 6개)이 그 사이 성공시킨 값을 이 롤백이 통째로 스냅샷
// 복원하며 덮어쓰지 않도록. 실패 토스트는 전역 MutationCache가 띄운다.
export function useUpdateNotificationPrefMutation() {
  const queryClient = useQueryClient()
  const meKey = $api.queryOptions('get', '/api/auth/me').queryKey
  return $api.useMutation('patch', '/api/settings/notifications/{type}', {
    onMutate: async ({ params, body }) => {
      const type = params.path.type
      await queryClient.cancelQueries({ queryKey: meKey })
      const previous = queryClient.getQueryData<User>(meKey)
      if (previous) {
        queryClient.setQueryData<User>(meKey, {
          ...previous,
          notificationPrefs: { ...previous.notificationPrefs, [type]: body.enabled },
        })
      }
      return { previousEnabled: previous?.notificationPrefs?.[type] }
    },
    onError: (_err, { params }, context) => {
      const type = params.path.type
      queryClient.setQueryData<User>(meKey, (current) => {
        if (!current) return current
        const notificationPrefs = { ...current.notificationPrefs }
        if (context?.previousEnabled === undefined) delete notificationPrefs[type]
        else notificationPrefs[type] = context.previousEnabled
        return { ...current, notificationPrefs }
      })
    },
    onSettled: async () => {
      await invalidateApiPaths(queryClient, ['/api/auth/me'], { exact: true })
    },
    // 캐시를 직접 고치는 mutation — 전역 무효화는 쓰지 않고 위 onSettled가 me만 다시 받는다
    meta: { invalidate: false },
  })
}
