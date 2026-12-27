import { useEffect, useEffectEvent, useState, type ComponentType } from 'react'
import { toast } from 'sonner'

interface DialogProps {
  open: boolean
  onClose: () => void
}

/**
 * 폼 다이얼로그 코드를 화면이 뜬 뒤에 받는다. `dynamic()`은 받기에 실패하면 화면 전체를 오류로 바꾸고 그 실패를
 * 새로고침 전까지 기억한다 — 여기서는 토스트로 알리고 닫아, 다시 누르면 새로 받는다.
 */
export function lazyDialog<P extends DialogProps>(load: () => Promise<ComponentType<P>>) {
  let cached: ComponentType<P> | undefined
  const loadOnce = async () => (cached ??= await load())

  function LazyDialog(props: P) {
    const { open } = props
    // 컴포넌트는 함수라 상태에 그대로 넣으면 갱신 함수로 불린다 — 객체로 감싼다
    const [loaded, setLoaded] = useState(() => ({ Dialog: cached }))
    const handleFailure = useEffectEvent(() => {
      toast.error('입력 창을 열지 못했습니다. 연결을 확인하고 다시 시도해주세요. 계속되면 화면을 새로고침해주세요.')
      props.onClose()
    })
    const needsLoad = open && !loaded.Dialog
    useEffect(() => {
      if (!needsLoad) return
      let active = true
      loadOnce().then(
        (Dialog) => { if (active) setLoaded({ Dialog }) },
        () => { if (active) handleFailure() },
      )
      return () => { active = false }
    }, [needsLoad])
    return loaded.Dialog ? <loaded.Dialog {...props} /> : null
  }

  /** 화면이 뜬 뒤 미리 받아 두어 버튼을 누르면 바로 열리게 한다. 실패하면 열 때 다시 받는다 */
  function usePreload() {
    useEffect(() => { loadOnce().catch(() => {}) }, [])
  }

  return [LazyDialog, usePreload] as const
}
