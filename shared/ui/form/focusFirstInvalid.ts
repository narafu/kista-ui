// 막힌 제출의 첫 오류 칸으로 포커스를 옮긴다 — 오류 표시(aria-invalid)는 렌더 뒤에 붙어서 다음 프레임에 찾고, 아직 없으면 몇 프레임 더 기다린다.
// 접힌 <details>(고급 설정) 안의 칸이면 펼친 뒤 포커스한다. selector로 칸이 아닌 사유 문장 등도 대상에 넣을 수 있다
export function focusFirstInvalid(root: ParentNode | null | undefined, selector = '[aria-invalid="true"]', framesLeft = 5) {
  if (!root) return
  requestAnimationFrame(() => {
    const target = root.querySelector<HTMLElement>(selector)
    if (!target) {
      if (framesLeft > 0) focusFirstInvalid(root, selector, framesLeft - 1)
      return
    }
    const details = target.closest('details')
    if (details) details.open = true
    target.focus()
  })
}
