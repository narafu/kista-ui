// 카테고리 목록을 받지 못해 선택지가 비었을 때 카테고리 칸 아래 이유를 알린다 — 거래·자산·예산 폼이 함께 쓴다
export function CategoryLoadFailedNotice() {
  return <p role="alert" className="text-xs text-status-error">카테고리 목록을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.</p>
}
