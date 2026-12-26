// 고른 카테고리가 그룹 기록의 선택지에서 빠졌을 때(예: "그룹으로 저장"을 켰는데 개인 카테고리를 골라 둠) 카테고리 칸 아래 이유를 알린다.
// 그룹 기록은 시스템·그룹 카테고리만 쓴다 — 개인 카테고리를 붙인 그룹 기록은 그룹원마다 합계가 달라져 kista-api가 400으로 거부한다
export function GroupLedgerCategoryNotice() {
  return <p className="text-xs text-status-error">그룹 기록에는 공통·그룹 카테고리만 쓸 수 있습니다. 카테고리를 다시 선택하세요.</p>
}
