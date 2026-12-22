import { toast } from 'sonner'

// 기본(4초)보다 길게 — 토스트를 읽고 "실행 취소"를 누를 시간
const UNDO_DURATION_MS = 8000

/**
 * 삭제 성공 토스트(다건 부분 실패면 경고 토스트)에 "실행 취소"를 단다. 누르면 restore를 부르고, 끝나면 "삭제를 되돌렸습니다".
 * 복구 거절(403·409 — 마감월·이름 충돌·RESTORE_BLOCKED)의 토스트는 전역 MutationCache($api)가 서버 detail로 띄우므로 여기서는 삼킨다.
 */
export function toastUndoableDelete(message: string, restore: () => Promise<unknown>, tone: 'success' | 'warning' = 'success'): void {
  toast[tone](message, {
    duration: UNDO_DURATION_MS,
    action: {
      label: '실행 취소',
      onClick: () => {
        restore().then(() => toast.success('삭제를 되돌렸습니다'), () => {})
      },
    },
  })
}

interface AsyncMutation<V> {
  mutateAsync: (variables: V) => Promise<unknown>
}

/**
 * 확인 없이 바로 지우고 성공 토스트에서 되돌린다(서버 soft delete + `…/{id}/restore`, 같은 variables).
 * 두 mutation은 행보다 오래 사는 곳(목록·매니저)에서 만든다 — 지운 행이 사라진 뒤에도 토스트가 남는다.
 * mutate의 호출별 onSuccess는 마지막 호출에만 불려, 두 행을 잇달아 지우면 앞 행의 실행 취소가 사라진다 — 호출마다 끝나는 mutateAsync를 쓴다.
 */
export function deleteWithUndo<V>(remove: AsyncMutation<V>, restore: AsyncMutation<V>, variables: V, message: string): void {
  // 삭제 실패 토스트도 전역 MutationCache가 띄운다
  remove.mutateAsync(variables).then(() => toastUndoableDelete(message, () => restore.mutateAsync(variables)), () => {})
}
